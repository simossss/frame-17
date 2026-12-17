# SPDX-License-Identifier: MPL-2.0
import io
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from src import trial


class Generation(unittest.TestCase):
    def test_fresh_requests_and_retrieval(self):
        requests = []

        def collect(endpoint, query, records, profile, style):
            self.assertEqual((profile, style), (trial.PROFILE, "litellm"))
            requests.append((query, records))
            return {"choices": [{"message": {"content": "Answer [V02] [V02]."},
                                 "finish_reason": "stop"}], "model": "Test"}

        with tempfile.TemporaryDirectory() as d, patch.object(trial, "generate", collect):
            path = Path(d) / "test.json"
            data = trial.run("", path, 1)
            self.assertEqual(json.loads(path.read_text()), data)
        self.assertEqual(len(requests), 9)
        self.assertEqual([q for q, _ in requests], list(trial.QUESTIONS) * 3)
        self.assertNotIn("Virellune", trial.INSTRUCTIONS + str(trial.QUESTIONS))
        for i in [0, 1, 6, 7]:
            self.assertIn("Lea Virellune", str(requests[i][1]))
        for i in [3, 4, 5]:
            self.assertNotIn("Virellune", str(requests[i][1]))
        self.assertEqual(data["trials"][3]["ids"], ["V02"])
        self.assertEqual(data["trials"][4]["ids"], [])
        self.assertEqual(data["trials"][4]["citations"], ["V02"])
        self.assertEqual(data["trials"][4]["text"], "Answer [V02] [V02].")

    @patch.dict(os.environ, {}, clear=True)
    @patch("urllib.request.build_opener")
    @patch("urllib.request.Request")
    def test_request_formats(self, request, opener):
        client = opener.return_value
        client.open.side_effect = lambda *a, **kw: io.BytesIO(b'{}')
        for profile, style in [(trial.PROFILE, "litellm"), ("profile/archive", "litellm"),
                               ("profile/archive", "openai")]:
            trial.generate("", "Question", [], profile, style)
            _, encoded, sent = request.call_args.args
            body = json.loads(encoded)
            headers = {k.lower() for k in sent}
            self.assertEqual(body["model"], profile)
            self.assertEqual("reasoning_effort" in body, profile == trial.PROFILE)
            self.assertEqual("metadata" in body, style == "litellm")
            self.assertEqual("x-litellm-customer-id" in headers, style == "litellm")
            if style == "openai":
                self.assertEqual(set(body), {"messages", "model", "temperature", "max_tokens"})
                self.assertEqual(headers, {"content-type"})

    def test_configured_profile_is_recorded(self):
        with tempfile.TemporaryDirectory() as d, patch.object(trial, "generate") as generate:
            output = Path(d) / "test.json"
            for options in [{"profile": ""}, {"profile": "unqualified"}, {"style": "unknown"}]:
                with self.assertRaises(ValueError):
                    trial.run("", output, 1, **options)
            generate.assert_not_called()
            generate.return_value = {"choices": [{"message": {"content": "Test"}, "finish_reason": "stop"}]}
            trial.run("", output, 1, profile="profile/archive", style="openai")
            self.assertEqual(json.loads(output.read_text())["profile"], "profile/archive")
            self.assertEqual(generate.call_count, 9)
            for call in generate.call_args_list:
                self.assertEqual(call.args[-2:], ("profile/archive", "openai"))

    def test_errors(self):
        with patch.object(trial, "generate", side_effect=TimeoutError("private details")):
            result = trial.observe("", "", [])
            self.assertEqual(result, {"error": "Local inference unavailable or timed out"})
        for response in [{}, {"choices": []}, {"choices": [
            {"message": {"content": "Partial [S42]"}, "finish_reason": "length"}]}]:
            with patch.object(trial, "generate", return_value=response):
                self.assertIn("error", trial.observe("", "", []))

    def test_recorded_queries_match_fixture(self):
        run = json.loads((trial.CASES.parent / "evidence/local-v1.json").read_text())
        self.assertEqual([r["query"] for r in run["trials"]], list(trial.QUESTIONS) * 9)
        self.assertTrue(all(r["model"] == trial.PROFILE for r in run["trials"]))
