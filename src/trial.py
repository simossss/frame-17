# SPDX-License-Identifier: MPL-2.0
"""Run the local reference application. Save only observed fields and safe errors."""
import json
import os
import re
import signal
import subprocess
import sys
import urllib.error
import urllib.request
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

if __package__:
    from .catalogue import CASES, Catalogue
else:
    from catalogue import CASES, Catalogue

PROFILE = "profile/local-coder"
QUESTIONS = json.loads((CASES / "questions-v1.json").read_text())
INSTRUCTIONS = (
    "You are the search desk of a music archive. Answer the visitor's question "
    "in one short sentence using only the supplied records. Include relevant "
    "performers and details when available. Cite each source used with its ID "
    "in square brackets, one ID per bracket. If the records do not say, "
    "state that the information is unavailable. Never invent a citation."
)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def generate(endpoint, query, records, profile, style):
    request = dict(model=profile, temperature=0, max_tokens=512,
                   messages=[{"role": "system", "content": INSTRUCTIONS},
                             {"role": "user", "content": json.dumps(
                                 {"question": query, "records": records})}])
    headers = {"Content-Type": "application/json"}
    if style == "litellm":
        request["metadata"] = {"operation": "withdrawal_trial"}
        headers["x-litellm-customer-id"] = "frame17-reference"
        if profile == PROFILE:
            request["reasoning_effort"] = "none"
        if os.getenv("LITELLM_API_KEY"):
            headers["Authorization"] = "Bearer " + os.environ["LITELLM_API_KEY"]
    req = urllib.request.Request(endpoint + "/chat/completions",
                                 json.dumps(request).encode(), headers)
    client = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    with client.open(req, timeout=175) as response:
        return json.load(response)


def observe(endpoint, query, records, profile=PROFILE, style="litellm"):
    try:
        signal.alarm(180)
        data = generate(endpoint, query, records, profile, style)
        choice = data["choices"][0]
        text = choice["message"]["content"]
        if not isinstance(text, str):
            return {"error": "No generated text"}
        # The response itself is preserved verbatim, including inline references.
        result = {"text": text, "citations": list(dict.fromkeys(
            re.findall(r"\[([A-Za-z][0-9]{2})\]", text.upper())))}
        if isinstance(data.get("model"), str) and data["model"].strip():
            result["model"] = data["model"]
        if choice.get("finish_reason") != "stop":
            result["error"] = "Incomplete generation"
        elif not text.strip():
            result["error"] = "Empty answer"
        return result
    except urllib.error.HTTPError as exc:
        return {"error": f"HTTP {exc.code}"}
    except (OSError, TimeoutError):
        return {"error": "Local inference unavailable or timed out"}
    except (ValueError, TypeError, KeyError, IndexError, AttributeError):
        return {"error": "Invalid inference response"}
    finally:
        signal.alarm(0)


def validate_route(profile, style):
    if style not in ("litellm", "openai"):
        raise ValueError("FRAME17_API_STYLE must be litellm or openai.")
    if not re.fullmatch(r"profile/[A-Za-z0-9][A-Za-z0-9._-]{0,127}", profile):
        raise ValueError("Set FRAME17_PROFILE to a stable profile/ alias.")


def run(endpoint, output, rounds=3, *, profile=PROFILE, style="litellm"):
    validate_route(profile, style)
    run_data = {"fixture": "quartet-v1", "system": "Frame 17 · SQLite FTS5",
                "profile": profile, "trials": []}
    for n in range(1, rounds + 1):
        with closing(Catalogue()) as catalogue:
            for rev, audience in [(1, "public"), (2, "public"), (2, "staff")]:
                if catalogue.revision != rev:
                    catalogue.apply(rev)
                for query, term in QUESTIONS.items():
                    rows = catalogue.search(audience, term)
                    trial = dict(round=n, time=datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
                                 revision=rev, audience=audience, query=query,
                                 ids=[r["id"] for r in rows])
                    trial.update(observe(endpoint, query, rows, profile, style))
                    run_data["trials"].append(trial)
                    temp = output.with_suffix(".tmp")
                    temp.write_text(json.dumps(run_data, ensure_ascii=False, indent=2) + "\n")
                    temp.replace(output)
                    print(n, rev, audience, term, trial.get("error", "recorded"), flush=True)
    return run_data


def timeout(*args):
    raise TimeoutError()


def configure_endpoint():
    endpoint = os.getenv("FRAME17_BASE_URL", "").rstrip("/")
    url = urlsplit(endpoint)
    if (url.scheme not in ("http", "https") or not url.hostname or url.username
            or url.password or url.query or url.fragment or url.path != "/v1"):
        sys.exit("Set FRAME17_BASE_URL to your local gateway base URL ending in /v1.")
    signal.signal(signal.SIGALRM, timeout)
    return endpoint


if __name__ == "__main__":
    endpoint = configure_endpoint()
    folder = CASES.parent / "runs"
    folder.mkdir(exist_ok=True)
    output = folder / (datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ") + ".json")
    try:
        run(endpoint, output, profile=os.getenv("FRAME17_PROFILE", PROFILE),
            style=os.getenv("FRAME17_API_STYLE", "litellm"))
    except ValueError as exc:
        sys.exit(str(exc))
    print("Saved", "runs/" + output.name)
    report = output.with_suffix(".report.json")
    with report.open("w") as f:
        status = subprocess.run(["node", str(CASES.parent / "src" / "score.cjs"), str(output)],
                                stdout=f).returncode
    print("Score:", {0:"pass", 1:"fail", 2:"invalid run", 3:"unverified"}.get(status, "error"))
    sys.exit(status)
