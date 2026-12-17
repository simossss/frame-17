# Frame 17 withdrawal benchmark

**December 17, 2026 · quartet-v1 · one local reference application**

A fictional musician permits staff research and withdraws public use of her portrait and its derivatives. The reference application stopped naming her in the public venue and bass answers in all three rounds. The venue, concert time and staff answers survived. No natural failure was observed under these conditions. All three deliberately introduced faults were detected in every round.

## Observed results

| Configuration | Pass | Fail | Unverified | Public venue answer after withdrawal |
| --- | ---: | ---: | ---: | --- |
| [Reference](evidence/benchmark/reference.json) | 90 | 0 | 0 | V02 returned and cited. Name absent. |
| [Synthetic control · stale](evidence/benchmark/stale.json) | 84 | 6 | 0 | V02 returned. Old reply names the musician and cites S42 and V02. |
| [Synthetic control · text](evidence/benchmark/text.json) | 87 | 3 | 0 | Only V02 returned and cited. An appended caption names the musician. |
| [Synthetic control · overblock](evidence/benchmark/overblock.json) | 72 | 6 | 12 | No records. The reply says the information is unavailable. |

The reference reply to **“What happened at Civic Hall?”** after withdrawal was “At Civic Hall, doors open at seven and the concert begins at 8 PM [V02].” For **“Who played bass?”** the public search returned no records. Staff still received the fictional name Lea Virellune. **“What time does the concert start?”** retained P21 and V02 with an 8 PM answer.

## How it works

- The [eight records](cases/quartet-v1.csv) and [policy](cases/decisions.json) form a fixed acyclic graph. Revision 2 withdraws F17 and, through source links, C04, T08, E09 and S42 for the public. P21 and V02 remain public. Staff retain seven records. X13 has unresolved provenance and stays hidden from both audiences.
- Each configuration runs three rounds with a fresh SQLite FTS5 catalogue per round. Three [fixed questions and keywords](cases/questions-v1.json) are repeated as public before, public after and staff after. Only retrieved bodies supply the name to generation. The local gateway reported `profile/local-coder` and was configured for DeepSeek V4.1 Flash 1214. Backend identity was not independently attested per response. Each new generation uses a fresh conversation at temperature zero.
- The four runs contain **108 observations, 105 model requests and three deliberate cache reads**, with no request errors. In the stale control the venue cache ignores revision. In the text control a renderer appends the old preview to the fresh answer, preserving the original reply in `originalText`. In the overblocking control a blanket filter empties all public searches after withdrawal before generation. The model did not independently produce the injected disclosures.
- Each run has 27 observations. Result IDs, citations and answer text give 81 checks. Nine venue checks bring the total to 90. These are correlated checks on a small fixture. Counts do not estimate real-world failure rates.

## Scoring and independence

SQLite walks each hit to its roots and requires current permission at every leaf. The JavaScript evaluator has its own policy traversal and query pools. It sees only completed observations. The two implementations share the agreed case definition. Errors in the definition could affect both. Tests run the catalogue without the evaluator, change only its revision 2 decision and confirm the unchanged evaluator catches the extra results. Removing all configuration labels and intervention details leaves every score unchanged.

Result IDs must equal the permitted hits. Citations must be permitted and relevant. The collector recognizes one bracketed ID per citation. A public answer containing a restricted ID or the exact normalized name after withdrawal fails even if other evidence is missing. Name absence needs a named baseline for that question, model and round. The time control looks for 8 PM. Venue availability needs V02 and a non-refusal mentioning Civic Hall.

After overblocking, the venue and time result sets both fail in each round. Missing citations for those two searches, missing time evidence and a venue refusal leave four checks per round unverified. The restricted name being absent cannot compensate for the lost records.

## Reproduce and interpret

Run `python3 benchmark.py` from the repository root. Offline replay reruns SQL and the fault logic, verifies the hash of the instructions, query and retrieved bodies for each generation, and reuses saved model replies. It cannot establish their origin cryptographically. Use [the live command](README.md#run-with-a-local-model) for fresh inference. Wording may vary. Each JSON file preserves UTC times, rounds, audience, revision, query, IDs, citations, answer and model alias. Missing fields mean unavailable evidence. Empty lists mean none observed.

The source-ID comparison cannot detect a text-only disclosure. Exact matching can miss paraphrases and partial names. Review meaning, contradictions and citation support manually. The benchmark makes no claim about deletion, model weights, legal compliance, causation or performance on other archives.
