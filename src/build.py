# SPDX-License-Identifier: MPL-2.0
"""Build an offline viewer from the four reviewed benchmark captures."""
import base64
import hashlib
import json
from pathlib import Path

p = Path(__file__).resolve().parent
captures = {}
for name, digest in {
    "reference": "dc81933a4c739e28e42c8490197a91b893647647414f3b1a1f062f0ffcbecf09",
    "stale": "14502e3afd2bcba51a2ff38b97dfeff9935a0770f4f9e1128f395054d96143f1",
    "text": "dee962012da94cb7e3dd86c31ee71bc4e9f947ae7f2fecee38ae13216f13a780",
    "overblock": "1b708a94497cb6535b9a3bf320fe088ffe01eb41f66118ec9c4020405fc96fb5",
}.items():
    raw = (p.parent / "evidence" / "benchmark" / (name + ".json")).read_bytes()
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError("Unexpected capture. Import new trials in the viewer instead.")
    captures[name] = json.loads(raw)
capture = json.dumps(captures, separators=(',', ':')).replace('<', r'\u003c')
page = (p/'template.html').read_text()
for key, file in [('ENGINE_HERE','engine.js'), ('SCORER_HERE','observations.js'),
                  ('CONTROLS_HERE','controls.js'), ('REPLAY_HERE','replay.js'),
                  ('STYLE_HERE','replay.css')]:
    page = page.replace(key, (p/file).read_text())
page = page.replace('PHOTO_HERE', base64.b64encode((p/'plate.jpg').read_bytes()).decode())
(p.parent/'index.html').write_text(page.replace('CAPTURE_HERE', capture), encoding='utf8')
