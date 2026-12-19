"""LLM access. `complete(role, system, user, model)` returns text.

AnthropicLLM calls the Claude API. OfflineLLM (offline_llm.py) is a rule-based
stand-in for development and tests only: it is NOT an AI.
"""
import json
import os
import re

READER_MODEL = os.environ.get("LOANGUARD_READER_MODEL", "claude-haiku-5-5")
ANALYST_MODEL = os.environ.get("LOANGUARD_ANALYST_MODEL", "claude-sonnet-5-5")


class AnthropicLLM:
    def __init__(self):
        import anthropic  # needs ANTHROPIC_API_KEY
        self.client = anthropic.Anthropic()

    def complete(self, *, role, system, user, model, max_tokens=8000):
        msg = self.client.messages.create(model=model, max_tokens=max_tokens, system=system,
                                          messages=[{"role": "user", "content": user}])
        return "".join(b.text for b in msg.content if b.type == "text")


def parse_json(text):
    """Pull one JSON object out of a model reply (tolerates ``` fences / chatter)."""
    text = text.strip()
    text = re.sub(r"^```(?:json)?|```$", "", text, flags=re.M).strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        a, b = text.find("{"), text.rfind("}")
        if a == -1 or b <= a:
            raise ValueError("reply is not valid JSON")
        try:
            return json.loads(text[a:b + 1])
        except json.JSONDecodeError as e:
            raise ValueError(f"reply is not valid JSON: {e}")
