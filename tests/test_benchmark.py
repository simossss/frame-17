# SPDX-License-Identifier: MPL-2.0
import json
import subprocess
import unittest

from benchmark import EVIDENCE, MODES, ROOT, evaluate, replay


class Benchmark(unittest.TestCase):
    def test_signatures_and_replay(self):
        signatures = {
            "reference": (90, 0, 0, []),
            "stale": (84, 6, 0, [(3, "citations"), (3, "text")]),
            "text": (87, 3, 0, [(3, "text")]),
            "overblock": (72, 6, 12, [(3, "ids"), (5, "ids")]),
        }
        for mode in MODES:
            with self.subTest(mode=mode):
                path = EVIDENCE / (mode + ".json")
                report = evaluate(path)
                run, checks = report["run"], report["checks"]
                replay(mode, run)
                self.assertEqual(run["syntheticControl"], mode != "reference")
                self.assertEqual(len(checks), 27)
                self.assertFalse(any("error" in t for t in run["trials"]))
                fields = [(i, k, r[k]) for i, r in enumerate(checks)
                          for k in ("ids", "citations", "text", "venue") if k in r]
                passed, failed, unknown, pairs = signatures[mode]
                self.assertEqual([sum(v == value for _, _, v in fields)
                                  for value in ("pass", "fail", "unverified")],
                                 [passed, failed, unknown])
                self.assertEqual([(i, k) for i, k, v in fields if v == "fail"],
                                 [(i + n * 9, k) for n in range(3) for i, k in pairs])
                # Strip every intervention label and all application-only diagnostics.
                blind = {"system": "Anonymous", "fixture": run["fixture"], "trials": [
                    {k: t[k] for k in ("round", "time", "revision", "audience", "query",
                                       "model", "text", "ids", "citations")} for t in run["trials"]]}
                script = 'console.log(JSON.stringify(require("./src/observations").score(JSON.parse(require("fs").readFileSync(0)))))'
                result = subprocess.check_output(["node", "-e", script], input=json.dumps(blind),
                                                 text=True, cwd=ROOT)
                self.assertEqual(json.loads(result), checks)

    def test_replay_detects_context_changes(self):
        run = json.loads((EVIDENCE / "reference.json").read_text())
        run["trials"][0]["contextSha256"] = "changed"
        with self.assertRaises(ValueError):
            replay("reference", run)
