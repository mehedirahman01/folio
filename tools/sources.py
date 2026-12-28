#!/usr/bin/env python3
"""Tell where the source code of the parts is whose licenses ask for it, from ci/sources.toml. build_pwa.py puts the text into the site as SOURCE-CODE.txt.
Usage: tools/sources.py            print the text
       tools/sources.py --check    every such part is on the list
       tools/sources.py --reach    also try every address (network), every week on GitHub"""
import json, re, sys, tomllib, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent; SOURCES = tomllib.loads((ROOT / 'ci/sources.toml').read_text())['source']
ASKS = re.compile(r'GPL|MPL|EPL|CDDL|EUPL|OSL'); FREE = re.compile(r'\bOR\b.*\b(MIT|Apache|BSD)|\b(MIT|Apache|BSD)[^ ]* OR\b')  # with a choice, Folio takes the permissive license

def missing():
    parts = json.loads((ROOT / 'ci/bundled-parts.cdx.json').read_text())['components']; named = {n for s in SOURCES for n in s['parts']}
    ask = {p['name'] for p in parts if any(ASKS.search(l['license']['name']) and not FREE.search(l['license']['name']) for l in p.get('licenses', []))}
    return [f'{n}: its license asks for the source, but ci/sources.toml does not name it' for n in sorted(ask - named)] + [f'{n}: in ci/sources.toml, but no longer in Folio' for n in sorted(named - {p['name'] for p in parts})]

def text():
    lines = ['SOURCE CODE', '', 'The licenses of these parts of Folio give you the right to their source code. This is where it is.',
             "Folio's own code, with everything needed to build the site, is /folio-source.zip on this site and also at", 'https://github.com/mehedirahman01/folio .',
             'If an address no longer works, write to the contact on the privacy page.', '']
    for s in SOURCES: lines += [s['name'], *('  ' + u for u in s['at']), *(['  Not proven: ' + s['open']] if 'open' in s else []), '']
    return '\n'.join(lines)

def reach(url):
    for _ in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url.partition('#')[0], headers={'User-Agent': 'folio-build', 'Range': 'bytes=0-9'}), timeout=60) as r: r.read(10); return None
        except urllib.error.HTTPError as error: said = f'{url}: {error}'; lasting = error.code in (404, 410)
        except Exception as error: said = f'{url}: {error}'; lasting = False
        if lasting: break
    return said

if __name__ == '__main__':
    wrong = missing() if len(sys.argv) > 1 else []
    if '--reach' in sys.argv:
        with ThreadPoolExecutor(8) as pool: wrong += [w for w in pool.map(reach, sorted({u for s in SOURCES for u in s['at']})) if w]
    if wrong: raise SystemExit('\n'.join(wrong))
    print(text() if len(sys.argv) == 1 else f"{len(SOURCES)} sources named, {sum('open' in s for s in SOURCES)} with something not proven")
