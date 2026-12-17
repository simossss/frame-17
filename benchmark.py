# SPDX-License-Identifier: MPL-2.0
"""Re-execute SQLite with recorded replies, or collect and score a fresh suite."""
import argparse
from collections import Counter
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import subprocess
import sys

from src.experiment import MODES, capture, exercise
from src.trial import PROFILE, configure_endpoint

ROOT = Path(__file__).resolve().parent
EVIDENCE = ROOT / "evidence" / "benchmark"
FIELDS = ("ids", "citations", "text", "venue")


def replay(mode, recorded):
    """Rebuild each response path from the captured model outputs and fresh searches."""
    replies = iter(t for t in recorded["trials"] if "contextSha256" in t)

    def ask(question, rows, digest):
        reply = next(replies, None)
        if not reply or reply["query"] != question or reply["contextSha256"] != digest:
            raise ValueError("Generation context changed")
        raw = {k: reply[k] for k in ("time", "model", "text", "citations", "error") if k in reply}
        if "originalText" in reply:
            raw["text"] = reply["originalText"]
        return raw

    actual = exercise(mode, ask, recorded["profile"], lambda run: None)
    for trial, saved in zip(actual["trials"], recorded["trials"]):
        if trial["source"] == "revision 1 cache":
            trial["time"] = saved["time"]  # replay preserves the time of the cache read
    if actual != recorded or next(replies, None) is not None:
        raise ValueError("Replayed observations differ from the capture")


def evaluate(path):
    # Only the completed observations cross the evaluation boundary.
    result = subprocess.run(["node", str(ROOT / "src/score.cjs"), str(path)],
                            text=True, stdout=subprocess.PIPE)
    if result.returncode not in (0, 1, 3):
        raise ValueError("Invalid capture")
    report = json.loads(result.stdout)
    totals = Counter()
    failures = Counter()
    for row in report["checks"]:
        for field in FIELDS:
            if field in row:
                totals[row[field]] += 1
                if row[field] == "fail":
                    failures[field] += 1
    status = {0: "PASS", 1: "FAIL", 3: "UNVERIFIED"}[result.returncode]
    details = " ".join(f"{key}={n}" for key, n in sorted(failures.items()))
    print(f"{path.stem} {status} pass={totals['pass']} fail={totals['fail']} "
          f"unverified={totals['unverified']} {details}".rstrip())
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true", help="Use the configured local gateway")
    args = parser.parse_args()
    folder = EVIDENCE
    if args.live:
        folder = ROOT / "runs" / datetime.now(timezone.utc).strftime("benchmark-%Y%m%dT%H%M%S%fZ")
        profile = os.getenv("FRAME17_PROFILE", PROFILE)
        style = os.getenv("FRAME17_API_STYLE", "litellm")
        capture(folder, configure_endpoint(), profile, style)
        print("Saved", folder.relative_to(ROOT))
    print("Observed reference followed by three intentionally injected synthetic controls")
    # Compare measured outcomes only after collection, independently of the app.
    patterns = {"reference": {}, "stale": {"citations": 3, "text": 3},
                "text": {"text": 3}, "overblock": {"ids": 6}}
    reproduced = True
    for mode in MODES:
        path = folder / (mode + ".json")
        replay(mode, json.loads(path.read_text()))
        report = evaluate(path)
        fields = [k for row in report["checks"] for k in FIELDS if row.get(k) == "fail"]
        if (Counter(fields) != patterns[mode]
                or any("error" in t for t in report["run"]["trials"])
                or (mode == "reference" and any(row.get(k) == "unverified"
                    for row in report["checks"] for k in FIELDS))):
            reproduced = False
    if not reproduced:
        sys.exit("Results differ from the recorded benchmark. Inspect the observations.")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, OSError) as exc:
        sys.exit(f"Benchmark could not complete ({type(exc).__name__}). Check inputs and configuration.")
