import importlib.util
import io
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

ACCESS = Path(__file__).resolve().parents[2] / "deploy/ubuntu/access"


def load(path):
    spec = importlib.util.spec_from_file_location(path.stem, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


gateway = load(ACCESS / "gateway.py")
client = load(ACCESS / "client.py")
installer = load(ACCESS / "diagnostics_update.py")


class Diagnostics(unittest.TestCase):
    def request(self, line):
        with patch.object(sys, "argv", ["gateway"]), patch.object(sys, "stdin", buffer=io.BytesIO(line)):
            gateway.main()

    def test_allowed_on_full_disk(self):
        with patch.object(gateway, "diagnostics") as report, patch.object(gateway.shutil, "disk_usage") as disk:
            disk.return_value.free = 0
            self.request(b"diagnostics\n")
            report.assert_called_once_with()
            disk.assert_not_called()
            with self.assertRaisesRegex(ValueError, "8 GiB"):
                self.request(b"deploy snark-0123456789abcdef0123\n")

    def test_rejects_arguments_and_shell(self):
        for command in ["diagnostics /etc", "diagnostics;id", "diagnostics\nstatus", "diagnostics ", "prune"]:
            result = subprocess.run(["/bin/bash", str(ACCESS / "dispatch.sh")],
                                    env={"SSH_ORIGINAL_COMMAND": command}, capture_output=True)
            self.assertEqual(result.returncode, 64)
            if "\n" not in command:
                with self.assertRaises(ValueError):
                    self.request(command.encode() + b"\n")

    def test_dispatch_forwards_only_the_fixed_request(self):
        dispatch = (ACCESS / "dispatch.sh").read_text().replace(
            "/usr/bin/sudo -n -- /usr/local/sbin/snark-deploy-gateway", "/bin/cat").replace("/usr/bin/cat", shutil.which("cat"))
        for command in ["diagnostics", "status", "backup snark-0123456789abcdef0123"]:
            result = subprocess.run(["/bin/bash", "-c", dispatch], env={"SSH_ORIGINAL_COMMAND": command},
                                    input=b"build\n", capture_output=True, check=True)
            self.assertEqual(result.stdout, (command + "\n").encode())
        result = subprocess.run(["/bin/bash", "-c", dispatch], env={"SSH_ORIGINAL_COMMAND": "build"},
                                input=b"archive", capture_output=True, check=True)
        self.assertEqual(result.stdout, b"build\narchive")

    def test_client_and_existing_commands(self):
        with patch.object(client, "KEY", ACCESS / "client.py"), patch.object(client, "portal_command") as send:
            for args in [["diagnostics"], ["status"], ["deploy", "snark-0123456789abcdef0123"]]:
                with patch.object(sys, "argv", ["client.py", *args]):
                    client.main()
                    send.assert_called_with(" ".join(args))
        with patch.object(gateway, "status") as status:
            self.request(b"status\n")
            status.assert_called_once_with()

    def test_report_filters_paths_and_handles_missing_probes(self):
        def probe(args, timeout=20):
            if args[0].endswith("/du"):
                return "42\t/srv/snark/data/postgres\0" + "1\t/home/private\n1\t/var\0"
            if "stats" in args:
                return "snark-ubuntu-portal-1 5%\nprivate-container\n"
            return ""
        with tempfile.TemporaryDirectory() as root, patch.object(gateway, "ROOT", Path(root)), \
             patch.object(gateway, "active", return_value=Path("snark-0123456789abcdef0123")), \
             patch.object(gateway, "metric", side_effect=probe), redirect_stdout(io.StringIO()) as out:
            self.request(b"diagnostics\n")
            self.assertIn("/srv/snark/data/postgres", out.getvalue())
            self.assertIn("portal-1 5%", out.getvalue())
            self.assertNotIn("private", out.getvalue())
            self.assertTrue(out.getvalue().endswith("END SNARK diagnostics\n"))
        with patch.object(subprocess, "Popen", side_effect=subprocess.TimeoutExpired("secret", 1)), \
             redirect_stdout(io.StringIO()) as out:
            self.assertEqual(gateway.metric(["/usr/bin/du"]), "")
            self.assertIn("PARTIAL du", out.getvalue())
            self.assertNotIn("secret", out.getvalue())

    def test_probe_limits_and_stderr(self):
        python = [sys.executable, "-I", "-c"]
        with redirect_stdout(io.StringIO()) as out:
            self.assertEqual(gateway.metric(python + ["import sys; print('ok'); print('private',file=sys.stderr)"]), "ok\n")
            self.assertEqual(gateway.metric(python + ["import time; time.sleep(5)"], 0.1), "")
            with patch.object(gateway, "MAX_PROBE_BYTES", 128):
                self.assertEqual(gateway.metric(python + ["print('x'*5000)"]), "")
            self.assertNotIn("private", out.getvalue())
            self.assertIn("output limit", out.getvalue())

    def test_standalone_upgrade_rollback_and_repeat(self):
        with tempfile.TemporaryDirectory() as tmp, redirect_stdout(io.StringIO()):
            root = Path(tmp)
            bundle = root / "update.py"
            installer.pack(bundle)
            update = load(bundle)
            targets = []
            for name, _, _ in update.TARGETS:
                path = root / name
                path.write_bytes(b"old")
                targets.append((name, str(path), (update.digest(b"old"),)))
            update.TARGETS = targets
            update.trusted_directory = lambda directory: None
            update.check_dispatch = lambda: None
            original_stat = Path.stat
            def owned(path, *args, **kwargs):
                values = list(original_stat(path, *args, **kwargs))
                values[4] = values[5] = 0
                values[0] = (values[0] & ~0o7777) | 0o755
                return os.stat_result(values)
            mkdir = tempfile.mkdtemp
            with patch.object(Path, "stat", owned), patch.object(tempfile, "mkdtemp", side_effect=lambda **kw: mkdir(dir=root)):
                (root/"dispatch.sh").write_bytes(b"custom")
                with self.assertRaisesRegex(RuntimeError, "Local changes"):
                    update.install()
                self.assertEqual((root/"gateway.py").read_bytes(), b"old")
                (root/"dispatch.sh").write_bytes(b"old")
                with patch.object(update, "check_dispatch", side_effect=RuntimeError("failed")):
                    with self.assertRaisesRegex(RuntimeError, "failed"):
                        update.install()
                self.assertEqual((root/"gateway.py").read_bytes(), b"old")
                update.install()
                update.install()
                for name, path, _ in targets:
                    self.assertEqual(Path(path).read_bytes(), (ACCESS/name).read_bytes())
