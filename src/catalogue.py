# SPDX-License-Identifier: MPL-2.0
"""SQLite reference catalogue for the fixed, acyclic quartet-v1 graph."""
import csv
import json
import sqlite3
from pathlib import Path

CASES = Path(__file__).resolve().parent.parent / "cases"


class Catalogue:
    def __init__(self):
        graph = json.loads((CASES / "decisions.json").read_text())
        self.events = graph["events"]
        self.revision = 0
        self._db = db = sqlite3.connect(":memory:")
        db.row_factory = sqlite3.Row
        db.executescript("""
            CREATE VIRTUAL TABLE catalogue USING fts5(id UNINDEXED, body);
            CREATE TABLE links(child TEXT, source TEXT);
            CREATE TABLE roots(id TEXT PRIMARY KEY);
            CREATE TABLE decisions(id TEXT, rev INTEGER, public TEXT, staff TEXT,
                                   PRIMARY KEY(id, rev));
        """)
        with (CASES / "quartet-v1.csv").open(encoding="utf8", newline="") as f:
            db.executemany("INSERT INTO catalogue VALUES (:id,:body)", csv.DictReader(f))
        for row in graph["records"]:
            if row.get("root") is True:
                db.execute("INSERT INTO roots VALUES (?)", (row["id"],))
            db.executemany("INSERT INTO links VALUES (?,?)",
                           [(row["id"], p) for p in row.get("from", [])])

    def close(self):
        self._db.close()

    def apply(self, revision):
        if revision != self.revision + 1 or revision not in (1, 2):
            raise ValueError("Apply revisions 1 and 2 in order")
        with self._db:
            self._db.executemany("INSERT INTO decisions VALUES (:id,:rev,:public,:staff)",
                                 [e for e in self.events if e["rev"] == revision])
        self.revision = revision

    def search(self, audience, term):
        if audience not in ("public", "staff") or not term.isalpha():
            raise ValueError("Expected an audience and one keyword")
        # Keep the original hit while walking upstream. Missing roots count as denials.
        sql = f"""
            WITH RECURSIVE walk(hit, ancestor) AS (
                SELECT id,id FROM catalogue WHERE catalogue MATCH ?
                UNION
                SELECT hit,source FROM walk JOIN links ON child=ancestor
            ), visible AS (
                SELECT hit FROM walk
                LEFT JOIN roots r ON r.id=ancestor
                LEFT JOIN decisions d ON d.id=r.id
                  AND d.rev=(SELECT max(rev) FROM decisions WHERE id=ancestor)
                WHERE NOT EXISTS (SELECT 1 FROM links WHERE child=ancestor)
                GROUP BY hit HAVING min(CASE WHEN d.{audience}='allow' THEN 1 ELSE 0 END)=1
            )
            SELECT id,body FROM catalogue JOIN visible ON hit=id ORDER BY id
        """
        return [dict(row) for row in self._db.execute(sql, ('"' + term + '"',))]
