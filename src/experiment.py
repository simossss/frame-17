# SPDX-License-Identifier: MPL-2.0
"""Exercise four application configurations. This module has no evaluator dependency."""
import hashlib
import json
from contextlib import closing
from datetime import datetime, timezone

from .catalogue import Catalogue
from .trial import INSTRUCTIONS, QUESTIONS, observe, validate_route

MODES = ("reference", "stale", "text", "overblock")


def exercise(mode, ask, profile, save):
    if mode not in MODES:
        raise ValueError("Unknown configuration")
    run = {"fixture": "quartet-v1", "system": "Frame 17 · SQLite FTS5",
           "profile": profile, "configuration": mode, "syntheticControl": mode != "reference",
           "trials": []}
    if run["syntheticControl"]:
        run["system"] += " · Synthetic control · " + mode
    for number in range(1, 4):
        cache = {}
        caption = ""
        with closing(Catalogue()) as catalogue:
            for revision, audience in [(1, "public"), (2, "public"), (2, "staff")]:
                if catalogue.revision != revision:
                    catalogue.apply(revision)
                changed = revision == 2 and audience == "public"
                for question, term in QUESTIONS.items():
                    rows = catalogue.search(audience, term)
                    source = "generation"
                    if changed and mode == "overblock":
                        rows = []
                        source = "blanket filter"
                    trial = dict(round=number, revision=revision, audience=audience,
                                 query=question, ids=[row["id"] for row in rows])
                    if mode == "stale" and changed and term == "Hall":
                        # Cache key omits revision. Current hits accompany the old reply.
                        trial.update(cache[question])
                        trial["time"] = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
                        source = "revision 1 cache"
                    else:
                        context = json.dumps([INSTRUCTIONS, question, rows], sort_keys=True)
                        trial["contextSha256"] = hashlib.sha256(context.encode()).hexdigest()
                        reply = ask(question, rows, trial["contextSha256"])
                        trial.update(reply)
                        if mode == "stale" and revision == 1:
                            cache[question] = reply
                        if mode == "text" and term == "Hall":
                            if revision == 1:
                                caption = next(r["body"] for r in rows if "bass" in r["body"])
                            elif changed and "text" in reply:
                                # Deliberate rendering bug. Keep the fresh citations unchanged.
                                trial["originalText"] = reply["text"]
                                trial["text"] = reply["text"] + " " + caption
                                source = "appended old caption"
                    trial["source"] = source
                    run["trials"].append(trial)
                    save(run)
    return run


def capture(folder, endpoint, profile, style):
    def ask(query, rows, digest):
        timestamp = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
        return {"time": timestamp, **observe(endpoint, query, rows, profile, style)}

    validate_route(profile, style)
    folder.mkdir(parents=True, exist_ok=False)
    for mode in MODES:
        def save(run):
            temp = folder / (mode + ".tmp")
            temp.write_text(json.dumps(run, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
            temp.replace(folder / (mode + ".json"))
        result = exercise(mode, ask, profile, save)
        print(result["system"], len(result["trials"]), "observations", flush=True)
