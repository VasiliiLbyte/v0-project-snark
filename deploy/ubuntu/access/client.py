#!/usr/bin/env python3

import argparse
import gzip
import io
import os
import stat
import subprocess
import tarfile
import tempfile
from pathlib import Path

FILES = (
    "package.json", "pnpm-lock.yaml", "tsconfig.json", "drizzle.config.ts",
    "next-env.d.ts", "next.config.mjs", "postcss.config.mjs", "middleware.ts", "instrumentation.ts",
)
DIRECTORIES = ("app", "components", "hooks", "lib", "public", "types", "scripts")
KEY = Path.home() / ".ssh/snark-ubuntu-204-release"
SSH = ["ssh", "-T", "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes",
       "-o", "IdentitiesOnly=yes", "-i", str(KEY), "-l", "snark-deploy", "snark-ubuntu-204"]


def file_list(root):
    entries = subprocess.check_output([
        "git", "ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", *FILES, *DIRECTORIES,
    ], cwd=root)
    paths = sorted(set(os.fsdecode(entry) for entry in entries.split(b"\0") if entry))
    for name in paths:
        path = Path(name)
        if name.startswith("public/uploads/") or any(part.startswith(".") for part in path.parts):
            continue
        source = root / name
        if not stat.S_ISREG(source.lstat().st_mode):
            raise ValueError(f"Release input is not a regular file: {path}")
        yield name, source.read_bytes()


def build():
    root = Path(subprocess.check_output(["git", "rev-parse", "--show-toplevel"], text=True).strip())
    with tempfile.TemporaryFile() as archive:
        with gzip.GzipFile(filename="", mode="wb", mtime=0, fileobj=archive) as compressed:
            with tarfile.open(fileobj=compressed, mode="w") as output:
                for name, content in file_list(root):
                    file = tarfile.TarInfo(name)
                    file.size = len(content)
                    file.mode = 0o644
                    output.addfile(file, io.BytesIO(content))
        archive.seek(0)
        subprocess.run([*SSH, "build"], check=True, stdin=archive)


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
    commands.add_parser("build")
    commands.add_parser("deploy").add_argument("release")
    export = commands.add_parser("backup")
    export.add_argument("release")
    export.add_argument("output", type=Path)
    args = parser.parse_args()

    if not KEY.is_file():
        parser.error(f"Ключ выкладки отсутствует: {KEY}")
    if args.command == "build":
        build()
    elif args.command == "backup":
        backup(args.release, args.output)
    else:
        command = f"deploy {args.release}" if args.command == "deploy" else "status"
        subprocess.run([*SSH, command], check=True, stdin=subprocess.DEVNULL)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        raise SystemExit(str(error))
