# SPDX-License-Identifier: MPL-2.0
"""Rebuild, replay and test locally. Add --live for a fresh reference run."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
os.chdir(ROOT)


def command(*args, expected=0):
    result = subprocess.run(args, text=True, stdout=subprocess.PIPE)
    if result.returncode != expected:
        sys.exit(f"Unexpected exit {result.returncode} from {args[1]}")
    return result.stdout


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true")
    args = parser.parse_args()
    python = sys.executable
    command(python, "src/build.py")
    for script in ["src/test.js", "test-interface.cjs", "tests/observations.cjs"]:
        print(command("node", script).strip())
    command(python, "-m", "unittest", "discover", "-s", "tests")
    if json.loads(command(python, "src/search_drill.py")) != json.loads(Path("search-results.json").read_text()):
        sys.exit("SQLite keyword results changed")
    for audience, case in [("public", "after"), ("staff", "staff"), ("public", "original-only")]:
        negative = case == "original-only"
        checks = json.loads(command("node", "src/compare.js", "2", audience, f"cases/{case}.json",
                                    expected=int(negative)))["checks"]
        if negative and len(checks[0]["unexpected"]) != 4:
            sys.exit("Synthetic control should expose four name results")
    print("SQLite keyword drill and three legacy comparisons passed.")
    print(command(python, "benchmark.py").strip())
    if args.live:
        sys.exit(subprocess.call([python, "src/trial.py"]))


if __name__ == "__main__":
    main()
