#!/usr/bin/python3 -I

import contextlib
import fcntl
import hashlib
import json
import os
import re
import selectors
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
from datetime import UTC, datetime
from ipaddress import IPv4Address
from pathlib import Path, PurePosixPath

MIN_FREE = 8 * 1024**3
ROOT = Path("/srv/snark")
RELEASES = ROOT / "releases"
TEMPLATE = Path("/etc/snark-deploy/template")
ENV_FILE = ROOT / ".env.local"
DATABASE = "snark_portal"
CA = ROOT / "snark-local-ca.crt"
RECIPIENT = TEMPLATE.parent / "backup-recipient.crt"
RELEASE_PATTERN = r"snark-[0-9a-f]{20}"
SOURCE_FILES = {
    "package.json", "pnpm-lock.yaml", "tsconfig.json", "drizzle.config.ts",
    "next-env.d.ts", "next.config.mjs", "postcss.config.mjs", "middleware.ts", "instrumentation.ts",
}
SOURCE_DIRS = {"app", "components", "hooks", "lib", "public", "types", "scripts"}
COMMAND_ENV = {"PATH": "/usr/bin:/bin", "HOME": "/root", "LANG": "C.UTF-8", "COMPOSE_PROGRESS": "plain"}


def say(message):
    print(message, flush=True)


def run(args, *, capture=False, stdin=subprocess.DEVNULL, stdout=None, env=None):
    return subprocess.run(
        args, stdin=stdin, stdout=subprocess.PIPE if capture else stdout,
        env=COMMAND_ENV if env is None else env, check=True, timeout=1800,
    ).stdout


def compose(path, *args, **kwargs):
    env = COMMAND_ENV | {"SNARK_RELEASE": path.name} if re.fullmatch(RELEASE_PATTERN, path.name) else COMMAND_ENV
    return run([
        "/usr/bin/docker", "compose", "--project-name", "snark-ubuntu",
        "--env-file", str(ENV_FILE), "-f", str(path / "compose.ubuntu.yml"),
        "-f", str(path / "compose.ubuntu.ip.yml"), *args,
    ], env=env, **kwargs)


def active():
    path = (ROOT / "current").resolve(strict=True)
    if path.parent != RELEASES or not path.is_dir():
        raise ValueError("Unexpected location of the active release")
    return path


def https():
    settings = {}
    for line in ENV_FILE.read_text().splitlines():
        key, _, value = line.partition("=")
        if key.strip() in {"PORTAL_ORIGIN", "SNARK_BIND_IP"}:
            settings[key.strip()] = value.strip().strip("\"'")
    origin = settings.get("PORTAL_ORIGIN", "")
    host = re.fullmatch(r"https://([a-zA-Z0-9][a-zA-Z0-9.-]*)", origin)
    if not host:
        raise ValueError("PORTAL_ORIGIN must be an HTTPS origin")
    address = str(IPv4Address(settings.get("SNARK_BIND_IP", "")))
    args = ["/usr/bin/curl", "--noproxy", "*", "--resolve", f"{host[1]}:443:{address}"]
    if host[1] == address:
        args += ["--cacert", str(CA)]
    run([*args, "--max-time", "15", "-fsS", "-o", "/dev/null", f"{origin}/login"])


def status():
    current = active()
    say(f"Active release: {current.name}")
    compose(current, "ps", "--format", "table {{.Service}}\t{{.Image}}\t{{.Status}}")
    https()
    say("HTTPS /login: OK")


REPORT_SECONDS = 180
MAX_PROBE_BYTES = 4 * 1024**2


def metric(args, timeout=20):
    """Bound memory and duration even for a large du or Docker inventory."""
    name = Path(args[0]).name
    if timeout <= 0:
        say(f"PARTIAL {name}: report time limit")
        return ""
    deadline = time.monotonic() + timeout
    output = bytearray()
    try:
        with subprocess.Popen(args, cwd="/", env=COMMAND_ENV, stdin=subprocess.DEVNULL,
                              stdout=subprocess.PIPE, stderr=subprocess.DEVNULL) as proc:
            try:
                with selectors.DefaultSelector() as selector:
                    selector.register(proc.stdout, selectors.EVENT_READ)
                    while True:
                        remaining = deadline - time.monotonic()
                        if remaining <= 0 or not selector.select(remaining):
                            raise subprocess.TimeoutExpired(name, timeout)
                        chunk = os.read(proc.stdout.fileno(), 65536)
                        if not chunk:
                            break
                        output.extend(chunk)
                        if len(output) > MAX_PROBE_BYTES:
                            say(f"PARTIAL {name}: output limit")
                            return ""
                if proc.wait(timeout=max(0, deadline - time.monotonic())):
                    say(f"PARTIAL {name}: exit {proc.returncode}")
            finally:
                if proc.poll() is None:
                    proc.kill()
    except (OSError, subprocess.TimeoutExpired) as exc:
        say(f"PARTIAL {name}: {type(exc).__name__}")
        return ""
    return output.decode("utf-8", errors="replace")


def disk_totals(probe):
    # Report only known system paths and machine-generated release/backup identifiers.
    # NUL delimiters prevent a filename containing a newline from injecting a report row.
    allowed = {
        "/", "/usr", "/opt", "/home", "/root", "/tmp", "/srv", "/var", "/snap",
        "/var/log", "/var/log/journal", "/var/cache", "/var/cache/apt", "/var/lib",
        "/var/lib/docker", "/var/lib/containerd", "/var/lib/snapd", "/var/snap",
        "/var/snap/nextcloud", "/srv/snark", "/srv/snark/data", "/srv/snark/data/postgres",
        "/srv/snark/data/rustfs", "/srv/snark/releases", "/srv/snark/backups",
    }
    managed = rf"/srv/snark/(?:releases/{RELEASE_PATTERN}|backups/managed-{RELEASE_PATTERN}-[0-9]{{20}})"
    totals = {}
    roots = [("/", 3), (str(ROOT), 2)]
    for path in ("/var", "/var/lib", "/var/lib/docker", "/var/lib/containerd", "/srv",
                 "/home", "/srv/snark/data", "/srv/snark/data/postgres", "/srv/snark/data/rustfs",
                 "/srv/snark/releases", "/srv/snark/backups"):
        if os.path.ismount(path):
            roots.append((path, 3))
    for path, depth in roots:
        output = probe(["/usr/bin/du", "-x", "-B1", "--null", f"--max-depth={depth}", "--", path], timeout=120)
        for row in output.split("\0"):
            size, _, name = row.partition("\t")
            if size.isascii() and size.isdigit() and (name in allowed or re.fullmatch(managed, name)):
                totals[name] = int(size)
    for name, size in sorted(totals.items(), key=lambda item: -item[1]):
        say(f"{size / 1e9:10.3f} GB  {name}")


def diagnostics():
    deadline = time.monotonic() + REPORT_SECONDS

    def probe(args, timeout=20):
        return metric(args, min(timeout, deadline - time.monotonic()))

    # A directory lock limits concurrent scans without creating files on a full disk.
    fd = os.open(ROOT, os.O_RDONLY | os.O_DIRECTORY)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        say(f"SNARK diagnostics {datetime.now(UTC).isoformat()}")
        try:
            current = active().name
            say("Active release: " + (current if re.fullmatch(RELEASE_PATTERN, current) else "legacy"))
        except (OSError, ValueError):
            say("PARTIAL active release unavailable")
        free = shutil.disk_usage(ROOT).free
        say("Image rotation: " + ("enabled" if ROTATION.is_file() else "disabled"))
        say(f"Available on {ROOT}: {free / 1e9:.3f} GB")
        say(f"Deployment minimum: {MIN_FREE / 1e9:.3f} GB, shortfall: {max(0, MIN_FREE-free) / 1e9:.3f} GB")

        say("Host / uptime / CPU")
        say(probe(["/usr/bin/uname", "-srm"]).strip())
        say(probe(["/usr/bin/uptime"]).strip())
        for line in probe(["/usr/bin/lscpu"]).splitlines():
            if line.startswith(("Architecture:", "CPU(s):", "Model name:", "Thread(s) per core:",
                                "Core(s) per socket:", "Socket(s):", "Hypervisor vendor:", "Virtualization type:",
                                "CPU MHz:", "CPU max MHz:", "CPU min MHz:", "L1", "L2", "L3")):
                say(line)
        for title, args in (
            ("Memory / swap", ["free", "--si", "-h"]),
            ("Load samples (first row since boot)", ["vmstat", "1", "4"]),
            ("Block devices", ["lsblk", "-e", "7", "-o", "NAME,TYPE,SIZE,ROTA,MODEL,FSTYPE"]),
            ("Space", ["df", "-HT", "/", str(ROOT), "/var/lib"]),
            ("Inodes", ["df", "-i", "/", str(ROOT), "/var/lib"]),
            ("System journal", ["journalctl", "--disk-usage", "--no-pager"]),
            ("Docker totals and reclaimable estimates", ["docker", "system", "df"]),
            ("SNARK services", ["docker", "ps", "-a", "--filter", "label=com.docker.compose.project=snark-ubuntu",
                                "--format", "{{.Names}} {{.Image}} {{.Status}}"]),
        ):
            say(title)
            say(probe(["/usr/bin/" + args[0], *args[1:]], timeout=60).strip())
        say("SNARK images: repository, tag, ID, age, size, shared, unique, containers")
        details = probe(["/usr/bin/docker", "system", "df", "-v"], timeout=60)
        for line in details.splitlines():
            if line.startswith("Containers space usage:"):
                break
            if re.match(rf"^snark-portal(?:-tools)?\s+{RELEASE_PATTERN}\s+[0-9a-f]+\s", line):
                say(line)
        say("SNARK containers: CPU, memory, block I/O, PIDs")
        stats = probe(["/usr/bin/docker", "stats", "--no-stream", "--format",
                        "{{.Name}} {{.CPUPerc}} {{.MemUsage}} {{.BlockIO}} {{.PIDs}}"])
        for line in stats.splitlines():
            if line.startswith("snark-ubuntu-"):
                say(line)
        say("Allocated space by directory (nested totals overlap; each filesystem counted separately)")
        disk_totals(probe)
        say("END SNARK diagnostics")
    finally:
        os.close(fd)


def receive(stream, directory):
    digest = hashlib.sha256()
    size = 0
    archive = directory / "source.tar.gz"
    with archive.open("xb") as output:
        while chunk := stream.read(1024 * 1024):
            size += len(chunk)
            if size > 64 * 1024**2:
                raise ValueError("Source archive exceeds 64 MiB")
            digest.update(chunk)
            output.write(chunk)
    return archive, "snark-" + digest.hexdigest()[:20]


def unpack(archive, destination):
    size = 0
    paths = set()
    with tarfile.open(archive, "r:gz") as reader:
        for member in reader:
            name = member.name
            path = PurePosixPath(name)
            if (
                not member.isfile() or member.issparse() or path.is_absolute() or path.as_posix() != name
                or name in paths or any(part.startswith(".") for part in path.parts)
                or name.startswith("public/uploads/")
                or not (name in SOURCE_FILES or (len(path.parts) > 1 and path.parts[0] in SOURCE_DIRS))
            ):
                raise ValueError("Archive contains an unsupported path or entry type")
            size += member.size
            if len(paths) >= 5000 or size > 256 * 1024**2:
                raise ValueError("Extracted source exceeds the release size or file count limit")
            paths.add(name)
            target = destination / name
            target.parent.mkdir(mode=0o755, parents=True, exist_ok=True)
            with target.open("xb") as output, reader.extractfile(member) as content:
                shutil.copyfileobj(content, output)
    if not SOURCE_FILES.issubset(paths) or json.loads((destination / "package.json").read_bytes()).get("name") != "my-project":
        raise ValueError("Archive does not contain the SNARK portal build inputs")


IMAGE_REPOS = ("snark-portal", "snark-portal-tools")
ROTATION = ROOT / ".rotate-images"
PREVIOUS_COUNT = 2


def tags(release):
    return [f"{repo}:{release}" for repo in IMAGE_REPOS]


def release_chain(current):
    # A backup records the actual predecessor. Follow links backwards in time,
    # including repeated publications of a version after a rollback.
    records = {}
    for folder in (ROOT / "backups").iterdir():
        match = re.fullmatch(rf"managed-({RELEASE_PATTERN})-([0-9]{{20}})", folder.name)
        if match and not folder.is_symlink() and (folder / "previous-release").is_file():
            records.setdefault(match[1], []).append((match[2], folder))
    chain = []
    release = current
    cutoff = None
    while re.fullmatch(RELEASE_PATTERN, release):
        first_visit = release not in chain
        if first_visit:
            chain.append(release)
        candidates = [item for item in records.get(release, []) if cutoff is None or item[0] < cutoff]
        if not candidates:
            break
        cutoff, folder = max(candidates)
        if first_visit and len(chain) <= PREVIOUS_COUNT:
            latest = (RELEASES / release / ".latest-backup").read_text().strip()
            if latest != folder.name:
                raise ValueError(f"Uncertain rollback history for {release}")
        release = (folder / "previous-release").read_text().strip()
    if len(chain) < PREVIOUS_COUNT + 1:
        raise ValueError("Incomplete publication history, rotation stopped")
    return chain


def docker_lines(*args):
    return run(["/usr/bin/docker", *args], capture=True).decode().splitlines()


def docker_inventory():
    available = set(docker_lines("image", "ls", "--format", "{{.Repository}}:{{.Tag}}"))
    containers = docker_lines("ps", "--all", "--quiet", "--no-trunc")
    used = set()
    for start in range(0, len(containers), 100):
        batch = containers[start:start + 100]
        if not all(re.fullmatch("[0-9a-f]{64}", item) for item in batch):
            raise ValueError("Unexpected container identifier")
        ids = docker_lines("container", "inspect", "--format", "{{.Image}}", *batch)
        if len(ids) != len(batch) or not all(re.fullmatch("sha256:[0-9a-f]{64}", item) for item in ids):
            raise ValueError("Incomplete container image inventory")
        used.update(ids)
    return available, used


def recorded_images(marker):
    ids = marker.read_text().splitlines()
    if len(ids) != len(IMAGE_REPOS) or not all(re.fullmatch("sha256:[0-9a-f]{64}", value) for value in ids):
        raise ValueError(f"Invalid image manifest for {marker.parent.name}")
    return dict(zip(tags(marker.parent.name), ids))


def version_label(path):
    version = json.loads((path / "package.json").read_bytes()).get("version", "")
    return version if isinstance(version, str) and re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version) else "unknown"


def rotation_plan(expected=()):
    chain = release_chain(active().name)
    protected = chain[:PREVIOUS_COUNT + 1]
    available, used = docker_inventory()
    versions = []
    prepared = []
    for index, release in enumerate(protected):
        path = RELEASES / release
        if path.is_symlink() or (path / ".image-ids").read_bytes() != image_ids(release):
            raise ValueError(f"Missing or changed protected pair {release}")
        versions.append(version_label(path))
        say(f"KEEP {'active' if index == 0 else 'rollback'} {versions[-1]} {release}")

    remove = []
    for path in sorted(RELEASES.iterdir()):
        release = path.name
        if not re.fullmatch(RELEASE_PATTERN, release) or release in protected or path.is_symlink():
            continue
        ready = path / ".image-ids"
        retired = path / ".retired-image-ids"
        if release not in chain or (path / ".pending-deploy").exists():
            if ready.is_file():
                if ready.read_bytes() != image_ids(release):
                    raise ValueError(f"Missing or changed prepared pair {release}")
                prepared.append(release)
                versions.append(version_label(path))
                say(f"KEEP prepared {versions[-1]} {release}")
            continue
        if ready.exists() == retired.exists():
            say(f"SKIP ambiguous or unmanaged {release}")
            continue
        manifest = recorded_images(ready if ready.exists() else retired)
        present = [tag for tag in manifest if tag in available]
        if not present:
            continue
        if ready.exists() and len(present) != len(manifest):
            say(f"SKIP incomplete pair {release}")
            continue
        if used.intersection(manifest.values()):
            say(f"KEEP container reference {release}")
            continue
        if docker_lines("image", "inspect", "--format", "{{.Id}}", *present) != [manifest[t] for t in present]:
            raise ValueError(f"Changed image IDs for {release}")
        say(f"REMOVE {version_label(path)} {release} ({len(present)} tags)")
        remove.append((path, present))
    if expected:
        version, _, release_id = expected[-1].partition("@")
        if versions != [*expected[:-1], version] or (release_id and prepared != [release_id]):
            raise ValueError("Protected versions differ from the requested list. Check the plan.")
    return remove


def rotate_images(confirm=False, expected=()):
    before = shutil.disk_usage(ROOT).free
    plan = rotation_plan(expected)
    say(f"Free before: {before / 1e9:.2f} GB")
    if confirm and input("Type ROTATE to remove the listed tags and enable rotation: ") != "ROTATE":
        raise ValueError("Cancelled")
    for path, present in plan:
        # Keep the manifest across partial removals so a retry can verify remaining tags.
        ready = path / ".image-ids"
        retired = path / ".retired-image-ids"
        manifest = recorded_images(ready if ready.exists() else retired)
        available, used = docker_inventory()
        actual = [tag for tag in manifest if tag in available]
        if (actual != present or used.intersection(manifest.values()) or
                docker_lines("image", "inspect", "--format", "{{.Id}}", *present) != [manifest[t] for t in present]):
            raise ValueError("Inventory changed before removal. Review a new plan.")
        if ready.exists():
            ready.rename(retired)
        run(["/usr/bin/docker", "image", "rm", "--no-prune", *present])
    after = shutil.disk_usage(ROOT).free
    say(f"Free after: {after / 1e9:.2f} GB (change {(after-before) / 1e9:+.2f} GB)")


def manage_rotation(option, expected=()):
    if expected and (option != "--enable-rotation" or len(expected) != 4):
        raise ValueError("Expected active, two rollback versions and one prepared version")
    if os.geteuid() != 0:
        raise ValueError("Local administrator required")
    with (ROOT / ".deployment.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if option == "--rotation-plan":
            rotation_plan()
        elif option == "--enable-rotation":
            rotate_images(confirm=True, expected=expected)
            ROTATION.touch(mode=0o600)
            say("SNARK image rotation enabled")
        elif option == "--disable-rotation":
            ROTATION.unlink(missing_ok=True)
            say("SNARK image rotation disabled")
        else:
            raise ValueError("Unknown maintenance option")


def after_publication(path):
    try:
        (path / ".pending-deploy").unlink(missing_ok=True)
        if ROTATION.is_file():
            rotate_images()
    except Exception as error:
        # Publication and backup succeeded. A maintenance failure must not trigger redeployment.
        say(f"WARNING: image rotation incomplete ({type(error).__name__}: {error})")


def image_ids(release):
    return run([
        "/usr/bin/docker", "image", "inspect", "--format", "{{.Id}}",
        *tags(release),
    ], capture=True)


def history(path, database=DATABASE):
    return compose(path, "exec", "-T", "postgres", "psql", "-XqAt", "-F", " ",
                   "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", database,
                   "-c", "SELECT created_at, hash FROM drizzle.__drizzle_migrations ORDER BY created_at", capture=True)


def migration_list(path):
    migrations = path / "lib/db/migrations"
    rows = []
    for entry in json.loads((migrations / "meta/_journal.json").read_bytes())["entries"]:
        tag, timestamp = entry["tag"], entry["when"]
        if not re.fullmatch(r"[a-zA-Z0-9_]+", tag) or type(timestamp) is not int or (rows and timestamp <= rows[-1][0]):
            raise ValueError("Unexpected migration journal entry")
        rows.append((timestamp, hashlib.sha256((migrations / (tag + ".sql")).read_bytes()).hexdigest()))
    return "".join(f"{timestamp} {digest}\n" for timestamp, digest in rows).encode()


def build(stream):
    with tempfile.TemporaryDirectory(prefix=".incoming-", dir=RELEASES) as temporary:
        directory = Path(temporary)
        archive, release = receive(stream, directory)
        source = directory / "source"
        source.mkdir(mode=0o755)
        unpack(archive, source)
        if not migration_list(source).startswith(history(active())):
            raise ValueError("The source archive changes the applied migration history")
        path = RELEASES / release
        ready = path / ".image-ids"
        retired = path / ".retired-image-ids"
        if path.exists():
            if path.is_symlink():
                raise ValueError("Unexpected release symlink")
            if ready.is_file() and ready.read_bytes() == image_ids(release):
                if (path / ".pending-deploy").exists():
                    retired.unlink(missing_ok=True)
                if active() != path:
                    (path / ".pending-deploy").touch()
            elif retired.is_file() and not ready.exists() and active() != path:
                # The archive has the same digest as the retained release directory.
                recorded_images(retired)
                (path / ".pending-deploy").touch()
                build_images(path)
                retired.unlink()
            else:
                raise ValueError("An incomplete release with this identifier already exists")
        else:
            shutil.copytree(TEMPLATE, source, dirs_exist_ok=True)
            source.rename(path)
            try:
                build_images(path)
            except BaseException:
                if active() != path:
                    shutil.rmtree(path)
                raise
        say(f"READY {release}")


def build_images(path):
    compose(path, "--profile", "setup", "build", "portal", "portal-tools")
    compose(path, "run", "--rm", "--no-deps", "-T", "portal-tools", "node", "-e",
            'require("fs").accessSync("/app/lib/db/migrations/meta/_journal.json", require("fs").constants.R_OK)')
    ids = image_ids(path.name)
    with tempfile.NamedTemporaryFile(dir=path, delete=False) as file:
        file.write(ids)
    os.replace(file.name, path / ".image-ids")


def replace_file(path, contents):
    properties = path.stat()
    fd, temporary = tempfile.mkstemp(prefix=".update-", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as output:
            os.fchown(output.fileno(), properties.st_uid, properties.st_gid)
            os.fchmod(output.fileno(), properties.st_mode & 0o777)
            output.write(contents)
            output.flush()
            os.fsync(output.fileno())
        os.replace(temporary, path)
    finally:
        Path(temporary).unlink(missing_ok=True)


def select(path, env):
    replace_file(ENV_FILE, env)
    with tempfile.TemporaryDirectory(prefix=".activate-", dir=ROOT) as temporary:
        link = Path(temporary) / "current"
        link.symlink_to(path)
        link.replace(ROOT / "current")


def copy_backup(previous, release, stamp, backup, env):
    names = ["postgres.dump", "rustfs.tar", "env.local", "previous-release"]
    with (backup / "postgres.dump").open("xb") as output:
        compose(previous, "exec", "-T", "postgres", "pg_dump", "-U", "postgres", "-Fc", DATABASE, stdout=output)
    run(["/usr/bin/tar", "--numeric-owner", "-C", str(ROOT / "data"),
         "-cpf", str(backup / "rustfs.tar"), "rustfs"])
    (backup / "env.local").write_bytes(env)
    (backup / "previous-release").write_text(previous.name + "\n")
    digests = run(["/usr/bin/sha256sum", *(str(backup / name) for name in names)], capture=True)
    (backup / "SHA256SUMS").write_bytes(digests.replace(os.fsencode(backup) + b"/", b""))
    archive = backup / "backup.cms"
    with archive.open("xb") as output, subprocess.Popen(
        ["/usr/bin/tar", "-C", str(backup), "-cf", "-", *names, "SHA256SUMS"],
        stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, env=COMMAND_ENV,
    ) as tar:
        run(["/usr/bin/openssl", "cms", "-encrypt", "-stream", "-binary", "-aes-256-gcm",
             "-outform", "DER", str(RECIPIENT)], stdin=tar.stdout, stdout=output)
        if tar.wait() != 0:
            raise ValueError("Could not encrypt the complete backup")
    (RELEASES / release / ".latest-backup").write_text(f"managed-{release}-{stamp}\n")


def db_tool(path, *args, **kwargs):
    return compose(path, "exec", "-T", "postgres", *args, **kwargs)


def restore_previous(previous, path, saved_db, failed_db, original_env, changed_schema, selected):
    compose(path, "stop", "-t", "20", "caddy", "portal")
    if selected:
        select(previous, original_env)
    if changed_schema:
        db_tool(previous, "psql", "-Xq", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres", "-c",
                f'BEGIN; ALTER DATABASE "{DATABASE}" RENAME TO "{failed_db}"; '
                f'ALTER DATABASE "{saved_db}" RENAME TO "{DATABASE}"; COMMIT;')
    compose(previous, "up", "-d", "--no-build", "--wait", "--wait-timeout", "120", "caddy")
    https()


def deploy(release):
    path = RELEASES / release
    previous = active()
    ready = path / ".image-ids"
    if not ready.is_file() or ready.read_bytes() != image_ids(release):
        raise ValueError("Release was not built by the gateway or its images have changed")
    if previous == path:
        status()
        return
    original_env = ENV_FILE.read_bytes()
    env, count = re.subn(rb"(?m)^SNARK_RELEASE=[^\r\n]*", b"SNARK_RELEASE=" + release.encode(), original_env)
    if count != 1:
        raise ValueError("Expected a single SNARK_RELEASE setting")
    expected = migration_list(path)
    if not expected.startswith(history(previous)):
        raise ValueError("Applied migration history changed after the build")

    stamp = datetime.now(UTC).strftime("%Y%m%d%H%M%S%f")
    backup = ROOT / "backups" / f"managed-{release}-{stamp}"
    backup.mkdir(mode=0o700)
    saved_db, failed_db = f"snark_saved_{stamp}", f"snark_failed_{stamp}"
    changed_schema, selected, publication_started = False, False, False
    try:
        say("Saving and rehearsing a backup before updating the portal")
        compose(previous, "stop", "-t", "20", "caddy", "portal", "rustfs")
        live_history = history(previous)
        if not expected.startswith(live_history):
            raise ValueError("Applied migration history changed before the update")
        copy_backup(previous, release, stamp, backup, original_env)
        db_tool(previous, "createdb", "-U", "postgres", "-T", "template0", saved_db)
        with (backup / "postgres.dump").open("rb") as source:
            db_tool(previous, "pg_restore", "--exit-on-error", "-U", "postgres", "-d", saved_db, stdin=source)
        if history(previous, saved_db) != live_history:
            raise ValueError("The restored database has a different migration history")
        compose(previous, "start", "rustfs")

        if expected != live_history:
            changed_schema = True
            say("Applying pending Drizzle migrations")
            compose(path, "run", "--rm", "--no-deps", "-T", "portal-tools")
        if history(previous) != expected:
            raise ValueError("The applied migration history does not match the release")
        compose(path, "up", "-d", "--no-build", "--no-deps", "--wait", "--wait-timeout", "120", "portal")
        compose(path, "exec", "-T", "portal", "node", "-e",
                """fetch('http://127.0.0.1:3000/login').then(async r => {
                       if (!r.ok || !(await r.text()).includes('Вход в корпоративный портал')) process.exit(1)
                   }).catch(() => process.exit(1))""")

        selected = True
        select(path, env)
        publication_started = True
        compose(path, "up", "-d", "--no-build", "--no-deps", "--wait", "--wait-timeout", "120", "caddy")
        https()
    except BaseException:
        if not publication_started:
            say("Update failed before publication. Restoring the previous release.")
            restore_previous(previous, path, saved_db, failed_db, original_env, changed_schema, selected)
        else:
            say("Check failed after publication began. The new data and the pre-release backup are available.")
        raise

    with contextlib.suppress(subprocess.SubprocessError):
        db_tool(path, "dropdb", "-U", "postgres", saved_db)
    say(f"DEPLOYED {release}")
    say(f"Backup directory: {backup}")
    after_publication(path)


def encrypted_backup(release):
    name = (RELEASES / release / ".latest-backup").read_text().strip()
    if not re.fullmatch(r"managed-" + re.escape(release) + r"-[0-9]{20}", name):
        raise ValueError("Unexpected backup location")
    with (ROOT / "backups" / name / "backup.cms").open("rb") as source:
        shutil.copyfileobj(source, sys.stdout.buffer)


def main():
    if len(sys.argv) > 1:
        manage_rotation(sys.argv[1], sys.argv[2:])
        return
    stream = sys.stdin.buffer
    request = stream.readline(128)
    if request == b"status\n":
        status()
        return
    if request == b"diagnostics\n":
        diagnostics()
        return
    command = re.fullmatch(rb"(deploy|backup) (" + RELEASE_PATTERN.encode() + rb")\n", request)
    if command and command[1] == b"backup":
        encrypted_backup(command[2].decode())
        return
    if request != b"build\n" and not command:
        raise ValueError("Unsupported deploy command")

    if shutil.disk_usage(ROOT).free < MIN_FREE:
        raise ValueError("The deployment host has less than 8 GiB free")
    with (ROOT / ".deployment.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if request == b"build\n":
            build(stream)
        else:
            deploy(command[2].decode())


if __name__ == "__main__":
    os.umask(0o022)
    try:
        main()
    except (OSError, ValueError, subprocess.SubprocessError, KeyError, tarfile.TarError) as error:
        message = error.args[0] if isinstance(error, ValueError) else error.__class__.__name__
        sys.exit(f"SNARK deploy failed: {message}")
