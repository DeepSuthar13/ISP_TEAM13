"""Build a single-file demo page (no server needed): python -m loanguard.snapshot out.html

Runs the pipeline once (offline stand-in) and embeds the results in the website page.
"""
import json
import sys

from . import mock_api, web
from .datasource import ApiDataSource
from .offline_llm import OfflineLLM

META = ('<meta name="claude:search" content="LoanGuard is a mock lender dashboard that flags small-business loans '
        'at risk before a payment is missed. You sign in as an analyst, open a borrower, step through data, '
        'transactions, analysis, report, evidence and record a decision. Looks like a clean banking admin tool '
        'with indigo accents. Also known as a loan early-warning system demo.">')


def build(out):
    _, url = mock_api.serve(0, background=True)
    web.State.source, web.State.log = ApiDataSource(url), "/dev/null"
    web.State.llm = web.FailingAnalyst(OfflineLLM(), ["B-005"])  # demo of the AI-failure screen
    lst = web.listing()
    snap = {"list": lst, "detail": {r["borrower"]["id"]: web.detail(r["borrower"]["id"]) for r in lst}}
    html = open(web.STATIC, encoding="utf-8").read()
    html = html.replace("<title>LoanGuard</title>", "<title>LoanGuard</title>" + META, 1)
    inject = "<script>window.LG_SNAPSHOT=" + json.dumps(snap).replace("</", "<\\/") + ";</script>\n<script>"
    html = html.replace("<script>\nconst $=", inject + "\nconst $=", 1)
    open(out, "w", encoding="utf-8").write(html)


if __name__ == "__main__":
    build(sys.argv[1] if len(sys.argv) > 1 else "loanguard_demo.html")
