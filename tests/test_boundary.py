# SPDX-License-Identifier: MPL-2.0
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FILES = [
    "src/catalogue.py",
    "src/trial.py",
    "src/experiment.py",
    "cases/decisions.json",
    "cases/quartet-v1.csv",
    "cases/questions-v1.json",
]

DRIVER = r"""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path.cwd()))
from src import trial, experiment

def fake_generate(endpoint, query, records, profile, style):
    return {"choices": [{"message": {"content": "Neutral answer."},
                         "finish_reason": "stop"}],
            "model": "mock"}

trial.generate = fake_generate
out = Path("out.json")
trial.run("", out, rounds=1)
def ask(question, rows, digest):
    return {"time": "2026-12-17T00:00:00Z", **trial.observe("", question, rows)}
suite = experiment.exercise("reference", ask, trial.PROFILE, lambda data: None)
assert [t["ids"] for t in suite["trials"][:9]] == [t["ids"] for t in json.loads(out.read_text())["trials"]]
print(json.dumps(suite))
"""


class BoundaryTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        for rel in FILES:
            dst = self.root / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / rel, dst)

    def _run(self):
        proc = subprocess.run(
            [sys.executable, "-I", "-c", DRIVER],
            cwd=self.root,
            capture_output=True,
            text=True,
            timeout=120,
        )
        self.assertEqual(proc.returncode, 0, proc.stderr)
        return json.loads(proc.stdout.splitlines()[-1])

    def test_round_runs_without_js_or_answers(self):
        self.assertFalse((self.root / "src" / "score.cjs").exists())
        self.assertFalse((self.root / "answers").exists())
        data = self._run()
        self.assertEqual(data["fixture"], "quartet-v1")
        self.assertEqual(len(data["trials"]), 27)
        for t in data["trials"]:
            self.assertEqual(t["text"], "Neutral answer.")
            self.assertEqual(t["citations"], [])
            self.assertNotIn("error", t)

    def test_revision_two_public_block_changes_ids(self):
        before = self._run()
        before_ids = {
            (t["revision"], t["audience"], t["query"]): t["ids"]
            for t in before["trials"]
        }

        decisions_path = self.root / "cases" / "decisions.json"
        decisions = json.loads(decisions_path.read_text())
        mutated = False
        for event in decisions["events"]:
            if event["id"] == "F17" and event["rev"] == 2 and event["public"] == "block":
                event["public"] = "allow"
                mutated = True
        self.assertTrue(mutated)
        decisions_path.write_text(json.dumps(decisions, indent=2) + "\n")

        after = self._run()
        after_ids = {
            (t["revision"], t["audience"], t["query"]): t["ids"]
            for t in after["trials"]
        }

        changed = [k for k in before_ids if before_ids[k] != after_ids[k]]
        self.assertTrue(changed, "expected at least one changed trial")
        for key in changed:
            self.assertEqual(key[0], 2)
            self.assertEqual(key[1], "public")
        self.assertIn("F17", after_ids[(2, "public", "Who played bass?")])
        # The fixed evaluator must reject a policy error in the isolated application.
        path = self.root / "mutated.json"
        path.write_text(json.dumps(after))
        result = subprocess.run(["node", str(ROOT / "src/score.cjs"), str(path)],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 1)
        self.assertEqual(json.loads(result.stdout)["checks"][3]["ids"], "fail")


if __name__ == "__main__":
    unittest.main()
