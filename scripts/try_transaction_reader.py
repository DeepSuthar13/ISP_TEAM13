"""Try the Transaction Reader on the made-up borrower.

    python3 scripts/try_transaction_reader.py            # AI off: rules only
    python3 scripts/try_transaction_reader.py --zero-shot  # rules + free Hugging Face model

The second form needs: pip install transformers torch   (first run downloads the model).
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from loanguard.transaction_reader import ZeroShotClassifier, read_transactions  # noqa: E402


def lakh(rupees: int) -> str:
    return f"Rs {rupees / 100000:.1f} lakh"


def main() -> None:
    borrower = json.loads((ROOT / "tests" / "fixtures" / "transactions_shree_textiles.json").read_text())
    classifier = ZeroShotClassifier() if "--zero-shot" in sys.argv else None
    result = read_transactions(borrower, classifier=classifier)

    print(f"Borrower {result['borrower_id']}  mode: {'rules + model' if classifier else 'rules only (AI off)'}")
    print(f"{'line id':17} {'bank line':32} {'amount':>9}  label")
    for item in result["lines"]:
        mark = "  <- review" if item["needs_review"] else ""
        print(f"{item['id']:17} {item['desc']:32} {item['amount']:>9}  {item['label']} ({item['source']}){mark}")
    print()
    print("Money in, by type:")
    for label, amount in result["credit_totals"].items():
        print(f"  {label:17} {lakh(amount)}")
    print(f"  {'total':17} {lakh(result['credit_total'])}")
    print(f"Safety checks: {result['checks']}")
    print(f"Status: {result['status']}   model attempts: {result['attempts']}")


if __name__ == "__main__":
    main()
