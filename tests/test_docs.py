import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"

REQUIRED = [
    "README.md",
    "products/README.md",
    "design/README.md",
    "architecture/README.md",
    "engineering/README.md",
    "planning/README.md",
    "decisions/README.md",
]
WIREFRAMES = [
    "01-home.html",
    "02-analyst-queue.html",
    "03-borrower-memo.html",
    "04-evidence-trail.html",
    "05-record-decision.html",
    "06-audit-log.html",
]
LINK = re.compile(r"\]\(([^)#\s]+)(?:#[^)]*)?\)")


class DocsStructureTests(unittest.TestCase):
    def test_every_required_section_exists(self):
        missing = [p for p in REQUIRED if not (DOCS / p).is_file()]
        self.assertEqual(missing, [])

    def test_every_relative_link_in_docs_resolves(self):
        broken = []
        for md in DOCS.rglob("*.md"):
            for target in LINK.findall(md.read_text()):
                if target.startswith(("http://", "https://", "mailto:")):
                    continue
                if not (md.parent / target).resolve().exists():
                    broken.append(f"{md.relative_to(ROOT)} -> {target}")
        self.assertEqual(broken, [])


if __name__ == "__main__":
    unittest.main()
