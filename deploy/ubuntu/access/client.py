#!/usr/bin/env python3

import argparse
import gzip
import io
import json
import os
import re
import subprocess
import tarfile
import tempfile
from pathlib import Path

FILES = (
    "package.json", "pnpm-lock.yaml", "tsconfig.json", "drizzle.config.ts",
    "next-env.d.ts", "next.config.mjs", "postcss.config.mjs", "middleware.ts", "instrumentation.ts",
)
DIRECTORIES = ("app", "components", "hooks", "lib", "public", "types", "scripts")
METADATA = "lib/config/release-metadata.ts"
RELEASE_PATTERN = r"snark-[0-9a-f]{20}"
KEY = Path.home() / ".ssh/snark-ubuntu-204-release"
SSH = ["ssh", "-T", "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes",
       "-o", "IdentitiesOnly=yes", "-i", str(KEY), "-l", "snark-deploy", "snark-ubuntu-204"]


def git_output(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


def package_commit(commit, archive):
    snapshot = subprocess.check_output(["git", "archive", "--format=tar", commit, "--", *FILES, *DIRECTORIES])
    with tarfile.open(fileobj=io.BytesIO(snapshot), mode="r:") as source:
        with gzip.GzipFile(filename="", mode="wb", mtime=0, fileobj=archive) as compressed:
            with tarfile.open(fileobj=compressed, mode="w") as output:
                for member in sorted(source.getmembers(), key=lambda entry: entry.name):
                    name = member.name
                    if member.isdir() or name.startswith("public/uploads/") or any(
                        part.startswith(".") for part in Path(name).parts
                    ):
                        continue
                    if not member.isfile():
                        raise ValueError(f"Release input is not a regular file: {name}")
                    file = tarfile.TarInfo(name)
                    file.mode = 0o644
                    if name == METADATA:
                        content = f'export const buildCommit: string | null = "{commit[:7]}"\n'.encode()
                        file.size = len(content)
                        output.addfile(file, io.BytesIO(content))
                    else:
                        file.size = member.size
                        with source.extractfile(member) as entry:
                            output.addfile(file, entry)


def build(revision):
    commit = git_output("rev-parse", "--verify", "--end-of-options", f"{revision}^{{commit}}")
    print(f"Building commit {commit}", flush=True)
    release = None
    with tempfile.TemporaryFile() as archive:
        package_commit(commit, archive)
        archive.seek(0)
        with subprocess.Popen([*SSH, "build"], stdin=archive, stdout=subprocess.PIPE, text=True) as remote:
            for line in remote.stdout:
                print(line, end="", flush=True)
                result = re.fullmatch(rf"READY ({RELEASE_PATTERN})", line.strip())
                if result:
                    release = result[1]
            if remote.wait() != 0 or not release:
                raise ValueError("Gateway did not confirm a built release")
    return release


def portal_command(command):
    subprocess.run([*SSH, command], check=True, stdin=subprocess.DEVNULL)


def commit_next_version(prompt_id):
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}-\d{2,}", prompt_id):
        raise ValueError("Укажите ID задачи в формате YYYY-MM-DD-NN")
    if git_output("status", "--porcelain", "--untracked-files=no"):
        raise ValueError("Сохраните изменения в коммите перед выпуском")
    if not git_output("branch", "--show-current"):
        raise ValueError("Переключитесь на ветку выпуска")
    previous_commit = git_output("rev-parse", "HEAD")
    package = Path("package.json")
    original = package.read_bytes()
    metadata = json.loads(original)
    current = re.fullmatch(r"(\d+)\.(\d+)\.(\d+)", metadata["version"])
    if not current:
        raise ValueError("package.json должен содержать номер версии в формате X.Y.Z")
    version = f"{current[1]}.{current[2]}.{int(current[3]) + 1}"
    metadata["version"] = version
    bumped = (json.dumps(metadata, indent=2, ensure_ascii=False) + "\n").encode()
    package.write_bytes(bumped)
    try:
        for check in ("typecheck", "test", "lint"):
            subprocess.run(["pnpm", check], check=True)
        subprocess.run([
            "git", "commit", "--only", "-m", f"chore: выпустить портал {version} [{prompt_id}]", "--", "package.json",
        ], check=True)
    except (OSError, subprocess.SubprocessError):
        if package.read_bytes() == bumped and git_output("rev-parse", "HEAD") == previous_commit:
            package.write_bytes(original)
        raise
    return version, git_output("rev-parse", "HEAD")


def publish(prompt_id, backup_directory):
    if not backup_directory.is_dir() or not os.access(backup_directory, os.W_OK):
        raise ValueError("Укажите существующий каталог для зашифрованной копии")
    version, commit = commit_next_version(prompt_id)
    release = build(commit)
    portal_command(f"deploy {release}")
    backup(release, backup_directory / f"{release}.cms")
    print(f"Выпуск {version} · {commit[:7]} опубликован как {release}", flush=True)


def backup(release, output):
    with tempfile.NamedTemporaryFile(prefix=".snark-backup-", dir=output.parent, delete=False) as archive:
        temporary = Path(archive.name)
    try:
        with temporary.open("wb") as archive:
            subprocess.run([*SSH, f"backup {release}"], check=True, stdout=archive)
        os.link(temporary, output)
    finally:
        temporary.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description="Сборка и выкладка портала СНАРК на Ubuntu-пилот")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("status")
    commands.add_parser("diagnostics", help="Read host, disk and Docker metrics")
    commands.add_parser("build").add_argument("commit", nargs="?", default="HEAD")
    commands.add_parser("deploy").add_argument("release")
    export = commands.add_parser("backup")
    export.add_argument("release")
    export.add_argument("output", type=Path)
    release = commands.add_parser("release")
    release.add_argument("prompt_id")
    release.add_argument("backup_directory", type=Path)
    args = parser.parse_args()

    if not KEY.is_file():
        parser.error(f"Ключ выкладки отсутствует: {KEY}")
    if args.command == "build":
        os.chdir(git_output("rev-parse", "--show-toplevel"))
        build(args.commit)
    elif args.command == "release":
        backup_directory = args.backup_directory.resolve()
        os.chdir(git_output("rev-parse", "--show-toplevel"))
        publish(args.prompt_id, backup_directory)
    elif args.command == "backup":
        backup(args.release, args.output)
    else:
        command = f"deploy {args.release}" if args.command == "deploy" else args.command
        portal_command(command)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        raise SystemExit(str(error))
