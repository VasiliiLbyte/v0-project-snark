#!/usr/bin/env python3
"""Build a self-contained, operator-installed update for the SNARK gateway."""

import base64
import hashlib
import os
import stat
import subprocess
import sys
import tempfile
import textwrap
import zlib
from pathlib import Path

# Only upgrade known installations. Preserve any local administrator edits.
TARGETS = (
    ("gateway.py", "/usr/local/sbin/snark-deploy-gateway",
     ("b7c56f983bc6573d50bb708dbff0f6e767ea5ef48124c0da841be575e4365f1e",
      "b4a9e9ed4482c8cfe315616df7fb12c244097c153f970ce22b8f4f5632d33a1e")),
    ("dispatch.sh", "/usr/local/libexec/snark-deploy-dispatch",
     ("64aade8dd7c3c62e583ec1ae32d9ad5946ea32723faefd68c30f5a8bb8e19005",)),
)
PAYLOAD = None  # replaced by pack()
ENV = {"PATH": "/usr/sbin:/usr/bin:/sbin:/bin", "HOME": "/root", "LANG": "C.UTF-8"}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def pack(output):
    source = Path(__file__).resolve()
    entries = {}
    for name, _, _ in TARGETS:
        data = (source.parent / name).read_bytes()
        encoded = base64.b64encode(zlib.compress(data, 9)).decode("ascii")
        entries[name] = (digest(data), textwrap.wrap(encoded, 76))
    payload = "{\n" + "".join(
        f"    {name!r}: ({checksum!r}, (\n" + "".join(f"        {line!r}\n" for line in lines) + "    )),\n"
        for name, (checksum, lines) in entries.items()
    ) + "}"
    script = source.read_text().replace("PAYLOAD = None  # replaced by pack()", "PAYLOAD = " + payload, 1)
    compile(script, str(output), "exec")
    with output.open("x", encoding="utf-8") as file:
        file.write(script)
    print(digest(script.encode()), output)


def atomic_write(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as file:
        temporary = Path(file.name)
        try:
            file.write(data)
            file.flush()
            os.fchmod(file.fileno(), 0o755)
            os.fsync(file.fileno())
            file.close()
            os.replace(temporary, path)
        finally:
            temporary.unlink(missing_ok=True)


def check_dispatch():
    # Exercise the actual forced-command entry point with its normal privileges.
    result = subprocess.run(
        ["/usr/sbin/runuser", "-u", "snark-deploy", "--", "/usr/bin/env",
         "SSH_ORIGINAL_COMMAND=diagnostics", TARGETS[1][1]],
        env=ENV, cwd="/", stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
        check=True, timeout=360,
    )
    if not result.stdout.endswith(b"END SNARK diagnostics\n"):
        raise RuntimeError("Missing diagnostics completion marker")
    for line in result.stdout.splitlines():
        if line.startswith((b"Available on ", b"Deployment minimum:", b"PARTIAL ")):
            print(line.decode("utf-8", "replace"))


def trusted_directory(directory):
    for path in (directory, *directory.parents):
        info = path.lstat()
        if not stat.S_ISDIR(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o022:
            raise RuntimeError(f"Untrusted installation directory: {path}")


def install():
    trusted_directory(Path("/etc/snark-deploy"))
    updates = []
    for name, target, original in TARGETS:
        path = Path(target)
        trusted_directory(path.parent)
        info = path.stat()
        if (path.is_symlink() or not path.is_file() or info.st_uid != 0 or info.st_gid != 0
                or stat.S_IMODE(info.st_mode) != 0o755):
            raise RuntimeError(f"Unexpected ownership, permissions or type: {path}")
        old = path.read_bytes()
        checksum, encoded = PAYLOAD[name]
        new = zlib.decompress(base64.b64decode(encoded, validate=True))
        if digest(new) != checksum:
            raise RuntimeError(f"Damaged update: {name}")
        if name == "gateway.py":
            compile(new, target, "exec")
        else:
            subprocess.run(["/bin/bash", "-n"], input=new, env=ENV, check=True)
        if old == new:
            continue
        if digest(old) not in original:
            raise RuntimeError(f"Local changes in {path}, SHA256 {digest(old)}. Stop for review.")
        updates.append((path, old, new))

    changed = []
    if updates:
        backup = Path(tempfile.mkdtemp(prefix="before-gateway-update-", dir="/etc/snark-deploy"))
        for path, old, _ in updates:
            (backup / path.name).write_bytes(old)
        print("Gateway backup:", backup, flush=True)
    try:
        for path, old, new in updates:
            atomic_write(path, new)
            changed.append((path, old))
        check_dispatch()
    except BaseException:
        for path, old in reversed(changed):
            atomic_write(path, old)
        raise
    print("SNARK gateway update OK")


if __name__ == "__main__":
    if PAYLOAD is None:
        if len(sys.argv) != 2:
            sys.exit("Usage: diagnostics_update.py OUTPUT.py")
        pack(Path(sys.argv[1]))
    else:
        if len(sys.argv) != 1 or os.geteuid() != 0:
            sys.exit("Run the generated file with sudo /usr/bin/python3 -I")
        os.umask(0o077)
        os.chdir("/")
        install()
