#!/usr/bin/env python3
"""Makes the empty Word and PowerPoint files that Folio starts new documents from (web/blank/).
The Office editor's own ones have a Chinese font, Chinese names inside and Chinese as the language of the text.
Usage: tools/blank_documents.py FOLDER   FOLDER holds blank.docx and blank.pptx: a new file from the editor, saved without changes."""
import re, sys, zipfile
from pathlib import Path
OUT = Path(__file__).resolve().parent.parent / 'web/blank'
WORDS = [('单击此处编辑母版标题样式', 'Click to edit the title style'), ('单击以编辑母版副标题样式', 'Click to edit the subtitle style'), ('编辑母版文本样式', 'Click to edit the text styles'),
 ('竖排文字占位符', 'Vertical Text Placeholder'), ('灯片编号占位符', 'Slide Number Placeholder'), ('标题占位符', 'Title Placeholder'), ('文本占位符', 'Text Placeholder'), ('内容占位符', 'Content Placeholder'), ('图片占位符', 'Picture Placeholder'), ('日期占位符', 'Date Placeholder'), ('页脚占位符', 'Footer Placeholder'),
 ('竖排标题与文本', 'Vertical Title and Text'), ('标题和竖排文字', 'Title and Vertical Text'), ('内容与标题', 'Content with Caption'), ('图片与标题', 'Picture with Caption'), ('标题和内容', 'Title and Content'), ('标题幻灯片', 'Title Slide'), ('节标题', 'Section Header'), ('两栏内容', 'Two Content'), ('仅标题', 'Title Only'), ('竖排标题', 'Vertical Title'), ('副标题', 'Subtitle'), ('标题', 'Title'), ('比较', 'Comparison'), ('空白', 'Blank'),
 ('第二级', 'Second level'), ('第三级', 'Third level'), ('第四级', 'Fourth level'), ('第五级', 'Fifth level'), ('宽屏', 'Widescreen'), ('Office 主题\u200b\u200b', 'Office Theme'), ('等线 Light', 'Calibri'), ('等线', 'Calibri')]

def swap(text, old, new):
    if old not in text: raise SystemExit('Not found, the editor has changed: ' + old)
    return text.replace(old, new)

def western(name, text, language):
    for old, new in WORDS: text = text.replace(old, new)
    text = text.replace('zh-CN', language).replace('<cp:lastModifiedBy>Guest</cp:lastModifiedBy>', '')
    if name == 'word/styles.xml':  # 11 points and left-aligned, as people here know it
        text = swap(text, '<w:sz w:val="21" /><w:szCs w:val="22" />', '<w:sz w:val="22" /><w:szCs w:val="22" /><w:lang w:val="' + language + '" w:eastAsia="' + language + '" />'); text = swap(text, '<w:jc w:val="both" />', '')
    if name == 'word/document.xml': text = swap(text, 'w:top="1440" w:right="1800" w:bottom="1440" w:left="1800" w:header="851" w:footer="992"', 'w:top="1417" w:right="1417" w:bottom="1134" w:left="1417" w:header="708" w:footer="708"')
    if re.search('[\u3000-\u9fff]|zh-', text): raise SystemExit('Chinese is left in ' + name)
    return text

OUT.mkdir(exist_ok=True)
for kind in ('docx', 'pptx'):
    for language in ('en-US', 'de-DE'):
        with zipfile.ZipFile(Path(sys.argv[1]) / ('blank.' + kind)) as old, zipfile.ZipFile(OUT / f'{language[:2]}.{kind}', 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as new:
            for entry in old.infolist():
                data = old.read(entry)
                if entry.filename.endswith(('.xml', '.rels')): data = western(entry.filename, data.decode(), language).encode()
                new.writestr(zipfile.ZipInfo(entry.filename, (2026, 1, 1, 0, 0, 0)), data, zipfile.ZIP_DEFLATED)
