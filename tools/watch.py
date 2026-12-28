#!/usr/bin/env python3
"""Look for published security holes in everything Folio is made of, beyond the npm packages of tools/check.py. Free and without any AI.
Runs every week on GitHub (.github/workflows/weekly.yml), because the databases can't be reached from everywhere.
It fails, and GitHub sends a mail, when a hole turns up that docs/internal/engine-findings.toml doesn't judge yet.
  OSV    packages from npm, PyPI and Rust by version, engines by the commit of their version
  NVD    engines by their official product name and version, and by words for holes without version data
  GitHub newer versions, only as information
Usage: tools/watch.py"""
import json, os, re, subprocess, sys, time, tomllib, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from desktop_parts import CONTROL
ROOT = Path(__file__).resolve().parent.parent; ENGINES = tomllib.loads((ROOT / 'ci/engines.toml').read_text())['part']
PARTS = [p for list_ in ('bundled', 'desktop') for p in json.loads((ROOT / f'ci/{list_}-parts.cdx.json').read_text())['components']]
JUDGED = ROOT / 'docs/internal/engine-findings.toml'

def ask(url, body=None):
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, json.dumps(body).encode() if body is not None else None, {'Content-Type': 'application/json', 'User-Agent': 'weekly-check'}), timeout=90) as r: return json.load(r)
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as e:
            if isinstance(e, urllib.error.HTTPError) and e.code in (400, 404) or attempt == 5: raise
            time.sleep(8 * (attempt + 1))
def number(version): return [int(n) for n in re.findall(r'\d+', version)]
def less(a, b):
    a, b = number(a), number(b); size = max(len(a), len(b)); return a + [0] * (size - len(a)) < b + [0] * (size - len(b))

found = {}  # (part, main id): what is known about it
def add(part, version, ids, score, text, source, fixed=''):
    key = next(((part, i) for i in ids if (part, i) in found), (part, min(ids, key=lambda i: (not i.startswith('CVE'), i))))
    hit = found.setdefault(key, {'version': version, 'ids': set(), 'score': 0, 'text': text, 'sources': set(), 'fixed': fixed})
    hit['ids'] |= set(ids); hit['score'] = max(hit['score'], score); hit['sources'].add(source); hit['fixed'] = hit['fixed'] or fixed

def osv():
    asked = [(p['name'], p['version'], {'package': {'purl': p['purl']}}) for p in PARTS if 'purl' in p] + [(e['name'], e['version'], {'commit': e['git'][2]}) for e in ENGINES if 'git' in e]
    control = (CONTROL['name'], CONTROL['version']); asked.append((*control, {'package': {'purl': CONTROL['purl']}}))
    hits = {}
    for i in range(0, len(asked), 500):
        for (name, version, _), r in zip(asked[i:i + 500], ask('https://api.osv.dev/v1/querybatch', {'queries': [q for *_, q in asked[i:i + 500]]})['results']):
            if r.get('next_page_token'): raise SystemExit(f'OSV has more answers for {name} than fit on a page')
            for v in r.get('vulns') or []: hits.setdefault(v['id'], set()).add((name, version))
    if not any(control in parts for parts in hits.values()): raise SystemExit('OSV did not name the known hole in the control part, so it says nothing about the Rust parts')
    hits = {i: rest for i, parts in hits.items() if (rest := parts - {control})}
    with ThreadPoolExecutor(8) as pool: about = list(pool.map(lambda i: ask('https://api.osv.dev/v1/vulns/' + i), hits))
    for v in about:
        if 'withdrawn' in v: continue
        level = {'LOW': 3, 'MODERATE': 5, 'MEDIUM': 5, 'HIGH': 8, 'CRITICAL': 9.5}.get(str(v.get('database_specific', {}).get('severity', '')).upper(), 0)
        ids = {v['id'], *v.get('aliases', []), *(i for i in v.get('upstream', []) if i.startswith('CVE'))}
        fixed = sorted({e['fixed'] for a in v.get('affected', []) for r in a.get('ranges', []) if r['type'] != 'GIT' for e in r['events'] if 'fixed' in e})
        for name, version in hits[v['id']]: add(name, version, ids, level, ' '.join((v.get('summary') or v.get('details', '')).split())[:300], 'OSV', ', '.join(fixed[:4]))
    return f'OSV: {len(asked) - 1} parts asked, {len(hits)} entries'

def nvd(**question):
    time.sleep(6.5)  # without a key: 5 questions in 30 seconds
    r = ask('https://services.nvd.nist.gov/rest/json/cves/2.0?' + urllib.parse.urlencode(question))
    if r['totalResults'] > r['resultsPerPage']: raise SystemExit(f'NVD has more answers for {question} than fit on a page')
    return [v['cve'] for v in r['vulnerabilities'] if v['cve']['vulnStatus'] != 'Rejected']
def weight(cve): return max((m['cvssData']['baseScore'] for kind, list_ in cve.get('metrics', {}).items() if kind != 'cvssMetricV2' for m in list_ if 'cvssData' in m), default=0)
def says(cve): return ' '.join(next((d['value'] for d in cve['descriptions'] if d['lang'] == 'en'), '').split())
def matches(cve): return [m for c in cve.get('configurations', []) for n in c['nodes'] for m in n['cpeMatch'] if m['vulnerable']]
def concerns(m, product, version):
    parts = re.split(r'(?<!\\):', m['criteria'])
    if ':'.join(parts[3:5]) != product: return False
    if parts[5] not in '*-': return number(parts[5]) == number(version) and not re.match('rc|alpha|beta', parts[6])
    return not ('versionStartIncluding' in m and less(version, m['versionStartIncluding']) or 'versionStartExcluding' in m and not less(m['versionStartExcluding'], version)
                or 'versionEndExcluding' in m and not less(version, m['versionEndExcluding']) or 'versionEndIncluding' in m and less(m['versionEndIncluding'], version))
unread, mentions, older = [], [], []
def repaired_before(text, version):
    """Whether the text itself names only older versions as affected: "before 1.23.6", "1.21.2 and below", "through 2.8.6"."""
    first = re.findall(r'(?:before|until|prior to)(?: versions?)? v?(\d+(?:\.\d+)+)', text, re.I); last = re.findall(r'(?:through|up to|<=)(?: versions?)? v?(\d+(?:\.\d+)+)', text, re.I) + re.findall(r'(\d+(?:\.\d+)+),? and (?:earlier|prior|below)', text, re.I)
    return bool(number(version) and (first or last)) and not any(less(version, v) for v in first) and all(less(v, version) for v in last)
def products():
    known = 0; names = {}
    for e in ENGINES:
        if 'cpe' in e: names.setdefault(e['cpe'], []).append(e)
    for product, engines in names.items():
        cves = nvd(virtualMatchString=f'cpe:2.3:a:{product}'); known += len(cves)
        print(f'{product}: {len(cves)} known holes in all versions', flush=True)
        if not cves: unread.append(f'{product}: NVD knows nothing about this name, so it may be written wrongly')
        for e in engines:
            for cve in cves:
                if hit := next((m for m in matches(cve) if concerns(m, product, e['version'])), None): add(e['name'], e['version'], {cve['id']}, weight(cve), says(cve), 'NVD', hit.get('versionEndExcluding', ''))
    since = time.strftime('%Y-%m-%d', time.gmtime(time.time() - 500 * 86400))
    for e in ENGINES:
        if 'words' not in e: continue
        for cve in nvd(keywordSearch=e['words']):
            if matches(cve) or cve['published'] < since: continue
            # Other products that use the engine name it further back in the text.
            if e['words'].lower() not in says(cve)[:70].lower(): mentions.append(f"{e['name']}: {cve['id']} {says(cve)[:120]}")
            elif repaired_before(says(cve), e['version']): older.append(f"{e['name']} {e['version']}: {cve['id']}")
            else: add(e['name'], e['version'], {cve['id']}, weight(cve), says(cve), 'NVD, no version data')
    return f'NVD: {len(names)} products, {known} known holes compared'

def newest():
    def look(e):
        repo, form = e['newer']; r = subprocess.run(['git', 'ls-remote', '--tags', f'https://github.com/{repo}'], capture_output=True, text=True, timeout=90)
        versions = ['.'.join(m.groups()) for line in r.stdout.splitlines() if (m := re.search('refs/tags/' + form, line))]
        top = max(versions, key=number, default='')
        return f"{e['name']} {e['version']}: {'newest is ' + top if top else 'no version found, look at the form'}" if not top or less(e['version'], top) else ''
    with ThreadPoolExecutor(6) as pool: return [t for t in pool.map(look, (e for e in ENGINES if 'newer' in e)) if t]

if __name__ == '__main__':
    print(osv(), flush=True); print(products(), flush=True); newer = newest()
    judged = {(f['part'], i): f for f in tomllib.loads(JUDGED.read_text() if JUDGED.is_file() else '').get('finding', []) for i in f['ids']}
    # What Jim accepted for the quick checks counts here too.
    if (file := ROOT / 'docs/internal/accepted-holes.toml').is_file():
        for a in tomllib.loads(file.read_text()).get('accepted', []):
            name, _, version = a['part'].rpartition('@')
            if a['until'] >= time.strftime('%Y-%m-%d'): judged[name, a['id']] = {'version': version, 'verdict': f"accepted until {a['until']}"}
    new, old = [], []
    for (part, id_), hit in sorted(found.items(), key=lambda x: (x[0][0], -x[1]['score'])):
        verdict = next((judged[part, i] for i in sorted(hit['ids']) if (part, i) in judged and judged[part, i]['version'] == hit['version']), None)
        line = f"{part} {hit['version']}: {id_}, weight {hit['score'] or 'unknown'}, {'fixed in ' + hit['fixed'] if hit['fixed'] else 'no fixed version named'} ({', '.join(sorted(hit['sources']))}) {hit['text'][:300]}"
        (old if verdict else new).append(line + (f" -> {verdict['verdict']}" if verdict else ''))
    report = '\n'.join([f'{len(new)} not judged yet, {len(old)} judged', '', 'NOT JUDGED:', *new, *unread, '', 'JUDGED:', *old, '', 'NEWER VERSIONS:', *newer, '', 'REPAIRED IN OUR VERSION, according to the text:', *older, '', 'OTHER PRODUCTS THAT MENTION AN ENGINE:', *mentions])
    print(report)
    if os.getenv('GITHUB_STEP_SUMMARY'): Path(os.environ['GITHUB_STEP_SUMMARY']).write_text('```\n' + report[:900000] + '\n```\n')
    sys.exit(bool(new or unread))
