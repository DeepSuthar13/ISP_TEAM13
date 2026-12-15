"""Single entry point for model calls.

The live provider call is a separate ticket (model choice is open). Tests
replace `call_model` with a fake, so nothing here touches the network yet.
"""


def call_model(prompt: str) -> str:
    raise NotImplementedError(
        "Live model call is not built yet (separate ticket). "
        "Inject a fake model function in tests."
    )
