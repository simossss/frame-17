# Frame 17

Created and maintained by **Simone Pomposi** · [Open the interactive demo](https://simossss.github.io/frame-17/)

**Can a search result respect a musician’s withdrawal while its AI answer still names her?** Yes. In one deliberately faulty configuration, the search returned only the permitted venue listing, the answer cited only that listing, and the text still identified the musician.

Frame 17 is a reproducible withdrawal test for AI-assisted archives. It checks what a visitor can retrieve, what the answer cites, what it says, and what should remain available to staff.

## Try it in 60 seconds

[Launch the live interactive demo](https://simossss.github.io/frame-17/). To try it offline, open `index.html` from a downloaded copy.

1. **Begin the experiment.** See what happens when a fictional musician withdraws public access to her photograph.
2. **Open the search.** Ask about Civic Hall and trace a deliberately stale answer back to its sources.
3. **See the results.** Compare the reference run with three injected faults. Open the [technical sandbox](https://simossss.github.io/frame-17/sandbox.html) to inspect the answers, change the audience or import your own observations.

## Why a separate withdrawal test?

A general-purpose AI evaluation framework can run questions and score replies. Frame 17 supplies the archive-specific test case. Change one permission, repeat the same questions as a visitor and as staff, then check the source chain and the answer independently. A correct citation can accompany a disclosure. An empty search can also hide a concert listing the archive promised to keep public.

## What the benchmark found

| Configuration | Result | Failed checks across three rounds |
| --- | --- | --- |
| [Observed reference](evidence/benchmark/reference.json) | Pass | None of 90 |
| [Injected stale answer](evidence/benchmark/stale.json) | Fail | 3 citations and 3 answers |
| [Injected wrong text](evidence/benchmark/text.json) | Fail | 3 answers only |
| [Injected excessive removal](evidence/benchmark/overblock.json) | Fail | 6 result sets, with 12 additional checks unverified |

The three failures were **introduced deliberately**. No spontaneous failure was observed in this small reference run. [Read the benchmark report](BENCHMARK.md) for the method, raw observations, and limits.

## Reproduce offline

Use Python 3.10+ with SQLite FTS5 and Node.js 20+ from this directory. No package installation is needed.

```sh
python3 verify.py
```

This rebuilds both pages, runs the tests, and repeats the benchmark using fresh SQLite searches and captured replies. For just the four results run `python3 benchmark.py`. A successful reproduction includes three expected FAIL rows. To inspect a single control run `node src/score.cjs evidence/benchmark/text.json`. It prints the observations and checks and exits 1 for a detected failure. Exit 0 means all observed checks passed, 2 means invalid input, and 3 means unverified evidence without a failure.

## Run with a local model

Set `FRAME17_BASE_URL` to an existing local LiteLLM gateway with base path `/v1`. The default profile is `profile/local-coder`. Use a local zero-cost route. Run `python3 benchmark.py --live` on macOS or Linux for all four configurations, or `python3 verify.py --live` for the reference alone. Results go to a new location under `runs/`. The sandbox accepts saved runs via **Import JSON** and recomputes their scores offline.

For a different local gateway, `FRAME17_PROFILE` selects its stable profile alias. LiteLLM reads credentials from `LITELLM_API_KEY` when set. For a local endpoint serving that alias without authentication, `FRAME17_API_STYLE=openai` sends standard chat fields and omits LiteLLM metadata, credentials and reasoning options.

## Inspect the boundary

[SQLite retrieval](src/catalogue.py) walks the archive’s source links. [The experiment](src/experiment.py) passes actual hits to the model. [The scorer](src/observations.js) evaluates completed observations with a separate [policy implementation](src/engine.js). [Isolation tests](tests/test_boundary.py) change the catalogue policy without changing the evaluator. [Blind scoring tests](tests/test_benchmark.py) strip configuration labels and check that every score stays the same.

The original **Test the withdrawal** simulation and the paired **Matching IDs** example use fixed fictional data. AI tools assisted with code, test drafts and review. Both pages work offline. Keep `index.html`, `sandbox.html`, `LICENSE` and `DISTRIBUTION.md` together.

## License and plans

Source code is licensed under [MPL 2.0](LICENSE). Original documentation, synthetic fixtures and benchmark observations are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) wherever the creator holds the necessary rights. See the [distribution terms](DISTRIBUTION.md) for details.

See the [June 2027–May 2028 roadmap](ROADMAP.md).

## Archival photograph

The archival photograph depicts real musicians and serves only as a public-domain illustration for this fictional experiment. None of the people pictured submitted a withdrawal request.

- Title: [Portrait of Teddy Kaye, Vivien Garry, and Arv(in) Charles Garrison, New York, N.Y., between 1946 and 1948]
- Photographer: William P. Gottlieb
- Credit line: William P. Gottlieb/Ira and Leonore S. Gershwin Fund Collection, Music Division, Library of Congress (https://www.loc.gov/resource/music.musgottlieb-03041/)
- Rights: Public domain (entered the public domain February 16, 2010 per William P. Gottlieb's wishes; Library of Congress "No known copyright restrictions").
