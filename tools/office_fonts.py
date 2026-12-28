"""The fonts of the Office editor. Folio leaves out fonts whose terms are unclear, unmet or not worth 28 MB; their names stay known and are drawn with a
free font of the same script. Used by build_pwa.py. As a script it lists the fonts that stay, with their own notices, in ci/office-fonts.json
(needs `pip install fonttools`). Usage: tools/office_fonts.py path/to/office-editor"""
import json, re
INSTEAD = {'Lohit Bengali': ['Ani', 'Jamrul', 'Likhan', 'Mitra Mono', 'Mukti Narrow'], 'Lohit Gujarati': ['Rekha', 'padmaa', 'Samyak Gujarati'], 'Lohit Devanagari': ['Samyak Devanagari'],
           'Lohit Malayalam': ['Samyak Malayalam'], 'Lohit Tamil': ['Samyak Tamil'], 'Lohit Telugu': ['Pothana2000', 'Vemana2000'],
           'Noto Naskh Arabic': ['mry_KacstQurn', *('Kacst' + n for n in 'Art Book Decorative Digital Farsi Letter Naskh Office One Pen Poster Qurn Screen Title TitleL'.split())],
           'Noto Sans SC': ['WenQuanYi Zen Hei', 'WenQuanYi Zen Hei Mono', 'WenQuanYi Zen Hei Sharp'], 'NanumGothic': ['NanumBarunGothic', 'NanumSquare', 'NanumSquare Bold']}

def without(text):
    """The catalogue AllFonts.js without the fonts above, and the names of their files. Order and length stay: the pictures of the names are counted."""
    def part(name):
        start = text.index('[', text.index(f'window["{name}"] =') + len(name) + 12); return start, text.index('];', start) + 1
    a, b = part('__fonts_files'); files = json.loads(text[a:b]); a, b = part('__fonts_infos'); rows = json.loads(text[a:b]); by = {r[0]: r for r in rows}; gone = set()
    for new, names in INSTEAD.items():
        for name in names: gone |= {files[k] for k in by[name][1::2] if k >= 0 and k not in by[new][1::2]}; by[name][1:] = by[new][1:]
    if both := gone & {files[k] for r in rows for k in r[1::2] if k >= 0}: raise SystemExit(f'Office fonts {sorted(both)} are still used')
    return text[:a] + '[\n' + ',\n'.join(json.dumps(r, separators=(',', ':'), ensure_ascii=False) for r in rows) + '\n]' + text[b:], gone

def notices(editor):
    import io
    from fontTools.ttLib import TTCollection, TTFont
    KEY = bytes.fromhex('a066d620149647fa9569b850b0414948'); KINDS = (b'\0\1\0\0', b'OTTO', b'true', b'ttcf'); gone = without((editor / 'sdkjs/common/AllFonts.js').read_text(encoding='utf-8'))[1]; found = {}
    for f in sorted((editor / 'fonts').iterdir()):
        if f.name in gone: continue
        raw = f.read_bytes(); raw = raw if raw[:4] in KINDS else bytes(b ^ KEY[i % 16] for i, b in enumerate(raw[:32])) + raw[32:]
        font = TTCollection(io.BytesIO(raw)).fonts[0] if raw[:4] == b'ttcf' else TTFont(io.BytesIO(raw)); say = lambda n: re.sub(r'\s+', ' ', font['name'].getDebugName(n) or '').strip()
        entry = found.setdefault((say(16) or say(1), say(0), say(13)[:1500], say(14)), []); entry.append(f.name)
    return [{'name': n, 'files': files, 'copyright': c, 'notice': l, 'address': u} for (n, c, l, u), files in sorted(found.items())]

if __name__ == '__main__':
    import sys
    from pathlib import Path
    out = Path(__file__).resolve().parent.parent / 'ci/office-fonts.json'; listed = notices(Path(sys.argv[1])); out.write_text(json.dumps(listed, indent=1, ensure_ascii=False) + '\n'); print(len(listed), 'fonts,', sum(len(f['files']) for f in listed), 'files')
