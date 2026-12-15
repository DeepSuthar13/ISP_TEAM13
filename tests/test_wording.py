import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from loanguard import analysis  # noqa: E402

AVOIDED_FLAG = re.compile(r"(?<![a-z])flags?(?![a-z])")


class GlossaryWordingTests(unittest.TestCase):
    def test_no_test_file_fixture_or_code_docstring_uses_the_word_flag_for_signals(self):
        names = [p.name for p in (ROOT / "tests" / "fixtures").glob("*.json")]
        names += [p.name for p in (ROOT / "tests").glob("*.py")]
        offenders = [n for n in names if AVOIDED_FLAG.search(n)]
        for path in (ROOT / "loanguard").glob("*.py"):
            offenders += [f"{path.name}: {line.strip()}" for line in path.read_text().splitlines()
                          if '"""' in line or line.lstrip().startswith("#")
                          if AVOIDED_FLAG.search(line.lower())]
        self.assertEqual(offenders, [])

    def test_analysis_docstring_does_not_call_the_agent_a_model(self):
        doc = analysis.__doc__.lower()
        self.assertNotIn("model explains", doc)


if __name__ == "__main__":
    unittest.main()
