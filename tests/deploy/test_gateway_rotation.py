import io
import json
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

from test_gateway_diagnostics import gateway as g


def release(n):
    return f"snark-{n:020x}"


class Rotation(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.releases = self.root / "releases"
        self.releases.mkdir()
        (self.root / "backups").mkdir()
        self.images = {}
        self.used = set()
        self.removed = []
        self.output = io.StringIO()
        self.enterContext(redirect_stdout(self.output))
        self.enterContext(
            patch.multiple(
                g,
                ROOT=self.root,
                RELEASES=self.releases,
                ROTATION=self.root / ".rotate-images",
                run=self.docker,
            )
        )
        for n in range(9, 15):
            path = self.releases / release(n)
            path.mkdir()
            (path / "package.json").write_text(json.dumps({"version": f"0.1.{n}"}))
            self.add_pair(n)
            if 9 < n < 14:
                self.publish(n, n - 1, n)
        (self.root / "current").symlink_to(self.releases / release(13))

    def publish(self, n, previous, stamp):
        folder = self.root / "backups" / f"managed-{release(n)}-{stamp:020d}"
        folder.mkdir()
        (folder / "previous-release").write_text(release(previous) + "\n")
        (self.releases / release(n) / ".latest-backup").write_text(folder.name + "\n")

    def add_pair(self, n):
        for i, tag in enumerate(g.tags(release(n))):
            self.images[tag] = f"sha256:{2*n+i:064x}"
        (self.releases / release(n) / ".image-ids").write_bytes(g.image_ids(release(n)))

    def docker(self, args, **kwargs):
        self.assertEqual(args[0], "/usr/bin/docker")
        if args[1:3] == ["image", "ls"]:
            lines = list(self.images)
        elif args[1] == "ps":
            lines = ["e" * 64] if self.used else []
        elif args[1:3] == ["container", "inspect"]:
            lines = sorted(self.used)
        elif args[1:3] == ["image", "inspect"]:
            lines = [self.images[tag] for tag in args[5:]]
        elif args[1:4] == ["image", "rm", "--no-prune"]:
            for tag in args[4:]:
                self.removed.append(tag)
                del self.images[tag]
            return
        else:
            self.fail(f"Unexpected command {args}")
        return "".join(line + "\n" for line in lines).encode()

    def test_preview_cancel_enable_and_repeat(self):
        self.images["unrelated:latest"] = "untouched"
        with patch.object(g.os, "geteuid", return_value=0):
            g.manage_rotation("--rotation-plan")
            with patch("builtins.input", return_value="no"), self.assertRaises(ValueError):
                g.manage_rotation("--enable-rotation")
            self.assertEqual(self.removed, [])
            self.assertFalse(g.ROTATION.exists())
            with patch("builtins.input", return_value="ROTATE"):
                g.manage_rotation("--enable-rotation", ["0.1.13", "0.1.12", "0.1.11", "0.1.14"])
            self.assertTrue(g.ROTATION.exists())
            g.rotate_images()
            self.assertEqual(self.removed, g.tags(release(9)) + g.tags(release(10)))
            for n in range(11, 15):
                self.assertEqual(
                    g.image_ids(release(n)), (self.releases / release(n) / ".image-ids").read_bytes()
                )
            self.assertIn("unrelated:latest", self.images)
            self.assertEqual(len(list((self.root / "backups").iterdir())), 4)
            self.assertIn("KEEP prepared 0.1.14", self.output.getvalue())
            g.manage_rotation("--disable-rotation")
            self.assertFalse(g.ROTATION.exists())

    def test_first_run_requires_exact_versions_when_supplied(self):
        with patch.object(g.os, "geteuid", return_value=0), patch("builtins.input", return_value="ROTATE"):
            with self.assertRaisesRegex(ValueError, "Protected versions"):
                g.manage_rotation("--enable-rotation", ["0.1.13", "0.1.12", "0.1.11", "0.1.15"])
        self.assertFalse(g.ROTATION.exists())
        self.assertEqual(self.removed, [])

    def test_recheck_after_confirmation(self):
        def changed_inventory(prompt):
            self.used.add(self.images[g.tags(release(9))[0]])
            return "ROTATE"

        with patch("builtins.input", side_effect=changed_inventory):
            with self.assertRaisesRegex(ValueError, "Inventory changed"):
                g.rotate_images(confirm=True)
        self.assertEqual(self.removed, [])

    def test_ready_id_must_match_even_when_version_matches(self):
        versions = ["0.1.13", "0.1.12", "0.1.11"]
        with self.assertRaisesRegex(ValueError, "Protected versions"):
            g.rotation_plan(versions + ["0.1.14@" + release(99)])
        self.assertEqual(len(g.rotation_plan(versions + ["0.1.14@" + release(14)])), 2)
        self.assertEqual(self.removed, [])

    def test_inconsistent_backup_pointer_stops_cleanup(self):
        (g.active() / ".latest-backup").write_text("missing")
        with self.assertRaisesRegex(ValueError, "Uncertain"):
            g.rotate_images()
        self.assertEqual(self.removed, [])

    def test_rebuild_retired_release_keeps_it_ready(self):
        g.rotate_images()
        path = self.releases / release(10)

        def rebuild(target):
            self.assertEqual(target, path)
            self.add_pair(10)

        with patch.object(g, "receive", return_value=(None, path.name)), patch.object(
            g, "unpack"
        ), patch.object(g, "migration_list", return_value=b""), patch.object(
            g, "history", return_value=b""
        ), patch.object(
            g, "build_images", side_effect=rebuild
        ):
            g.build(io.BytesIO())
        self.assertTrue((path / ".image-ids").exists())
        self.assertFalse((path / ".retired-image-ids").exists())
        g.rotate_images()
        self.assertIn(g.tags(path.name)[0], self.images)

    def test_after_publication_keeps_two_predecessors(self):
        g.after_publication(g.active())
        self.assertEqual(self.removed, [])
        g.ROTATION.touch()
        self.publish(14, 13, 14)
        (self.root / "current").unlink()
        (self.root / "current").symlink_to(self.releases / release(14))
        g.after_publication(g.active())
        self.assertEqual(set(self.images), {t for n in [12, 13, 14] for t in g.tags(release(n))})

    def test_rollback_uses_distinct_versions(self):
        self.publish(12, 13, 15)
        self.assertEqual(g.release_chain(release(12))[:3], list(map(release, [12, 13, 11])))

    def test_protects_stopped_containers_and_rebuilt_ready(self):
        self.used.add(self.images[g.tags(release(9))[1]])
        (self.releases / release(10) / ".pending-deploy").touch()
        g.rotate_images()
        self.assertEqual(self.removed, [])

    def test_corrupt_manifest_or_missing_history_stops_before_removal(self):
        marker = self.releases / release(10) / ".image-ids"
        marker.write_text("invalid")
        with self.assertRaises(ValueError):
            g.rotate_images()
        self.assertEqual(self.removed, [])
        for path in (self.root / "backups").glob("*/previous-release"):
            path.unlink()
        with self.assertRaises(ValueError):
            g.rotate_images()
        self.assertEqual(self.removed, [])

    def test_changed_tag_stops_before_removal(self):
        self.images[g.tags(release(10))[0]] = "sha256:" + "f" * 64
        with self.assertRaises(ValueError):
            g.rotate_images()
        self.assertEqual(self.removed, [])

    def test_partial_removal_retries_only_remaining_tags(self):
        def interrupt(args, **kwargs):
            if args[1:3] == ["image", "rm"]:
                self.docker(args[:5])
                raise subprocess.CalledProcessError(1, args)
            return self.docker(args, **kwargs)

        g.ROTATION.touch()
        with patch.object(g, "run", interrupt):
            g.after_publication(g.active())
        self.assertIn("WARNING", self.output.getvalue())
        self.assertEqual(len(self.removed), 1)
        g.rotate_images()
        self.assertEqual(self.removed, g.tags(release(9)) + g.tags(release(10)))

    def test_maintenance_unavailable_over_stdin_or_without_root(self):
        with patch.object(sys, "argv", ["gateway"]), patch.object(
            sys, "stdin", buffer=io.BytesIO(b"--enable-rotation\n")
        ):
            with self.assertRaises(ValueError):
                g.main()
        with patch.object(g.os, "geteuid", return_value=1000), self.assertRaises(ValueError):
            g.manage_rotation("--enable-rotation")
        self.assertEqual(self.removed, [])
