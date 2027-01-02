"""Turns every document in tools/library into text, one file each, with the page marked: '=== page 12'. Web pages are one page.
Run with the Python that has pypdf:  python tools/read_library.py"""
import glob, hashlib, html, json, os, re
import pypdf
here = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'library'); made = {}
for f in sorted(glob.glob(here + '/*.pdf') + glob.glob(here + '/*.html')):
    if f.endswith('.pdf'): pages = [p.extract_text() or '' for p in pypdf.PdfReader(f).pages]
    else:
        s = re.sub(r'(?is)<(script|style|nav|footer).*?</\1>', ' ', open(f, errors='ignore').read()); s = re.sub(r'(?i)<(p|br|li|h\d|tr|div)[^>]*>', '\n', s); pages = [html.unescape(re.sub(r'<[^>]+>', ' ', s))]
    name = os.path.splitext(os.path.basename(f))[0]; made[name] = {'pages': len(pages), 'sha256': hashlib.sha256(open(f, 'rb').read()).hexdigest()}
    open(f'{here}/{name}.txt', 'w').write('\n'.join(f'=== page {i + 1}\n{p}' for i, p in enumerate(pages)))
json.dump(made, open(here + '/index.json', 'w'), indent=1); print(len(made), 'documents', {k: v['pages'] for k, v in made.items()})
