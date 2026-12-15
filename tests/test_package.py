"""Regression tests for the source ZIP. Never write into the real release folder."""

import json
from pathlib import Path
import shutil
import tempfile
import unittest
import warnings
from zipfile import ZipFile

from tools import build, verify


class PackageTests(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.root = Path(scratch.name) / "project"
        self.output = Path(scratch.name) / "outputs"
        for name in build.PACKAGE_FILES:
            target = self.root / name
            target.parent.mkdir(parents=True, exist_ok=True)
            if name.endswith(".png"):
                shutil.copyfile(build.ROOT / name, target)
            else:
                target.write_text(name, encoding="utf-8")
        self.manifest = self.root / build.COMPONENT / "manifest.json"
        self.manifest.write_text(json.dumps({"version": "9.8.7"}), encoding="utf-8")

    def test_only_named_sources_are_packaged(self):
        for name in (".env", "private.log", "backup.json", "docs/private.md",
                     "tests/scratch.py", "custom_components/akurr/local.py",
                     "custom_components/akurr/frontend/debug.js"):
            (self.root / name).write_text("local only", encoding="utf-8")
        target = build.build_zip(self.root, self.output)
        self.assertEqual(target.name, "akurr-v9.8.7.zip")
        with ZipFile(target) as archive:
            self.assertCountEqual(archive.namelist(), build.PACKAGE_FILES)
            self.assertIn("custom_components/akurr/frontend/akurr-card.js", archive.namelist())
            self.assertIn("custom_components/akurr/frontend/card-state.js", archive.namelist())
            self.assertIn("tests/test_package.py", archive.namelist())
            self.assertIn("README.md", archive.namelist())
        verify.verify_zip(self.root, self.output)

    def test_missing_source_stops_build(self):
        (self.root / build.COMPONENT / "api.py").unlink()
        with self.assertRaisesRegex(ValueError, "api.py"):
            build.build_zip(self.root, self.output)

    def test_linked_source_stops_build(self):
        readme = self.root / "README.md"
        readme.unlink()
        try:
            readme.symlink_to(self.manifest)
        except (OSError, NotImplementedError):
            self.skipTest("Creating symbolic links is unavailable")
        with self.assertRaisesRegex(ValueError, "README.md"):
            build.build_zip(self.root, self.output)

    def test_verifier_rejects_unexpected_and_duplicate_members(self):
        for name in (".env", "README.md"):
            with self.subTest(name=name):
                target = build.build_zip(self.root, self.output)
                with warnings.catch_warnings(), ZipFile(target, "a") as archive:
                    warnings.filterwarnings("ignore", message="Duplicate name")
                    archive.writestr(name, "unexpected")
                with self.assertRaises(ValueError):
                    verify.verify_zip(self.root, self.output)

    def test_verifier_rejects_stale_contents(self):
        build.build_zip(self.root, self.output)
        (self.root / "README.md").write_text("changed", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "README.md"):
            verify.verify_zip(self.root, self.output)
