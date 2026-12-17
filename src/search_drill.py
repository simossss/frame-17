# SPDX-License-Identifier: MPL-2.0
"""Replay a migration against an actual in-memory SQLite search index. Synthetic data only."""
import csv
import json
import sqlite3
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent

def run_node(*args, payload=None):
    return json.loads(subprocess.run(
        ["node", "drill.js", *args], input=payload, text=True, capture_output=True,
        check=True, cwd=ROOT).stdout)

def run():
    db = sqlite3.connect(":memory:")
    db.execute("CREATE VIRTUAL TABLE catalogue USING fts5(id UNINDEXED, body)")
    db.execute("CREATE TABLE link(child TEXT, source TEXT)")
    db.execute("CREATE TABLE decision(id TEXT, rev INTEGER, public TEXT, staff TEXT)")
    case = json.loads((ROOT.parent/"cases"/"decisions.json").read_text())
    for row in case["records"]:
        db.executemany("INSERT INTO link VALUES (?,?)", [(row["id"], parent) for parent in row.get("from",[])])
    # These are test strings. The search preview stands in for cached generated text.
    with (ROOT.parent/"cases"/"catalogue.csv").open(encoding="utf8") as f:
        db.executemany("INSERT INTO catalogue VALUES (:id,:body)",csv.DictReader(f))
    def apply(event):
        db.execute("INSERT INTO decision VALUES (:id,:rev,:public,:staff)",event)
    for event in case["events"]:
        if event["rev"]==1:
            apply(event)
    # Compute visibility independently of the JavaScript engine for this acyclic fixture.
    # Trace every candidate to its leaves. Every leaf must have an affirmative decision.
    def lookup(scope, query):
        if scope not in ("public","staff"):
            raise ValueError(scope)
        return [row[0] for row in db.execute(f"""
        WITH RECURSIVE chain(item, ancestor) AS (
            SELECT id,id FROM catalogue WHERE catalogue MATCH ?
            UNION SELECT item,source FROM chain JOIN link ON ancestor=child
        ), leaves AS (
            SELECT item,ancestor FROM chain WHERE NOT EXISTS
            (SELECT 1 FROM link WHERE child=ancestor)
        )
        SELECT item FROM leaves LEFT JOIN decision d ON ancestor=d.id
          AND rev=(SELECT max(rev) FROM decision WHERE id=ancestor)
        GROUP BY item HAVING min(CASE WHEN d.{scope}='allow' THEN 1 ELSE 0 END)=1
        ORDER BY item
        """,(query,))]
    # Export the original flat list of visibility flags into a second, independent
    # search database. Replay the change on F17 only, as a negative control.
    target=sqlite3.connect(":memory:")
    target.execute("CREATE VIRTUAL TABLE catalogue USING fts5(id UNINDEXED, body)")
    target.execute("CREATE TABLE flat(id TEXT PRIMARY KEY, visible INTEGER)")
    target.executemany("INSERT INTO catalogue VALUES (?,?)",db.execute("SELECT id,body FROM catalogue"))
    baseline=[r[0] for r in db.execute("SELECT id FROM catalogue")]
    visible=set(lookup("public","quartet"))
    target.executemany("INSERT INTO flat VALUES (?,?)",[(i,i in visible) for i in baseline])
    def query_target(q):
        return [r[0] for r in target.execute("""
          SELECT id FROM catalogue JOIN flat USING (id)
          WHERE catalogue MATCH ? AND visible=1 ORDER BY id""",(q,))]
    before_migration=query_target("Lea")
    target.execute("UPDATE flat SET visible=0 WHERE id='F17'")
    original_only=query_target("Lea")
    assert original_only==["C04","E09","S42","T08"]
    assert query_target("Hall")==["S42","V02"]
    def verify(rev,scope):
        expected=run_node("reference",str(rev),scope)
        visible=lookup(scope,"quartet")
        assert visible==sorted(i for i,v in expected.items() if v=="allow")
        return visible
    initial=verify(1,"public")
    cached=lookup("public","Lea")
    for event in case["events"]:
        if event["rev"]==2:
            apply(event)
    public=verify(2,"public")
    staff=verify(2,"staff")
    assert public==["P21","V02"] and initial==staff and len(staff)==7
    assert len(cached)==5 and lookup("public","Lea")==[] and lookup("staff","Lea")==cached
    assert lookup("public","Hall")==["V02"]
    assert before_migration==cached
    for role in ["public","staff"]:
        allowed=lookup(role,"quartet")
        target.executemany("UPDATE flat SET visible=? WHERE id=?",[(i in allowed,i) for i in baseline])
        for term in ["Lea","Hall","quartet"]:
            assert query_target(term)==lookup(role,term)
    target.close()
    print(json.dumps({"engine":"SQLite FTS5","scope":"synthetic data only",
        "public_quartet_before":initial,"stale_name_results":cached,
        "original_only_public_name_results":original_only,
        "current_public_name_results":lookup("public","Lea"),
        "current_staff_name_results":lookup("staff","Lea"),
        "current_public_quartet":public,"current_public_hall":lookup("public","Hall")},indent=2))
    db.close()
if __name__=="__main__":
    run()
