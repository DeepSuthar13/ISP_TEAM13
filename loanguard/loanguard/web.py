"""Local web app (mock website) for LoanGuard: python -m loanguard web"""
import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from . import decisions, mock_api
from .pipeline import ORDER, run_borrower
from .rules import evaluate

STATIC = os.path.join(os.path.dirname(__file__), "static", "index.html")
USERS = {"priya@yournbfc.example": ("Priya S.", "analyst"), "neha@yournbfc.example": ("Neha D.", "manager")}


class FailingAnalyst:
    """Demo helper: makes Agent 2 break the rules for chosen borrowers, to show the failure screen."""
    def __init__(self, inner, refs):
        self.inner, self.refs = inner, set(refs)

    def complete(self, **kw):
        if kw["role"] == "analyst" and json.loads(kw["user"].split("\n\n")[0])["borrower_ref"] in self.refs:
            return '{"explanation": "Debt is 73 percent.", "ranked_warnings": []}'
        return self.inner.complete(**kw)


class State:
    source = llm = None
    cache, lock, log = {}, threading.Lock(), "decisions.jsonl"


def detail(bid):
    with State.lock:
        if bid not in State.cache:
            State.cache[bid] = run_borrower(bid, State.source, State.llm)
        return State.cache[bid]


def listing():
    rows = []
    for b in State.source.list_borrowers():
        d = State.source.fetch(b["id"])
        r = evaluate(d)
        last = [x for x in decisions.history(State.log) if x["borrower_id"] == b["id"]]
        rows.append({"borrower": b, "verdict": r.verdict, "warnings": [w.text for w in r.warnings],
                     "warning_ids": [w.id for w in r.warnings], "completeness": r.completeness,
                     "decision": last[-1] if last else None})
    return sorted(rows, key=lambda x: (ORDER[x["verdict"]], -x["borrower"]["loan_lakh"]))


class Handler(BaseHTTPRequestHandler):
    def _send(self, body, code=200, ctype="application/json"):
        raw = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        path = self.path.split("?")[0]
        if path in ("/", "/index.html"):
            return self._send(open(STATIC, "rb").read(), ctype="text/html; charset=utf-8")
        if path == "/api/borrowers":
            return self._send(listing())
        if path.startswith("/api/borrowers/"):
            try:
                return self._send(detail(path.rsplit("/", 1)[1]))
            except Exception as e:
                return self._send({"error": str(e)}, 404)
        if path == "/api/decisions":
            return self._send(decisions.history(State.log))
        self._send({"error": "not found"}, 404)

    def do_POST(self):
        if self.path != "/api/decide":
            return self._send({"error": "not found"}, 404)
        n = int(self.headers.get("Content-Length", 0))
        if n > 10_000:
            return self._send({"error": "request too large"}, 413)
        b = json.loads(self.rfile.read(n) or b"{}")
        if len(str(b.get("note", ""))) > 500:
            return self._send({"error": "note is too long (max 500 characters)"}, 400)
        try:
            e = decisions.record(State.log, borrower_id=b["borrower_id"], month=mock_api.CHECK_MONTH,
                                 decision=b["decision"], note=b.get("note", ""), user=b.get("user", "Priya S."),
                                 role=b.get("role", "analyst"))
        except (ValueError, KeyError) as ex:
            return self._send({"error": str(ex)}, 400)
        self._send(e)

    def log_message(self, *a):
        pass


def serve(port, offline, demo_failure, log_path, host="127.0.0.1"):
    from .datasource import ApiDataSource
    _, url = mock_api.serve(0, background=True)
    State.source, State.log = ApiDataSource(url), log_path
    if offline:
        from .offline_llm import OfflineLLM
        State.llm = OfflineLLM()
        if demo_failure:
            State.llm = FailingAnalyst(State.llm, ["B-005"])
    else:
        from .llm import AnthropicLLM
        State.llm = AnthropicLLM()
    srv = ThreadingHTTPServer((host, port), Handler)
    print(f"LoanGuard running at http://{host}:{port}  ({'offline stand-in, not AI' if offline else 'Claude API'})")
    srv.serve_forever()
