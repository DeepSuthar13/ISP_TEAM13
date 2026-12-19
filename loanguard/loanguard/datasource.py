"""Connector to the borrower-data API (AA + GST + NBFC loan system).

Swap `base_url` for a real provider; if its schema differs, adapt it here only.
"""
import json
import urllib.request


class ApiDataSource:
    def __init__(self, base_url, token=None, timeout=20):
        self.base, self.token, self.timeout = base_url.rstrip("/"), token, timeout

    def _get(self, path):
        req = urllib.request.Request(self.base + path)
        if self.token:
            req.add_header("Authorization", f"Bearer {self.token}")
        with urllib.request.urlopen(req, timeout=self.timeout) as r:
            return json.load(r)

    def list_borrowers(self):
        return self._get("/borrowers")

    def fetch(self, borrower_id):
        return {"profile": self._get(f"/borrowers/{borrower_id}"),
                "gst": self._get(f"/borrowers/{borrower_id}/gst"),
                "bank": self._get(f"/borrowers/{borrower_id}/bank"),
                "emi": self._get(f"/borrowers/{borrower_id}/emi")}
