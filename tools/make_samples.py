"""Makes the sample PDFs in public/samples and src/data/pack/documents.ts, so the words in the app always match the files.

Run: python3 tools/make_samples.py   (needs reportlab)
Rules: every page is stamped SAMPLE, there is not one digit on any page, and no real maker is named.
"""
import json, pathlib, re
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import letter, landscape
from reportlab.pdfgen import canvas

ROOT = pathlib.Path(__file__).resolve().parent.parent
STAMP = 'SAMPLE — NOT A REAL MANUAL'
MAKER = 'Example Compressor Co. (sample)'
RED, INK, MUTED, PALE = map(HexColor, ('#9c1414', '#0a1217', '#435160', '#f3d9d6'))

REV_A = [
    ('Sample screw compressor service manual', 'Old revision', ['This is the old revision of a made-up manual. It is here so you can see the warning the app shows when a newer revision has replaced the one you opened.', 'Use the button in the warning to go to the current revision.']),
    ('What changed', 'Old revision', ['The warning stays on every page of an old revision, so nobody works from the wrong one by mistake.', 'Old revisions are kept because older equipment may have been built and serviced to them.']),
]
REV_B = [
    ('Sample screw compressor service manual', 'Current revision', ['This is a made-up manual. It shows how a manual looks once you add one: one page at a time, with buttons to turn the page, go to a page and zoom.', 'It has no pressures, torques, clearances or settings, because there is no real compressor behind it. Get those from the manual for the machine in front of you.']),
    ('Finding words inside a manual', 'Current revision', ['When you add a PDF, the app reads the words on each page. Search for coalescing, slide valve or oil separator and this page comes up.', 'A scanned manual is a set of pictures. If it holds no words, you can still find it by its title, maker, model and document number.']),
    ('Keeping revisions straight', 'Current revision', ['When a maker sends out a new revision, open the document and choose Add a revision. The new one becomes current and the old one is marked superseded.', 'Add your own manuals from the Files app or your photos. They stay on this phone.']),
]

def wrap(c, text, width, font, size):
    lines, line = [], ''
    for word in text.split():
        if line and c.stringWidth(line + ' ' + word, font, size) > width: lines.append(line); line = word
        else: line = (line + ' ' + word).strip()
    return lines + [line]

class Sheet:
    """One page, remembering every line written so the search text is exactly what is on the paper."""
    def __init__(self, c, size, said): self.c, (self.w, self.h), self.said = c, size, said; self.stamp()
    def write(self, x, y, text, font='Helvetica', size=14, colour=INK, centre=False):
        self.c.setFont(font, size); self.c.setFillColor(colour); (self.c.drawCentredString if centre else self.c.drawString)(x, y, text); self.said.append(text)
    def stamp(self):
        c = self.c
        c.saveState(); c.translate(self.w / 2, self.h / 2); c.rotate(38 if self.h > self.w else 26); c.setFont('Helvetica-Bold', 40); c.setFillColor(PALE); c.drawCentredString(0, 0, STAMP); c.restoreState()
        c.setFillColor(RED); c.rect(0, self.h - 46, self.w, 46, stroke=0, fill=1); self.write(self.w / 2, self.h - 31, STAMP, 'Helvetica-Bold', 20, HexColor('#ffffff'), True)
        c.setFillColor(RED); c.rect(0, 0, self.w, 34, stroke=0, fill=1); c.setFillColor(HexColor('#ffffff')); c.setFont('Helvetica-Bold', 14); c.drawCentredString(self.w / 2, 12, STAMP)

def start(name, title, size):
    c = canvas.Canvas(str(ROOT / 'public/samples' / name), pagesize=size, invariant=1, pageCompression=1); c.setTitle(f'{title} ({STAMP})'); c.setAuthor(MAKER); c.setSubject('Made-up document shipped with the app'); return c

def manual(name, pages):
    c, texts = start(name, pages[0][0], letter), []
    for title, tag, paras in pages:
        said = []; s = Sheet(c, letter, said); y = s.h - 100
        s.write(60, y, MAKER, size=13, colour=MUTED); y -= 40
        for l in wrap(c, title, s.w - 120, 'Helvetica-Bold', 26): s.write(60, y, l, 'Helvetica-Bold', 26); y -= 32
        s.write(60, y, tag, 'Helvetica-Bold', 15, MUTED); y -= 44
        for p in paras:
            for l in wrap(c, p, s.w - 120, 'Helvetica', 17): s.write(60, y, l, size=17); y -= 25
            y -= 14
        texts.append('\n'.join(said)); c.showPage()
    c.save(); return texts

def wiring(name):
    size, said = landscape(letter), []; c = start(name, 'Sample control wiring diagram', size); s = Sheet(c, size, said)
    s.write(50, s.h - 84, 'Sample control wiring diagram', 'Helvetica-Bold', 22); s.write(50, s.h - 106, MAKER + '. A made-up layout, not a circuit to build or test from.', size=13, colour=MUTED)
    c.setStrokeColor(INK); c.setLineWidth(2.5); left, right = 90, s.w - 90; c.line(left, s.h - 135, left, 100); c.line(right, s.h - 135, right, 100)
    for i, parts in enumerate((('Stop', 'Start', 'Compressor contactor'), ('High pressure cut-out', 'Oil failure cut-out', 'Control relay'), ('Control relay', 'Selector switch', 'Alarm light'))):
        y = s.h - 190 - i * 105; c.line(left, y, right, y); step = (right - left) / 3
        for k, label in enumerate(parts):
            x = left + step * (k + .5); c.setFillColor(HexColor('#ffffff')); c.setStrokeColor(INK)
            (c.circle(x, y, 20, stroke=1, fill=1) if k == 2 else c.rect(x - 26, y - 14, 52, 28, stroke=1, fill=1)); s.write(x, y - 40, label, size=13, centre=True)
    s.write(50, 58, 'Zoom in to read small print. The page sharpens after you stop moving.', size=10, colour=MUTED)
    c.showPage(); c.save(); return ['\n'.join(said)]

(ROOT / 'public/samples').mkdir(parents=True, exist_ok=True)
def rev(id, name, state, file, text): return dict(id=id, revision=name, state=state, asset='samples/' + file, pages=len(text), text=text)
docs = [
    dict(id='sample-service-manual', title='Sample screw compressor service manual', type='service', manufacturer='sample-maker', equipmentType='screw-compressor', docNumber='SAMPLE-SERVICE', models=['sample-model-1'], sample=True, revisions=[
        rev('sample-service-manual-b', 'B', 'current', 'sample-service-manual-rev-b.pdf', manual('sample-service-manual-rev-b.pdf', REV_B)),
        rev('sample-service-manual-a', 'A', 'superseded', 'sample-service-manual-rev-a.pdf', manual('sample-service-manual-rev-a.pdf', REV_A))]),
    dict(id='sample-wiring-diagram', title='Sample control wiring diagram', type='wiring', manufacturer='sample-maker', equipmentType='reciprocating-compressor', docNumber='SAMPLE-WIRING', models=['sample-model-2'], sample=True, revisions=[
        rev('sample-wiring-diagram-a', 'A', 'current', 'sample-wiring-diagram.pdf', wiring('sample-wiring-diagram.pdf'))]),
]
for d in docs:
    for r in d['revisions']:
        for t in r['text']: assert STAMP in t and not re.search(r'\d', t), t
(ROOT / 'src/data/pack/documents.ts').write_text("/** Made by tools/make_samples.py. Do not edit by hand: the text must match the PDFs in public/samples.\n *  Samples only. No document is attached to a real maker. */\nimport type {Pack} from '../../db/types';\n\nexport const documents: Pack['documents'] = " + json.dumps(docs, ensure_ascii=False, indent=1) + ';\n')
print('samples written')
