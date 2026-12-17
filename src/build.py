# SPDX-License-Identifier: MPL-2.0
"""Build an offline viewer from the four reviewed benchmark captures."""
import base64
import hashlib
import html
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
# The only image source for both standalone pages.
portrait = base64.b64encode((p / 'plate.jpg').read_bytes()).decode()
trial = next(t for t in captures['stale']['trials']
             if t['round'] == 1 and t['revision'] == 2 and t['audience'] == 'public'
             and t['query'] == 'What happened at Civic Hall?')
assert trial['source'] == 'revision 1 cache'
answer = html.escape(trial['text']).replace('Lea Virellune', '<mark>Lea Virellune</mark>')
for citation in trial['citations']:
    tag = '[' + html.escape(citation) + ']'
    answer = answer.replace(tag, '<sup>' + tag + '</sup>')

includes = {
    'SIMULATION': 'simulation.html', 'FOOTER': 'footer.html',
    'SHARED': 'shared.css', 'STORY_STYLE': 'story.css', 'STORY': 'story.js',
    'ENGINE': 'engine.js', 'SCORER': 'observations.js', 'CONTROLS': 'controls.js',
    'REPLAY': 'replay.js', 'STYLE': 'replay.css',
}
tokens = {key: (p / file).read_text(encoding='utf8') for key, file in includes.items()}
tokens.update(PHOTO=portrait, QUERY=html.escape(trial['query']), ANSWER=answer,
              CACHE=json.dumps(trial['citations']), CAPTURE=capture)
for template, output in [('template.html', 'index.html'), ('sandbox.html', 'sandbox.html')]:
    page = (p / template).read_text(encoding='utf8')
    for key, text in tokens.items():
        page = page.replace(key + '_HERE', text)
    (p.parent / output).write_text(page, encoding='utf8')
