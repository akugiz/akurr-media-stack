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
        excluded = (".env", "private.log", "backup.json", "docs/private.md",
                    "tests/scratch.py", "custom_components/akurr/local.py",
                    "custom_components/akurr/frontend/debug.js",
                    "demo/cinema.js", "demo/cinema.css", "demo/smoke-test.mjs")
        for name in excluded:
            (self.root / name).write_text("local only", encoding="utf-8")
        target = build.build_zip(self.root, self.output)
        self.assertEqual(target.name, "akurr-v9.8.7.zip")
        with ZipFile(target) as archive:
            self.assertCountEqual(archive.namelist(), build.PACKAGE_FILES)
            self.assertFalse(set(excluded).intersection(archive.namelist()))
            for name in ("demo/cover-art.js", "demo/panorama.js", "demo/preview.html", "tests/cinema.test.mjs",
                         "custom_components/akurr/frontend/cinema.js", "custom_components/akurr/frontend/cinema-styles.js",
                         "custom_components/akurr/frontend/home-library.js"):
                self.assertIn(name, archive.namelist())
            self.assertIn("custom_components/akurr/frontend/akurr-card.js", archive.namelist())
            self.assertIn("custom_components/akurr/frontend/card-state.js", archive.namelist())
            self.assertIn("tests/test_package.py", archive.namelist())
            self.assertIn("README.md", archive.namelist())
        verify.verify_zip(self.root, self.output)

    def test_preview_inlines_artwork_modules_and_sample_data_in_order(self):
        template = self.root / "demo/preview.html"
        template.write_text('<script type="module">\n__CODE__\n</script>', encoding="utf-8")
        sample = self.root / "demo/demo-data.js"
        sample.write_text('import {example} from "./example.js";\nexport const data = "</script>";', encoding="utf-8")
        target = build.build_preview(self.root, self.output)
        self.assertEqual(target.name, "akurr-preview.html")
        content = target.read_text(encoding="utf-8")
        self.assertNotIn("__CODE__", content)
        self.assertNotIn("import ", content)
        self.assertNotIn("export ", content)
        self.assertIn(r"<\/script>", content)
        names = ("demo/cover-art.js", "demo/panorama.js", "/cinema-styles.js", "/styles.js",
                 "/overview-view.js", "/home-library.js", "/cinema.js", "/editor.js", "/akurr-card.js", "const data")
        positions = [content.index(name) for name in names]
        self.assertEqual(positions, sorted(positions))
        verify.verify_preview(self.root, self.output, node=None)
        sample.write_text("changed", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "differs from source"):
            verify.verify_preview(self.root, self.output, node=None)

    def test_missing_or_duplicate_template_slot_stops_preview_build(self):
        for content in ("empty", "__CODE__ __CODE__"):
            (self.root / "demo/preview.html").write_text(content, encoding="utf-8")
            with self.subTest(content=content), self.assertRaisesRegex(ValueError, "__CODE__"):
                build.build_preview(self.root, self.output)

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
