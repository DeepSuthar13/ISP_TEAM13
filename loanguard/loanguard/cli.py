import argparse
import json
import os
import sys

from . import decisions, mock_api
from .datasource import ApiDataSource
from .pipeline import run_all, run_borrower

ICON = {"concern": "[CONCERN]", "watch": "[watch]", "no concern": "[ok]", "insufficient evidence": "[no data]"}


def _llm(offline):
    if offline:
        from .offline_llm import OfflineLLM
        return OfflineLLM()
    from .llm import AnthropicLLM
    return AnthropicLLM()


def _source(a):
    if a.api_url:
        return ApiDataSource(a.api_url, os.environ.get("LOANGUARD_API_TOKEN")), None
    srv, url = mock_api.serve(0, background=True)
    return ApiDataSource(url), srv


def _show(r, full):
    p = r["borrower"]
    print(f"{ICON[r['verdict']]:10} {p['name']} ({p['id']}, {p['city']}, Rs {p['loan_lakh']} lakh)")
    for w in r["warnings"]:
        print(f"           - {w['text']}")
    if r["verdict"] == "insufficient evidence":
        print(f"           - months missing: {r['completeness']}; no AI agent run")
    a = r["analysis"]
    if a["status"] == "failed":
        print("           ! AI explanation failed twice and was discarded. Verdict stands; check the evidence.")
        print(f"           last error: {a['attempts'][-1]['errors'][0][:160]}")
    elif a["output"]:
        print(f"           AI: {a['output']['explanation']}")
        if full:
            for q in a["output"]["report"]["questions"]:
                print(f"           ? {q}")
            for e in r.get("evidence", []):
                print(f"           [{e['id']}] {e['source']} {e['month']}: {e['says']}")


def main(argv=None):
    ap = argparse.ArgumentParser(prog="loanguard")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("serve-mock", help="run the mock data API on :8765")
    r = sub.add_parser("run", help="run the monthly check")
    r.add_argument("--api-url", help="data API base URL (default: embedded mock API)")
    r.add_argument("--offline", action="store_true", help="use the rule-based stand-in instead of Claude (dev only)")
    r.add_argument("--borrower")
    r.add_argument("--json", action="store_true")
    w = sub.add_parser("web", help="run the LoanGuard website on http://127.0.0.1:8000")
    w.add_argument("--port", type=int, default=int(os.environ.get("PORT", 8000)))
    w.add_argument("--host", default=os.environ.get("HOST", "127.0.0.1"), help="0.0.0.0 to accept outside connections")
    w.add_argument("--offline", action="store_true", help="rule-based stand-in instead of Claude (dev only)")
    w.add_argument("--no-demo-failure", action="store_true", help="offline only: don't simulate the Kiran AI failure")
    d = sub.add_parser("decide", help="record an analyst decision")
    d.add_argument("borrower"); d.add_argument("decision", choices=decisions.DECISIONS)
    d.add_argument("--note", required=True); d.add_argument("--user", required=True)
    d.add_argument("--month", default=mock_api.CHECK_MONTH); d.add_argument("--log", default="decisions.jsonl")
    a = ap.parse_args(argv)

    if a.cmd == "serve-mock":
        print("mock API on http://127.0.0.1:8765"); mock_api.serve(8765); return 0
    if a.cmd == "web":
        from . import web
        offline = a.offline or not os.environ.get("ANTHROPIC_API_KEY")
        if offline and not a.offline:
            print("No ANTHROPIC_API_KEY set: using the offline stand-in (not AI).")
        web.serve(a.port, offline, not a.no_demo_failure, "decisions.jsonl", a.host); return 0
    if a.cmd == "decide":
        print(json.dumps(decisions.record(a.log, borrower_id=a.borrower, month=a.month, decision=a.decision,
                                          note=a.note, user=a.user), indent=2)); return 0
    src, srv = _source(a)
    llm = _llm(a.offline)
    res = [run_borrower(a.borrower, src, llm)] if a.borrower else run_all(src, llm)
    if a.json:
        print(json.dumps(res, indent=2))
    else:
        for x in res:
            _show(x, full=bool(a.borrower)); print()
    if srv:
        srv.shutdown()
    return 0


if __name__ == "__main__":
    sys.exit(main())
