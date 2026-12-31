// draw.js: SVG string generators. No DOM, no data, no numbers of its own.
// Fitting drawings are schematic (NOT to scale); pipe sections are truly to scale.
// Colour comes only from --ink --muted --fill --fill2 --accent --paper.
// No ids are used anywhere, so any number of drawings can share one page.

const INK = 'var(--ink)', MUTED = 'var(--muted)', FILL = 'var(--fill)', FILL2 = 'var(--fill2)',
  ACC = 'var(--accent)', PAPER = 'var(--paper)';
const S = 2.5;           // outline stroke
const FS = 17;           // dimension text size
const VW = 360;
const CHAR = 0.61;       // average bold glyph width / font size (measured slightly generous)

const n = v => +Number(v).toFixed(2);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rad = a => a * Math.PI / 180;
const pol = (c, a, r) => [c[0] + r * Math.cos(rad(a)), c[1] + r * Math.sin(rad(a))];
const isNum = v => typeof v === 'number' && isFinite(v);
const width = (s, fs = FS) => String(s).length * fs * CHAR;

function svg(h, title, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VW} ${n(h)}" width="100%" role="img" aria-label="${esc(title)}" font-family="-apple-system,system-ui,'Helvetica Neue',Arial,sans-serif" stroke-linejoin="round" stroke-linecap="butt"><title>${esc(title)}</title>${body}</svg>`;
}

// ---------- primitives ----------
const path = (d, o = {}) => `<path d="${d}" fill="${o.fill || 'none'}" stroke="${o.stroke || INK}" stroke-width="${o.w || S}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}/>`;
const area = (d, fill) => `<path d="${d}" fill="${fill}" stroke="none"/>`;
const line = (x1, y1, x2, y2, o = {}) => path(`M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}`, o);
const poly = (pts, close = true) => 'M' + pts.map(p => `${n(p[0])} ${n(p[1])}`).join('L') + (close ? 'Z' : '');
const circle = (x, y, r, o = {}) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${o.fill || 'none'}" stroke="${o.stroke || INK}" stroke-width="${o.w || S}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}/>`;
const cl = (x1, y1, x2, y2) => line(x1, y1, x2, y2, { w: 2, dash: '16 4 5 4' });
const ext = (x1, y1, x2, y2) => line(x1, y1, x2, y2, { w: 2, stroke: MUTED });
const leg = (c, a, body) => `<g transform="translate(${n(c[0])} ${n(c[1])}) rotate(${n(a)})">${body}</g>`;

function text(x, y, s, o = {}) {
  const fs = o.size || 16, a = o.anchor || 'start', w = width(s, fs);
  if (!o.free) {                                   // keep inside the sheet
    if (a === 'start') x = Math.max(4, Math.min(x, VW - 4 - w));
    if (a === 'end') x = Math.min(VW - 4, Math.max(x, 4 + w));
    if (a === 'middle') x = Math.max(4 + w / 2, Math.min(x, VW - 4 - w / 2));
  }
  return `<text x="${n(x)}" y="${n(y)}" font-size="${fs}" font-weight="${o.weight || 700}" text-anchor="${a}" fill="${o.fill || INK}" stroke="${PAPER}" stroke-width="5" paint-order="stroke">${o.raw || esc(s)}</text>`;
}
// a dimension label: letter in accent, value in ink. Splits into two lines when wider than o.max.
function label(x, y, lab, o = {}) {
  const k = lab.k, v = lab.v;
  const one = v == null ? k : `${k} ${v}`;
  const tag = `<tspan fill="${ACC}">${esc(k)}</tspan>`;
  if (v == null) return text(x, y, k, { ...o, size: FS, raw: tag });
  if ((!o.stack || v === '—') && width(one) <= (o.max || 340)) return text(x, y, one, { ...o, size: FS, raw: `${tag} ${esc(v)}` });
  const up = o.grow === 'up' ? -18 : o.grow === 'mid' ? -9 : 0;
  return text(x, y + up, k, { ...o, size: FS, raw: tag }) + text(x, y + up + 18, v, { ...o, size: width(v) > (o.max || 340) ? 15 : FS });
}
function arrow(x, y, a, stroke = ACC) {            // tip at x,y pointing along angle a
  const L = 11, W = 4.5, c = Math.cos(rad(a)), s = Math.sin(rad(a));
  return area(poly([[x, y], [x - L * c - W * s, y - L * s + W * c], [x - L * c + W * s, y - L * s - W * c]]), stroke);
}
// dimension line p1 -> p2. Arrows go outside when the span is short.
function dimLine(p1, p2, o = {}) {
  const dx = p2[0] - p1[0], dy = p2[1] - p1[1], len = Math.hypot(dx, dy), a = Math.atan2(dy, dx) * 180 / Math.PI;
  const out = o.outside ?? len < 30, st = { w: 2, stroke: ACC };
  if (!out) {
    const i1 = pol(p1, a, 6), i2 = pol(p2, a, -6);
    return line(...i1, ...i2, st) + arrow(...p1, a + 180) + arrow(...p2, a);
  }
  const t = o.tail || 22, q1 = pol(p1, a, -t), q2 = pol(p2, a, t);
  return line(...q1, ...pol(p1, a, -6), st) + line(...pol(p2, a, 6), ...q2, st) + line(...p1, ...p2, st) + arrow(...p1, a) + arrow(...p2, a + 180);
}
// horizontal dimension, label centred above the line (or beside it)
function dimH(x1, x2, y, lab, o = {}) {
  if (!lab) return '';
  const side = o.side;
  const l = side === 'right' ? label(x2 + 28, y + 6, lab, { max: o.max })
    : side === 'left' ? label(x1 - 28, y + 6, lab, { anchor: 'end', max: o.max })
      : label(o.lx ?? (x1 + x2) / 2, y - 8, lab, { anchor: 'middle', max: o.max, grow: 'up' });
  return dimLine([x1, y], [x2, y], o) + l;
}
// vertical dimension, label right / left / above / below the line
function dimV(x, y1, y2, lab, o = {}) {
  if (!lab) return '';
  const m = (y1 + y2) / 2 + (o.dy || 0) + 6, p = o.place || 'right', reach = o.reach || 0;
  let s = dimLine([x, y1], [x, y2], o);
  if (p === 'right') s += label(x + 9, m, lab, { max: o.max ?? VW - 6 - x - 9, grow: 'mid' });
  if (p === 'left') s += label(x - 9, m, lab, { anchor: 'end', max: o.max ?? x - 13, grow: 'mid' });
  if (p === 'above') s += (reach ? line(x, y1 - 2, x, y1 - reach, { w: 2, stroke: ACC }) : '') + label(o.lx ?? x, y1 - reach - 6, lab, { anchor: o.anchor || 'middle', max: o.max, grow: 'up' });
  if (p === 'below') s += (reach ? line(x, y2 + 2, x, y2 + reach, { w: 2, stroke: ACC }) : '') + label(o.lx ?? x, y2 + reach + 18, lab, { anchor: o.anchor || 'middle', max: o.max });
  return s;
}
// plain-word callout; the line starts at the text and ends with an arrow on the part
function leader(tx, ty, px, py, words, o = {}) {
  const a = Math.atan2(py - ty, px - tx) * 180 / Math.PI, right = px > tx;
  return line(tx, ty, ...pol([px, py], a, -6), { w: 2, stroke: MUTED }) + arrow(px, py, a, MUTED) +
    (o.lab ? label(tx + (right ? -6 : 6), ty + 6, o.lab, { anchor: right ? 'end' : 'start', grow: 'mid', max: o.max })
      : text(tx + (right ? -6 : 6), ty + 6, words, { anchor: right ? 'end' : 'start' }));
}
// same pointer without words
function pointer(tx, ty, px, py, col = MUTED) {
  const a = Math.atan2(py - ty, px - tx) * 180 / Math.PI;
  return line(tx, ty, ...pol([px, py], a, -6), { w: 2, stroke: col }) + arrow(px, py, a, col);
}
const foot = (h, s = 'Not to scale') => text(VW - 6, h - 8, s, { anchor: 'end', size: 15, weight: 600, fill: MUTED });

// ---------- steel ----------
// Overlaid centreline strokes give exact parallel outlines and clean unions for tees.
function tubes(ds, ro, ri) {
  const lay = (w, c) => ds.map(d => path(d, { w: n(w), stroke: c })).join('');
  let s = lay(2 * ro + S, INK) + lay(2 * ro - S, FILL);
  if (ri) s += lay(2 * ri + S, INK) + lay(2 * ri - S, PAPER);
  return s;
}
// centreline of an elbow: leg 1 along angle a1 (length l1), leg 2 along a2 (length l2), bend radius r
function bend(c, a1, l1, a2, l2, r) {
  let turn = Math.abs(((a2 - a1 + 540) % 360) - 180); turn = 180 - turn;
  const t = r * Math.tan(rad(turn / 2)), p = (a, d) => pol(c, a, d).map(n).join(' ');
  l1 = Math.max(l1, t + .01); l2 = Math.max(l2, t + .01);
  return `M${p(a1, l1)}L${p(a1, t)}A${n(r)} ${n(r)} 0 0 0 ${p(a2, t)}L${p(a2, l2)}`;
}
const straight = (c, a, l1, l2) => { const p = pol(c, a, l1), q = pol(c, a, l2); return `M${p.map(n).join(' ')}L${q.map(n).join(' ')}`; };

// --- everything below is in leg coordinates: x outward along the leg, y across it ---
const brk = (x, r) => `C${n(x + 9)} ${n(-r * .55)} ${n(x + 9)} ${n(-r * .25)} ${n(x)} 0C${n(x - 9)} ${n(r * .25)} ${n(x - 9)} ${n(r * .55)} ${n(x)} ${n(r)}`;
// pipe seen from outside, from x0 to a broken end at x1
const pipeOut = (x0, x1, r) => path(`M${n(x0)} ${n(-r)}L${n(x1)} ${n(-r)}${brk(x1, r)}L${n(x0)} ${n(r)}Z`, { fill: FILL });
// pipe cut through its axis; x0 end left open when bare
function pipeCut(x0, x1, ro, ri, square = true) {
  return area(`M${n(x0)} ${n(-ro)}L${n(x1)} ${n(-ro)}${brk(x1, ro)}L${n(x0)} ${n(ro)}Z`, FILL) +
    area(`M${n(x0)} ${n(-ri)}L${n(x1 + 3)} ${n(-ri)}L${n(x1 - 3)} ${n(ri)}L${n(x0)} ${n(ri)}Z`, PAPER) +
    path(`M${n(x0)} ${n(-ro)}L${n(x1)} ${n(-ro)}${brk(x1, ro)}L${n(x0)} ${n(ro)}`) +
    line(x0, -ri, x1 + 5, -ri) + line(x0, ri, x1 - 5, ri) + (square ? line(x0, -ro, x0, ro) : '');
}
// zigzag from x0 to x1 at half width g; inward teeth of height t
function teeth(x0, x1, g, t, sgn) {
  const k = Math.max(3, Math.round(Math.abs(x1 - x0) / 7)), p = (x1 - x0) / k, pts = [];
  for (let i = 0; i <= k; i++) {
    const tap = Math.abs(i * p) * 0.05;
    pts.push([x0 + i * p, sgn * (g - tap)]);
    if (i < k) pts.push([x0 + (i + .5) * p, sgn * (g - tap - t)]);
  }
  return pts;
}
// female end, cut away: end face at A, thread depth E
function thdOpen(A, E, g, h) {
  const top = teeth(A, A - E, g, 6, -1), bot = teeth(A, A - E, g, 6, 1).reverse(), x = A - E, w = g - 7;
  return path(poly([[A, -h], [x - 7, -h], [x - 7, h], [A, h]]), { fill: FILL2 }) +
    area(poly([...top, [x, -w], [x - 6, -w], [x - 6, w], [x, w], ...bot]), PAPER) +
    path(poly([...top, [x, -w], [x - 7, -w]], false), { w: 2 }) + path(poly([[x - 7, w], [x, w], ...bot], false), { w: 2 }) +
    line(A, -h - S / 2, A, h + S / 2) + line(x - 7, -h, x - 7, h);
}
// male thread seen from outside: bare sloping thread lines between x0 and x1
function maleThd(x0, x1, r) {
  let s = '';
  for (let x = x0 + 4; x < x1 - 2; x += 6.5) s += line(x, -r, x + 3.5, r, { w: 2 });
  return s;
}
// pipe made up into a female end: threads still showing outside the face, hidden lines inside
function thdPipe(A, eng, r, len) {
  return pipeOut(A, A + len, r) + maleThd(A, A + 24, r) + line(A + 25, -r, A + 25, r, { w: 2 }) +
    path(poly([[A - 2, -r + 1], [A - eng, -r + 2], [A - eng, r - 2], [A - 2, r - 1]], false), { w: 2, dash: '6 4' });
}
function band(A, bl, h) {                          // raised band at a threaded end
  return `<rect x="${n(A - bl)}" y="${n(-h)}" width="${n(bl)}" height="${n(2 * h)}" rx="4" fill="${FILL}" stroke="${INK}" stroke-width="${S}"/>` +
    line(A - bl + 7, -h, A - bl + 7, h, { w: 2 }) + line(A - 7, -h, A - 7, h, { w: 2 });
}
const LAND = 3.5, BVL = Math.tan(rad(37.5));
// bevelled wall end in section, face at A
function bevel(A, ro, ri) {
  const b = (ro - ri - LAND) * BVL * 1.15; let s = area(`M${n(A - b)} ${n(-ro - 4)}H${n(A + 4)}V${n(ro + 4)}H${n(A - b)}Z`, PAPER);
  for (const q of [-1, 1]) {
    s += area(poly([[A - b - .5, q * ro], [A - b, q * ro], [A, q * (ri + LAND)], [A, q * ri], [A - b - .5, q * ri]]), FILL) +
      path(poly([[A - b - 3, q * ro], [A - b, q * ro], [A, q * (ri + LAND)], [A, q * ri], [A - b - 3, q * ri]], false));
  }
  return s + line(A, -ri, A, ri, { w: 2 });
}
// pipe butt-welded to a bevelled end at A
function buttJoint(A, ro, ri, len) {
  const g = 4, b = (ro - ri - LAND) * BVL * 1.15;
  let s = pipeCut(A + g + b, A + len, ro, ri, false) + bevel(A, ro, ri) +
    `<g transform="translate(${n(2 * A + g)} 0) scale(-1 1)">${bevel(A, ro, ri)}</g>`;
  for (const q of [-1, 1]) {
    s += path(`M${n(A - b - 2)} ${n(q * ro)}Q${n(A + g / 2)} ${n(q * (ro + 11))} ${n(A + g + b + 2)} ${n(q * ro)}L${n(A + g + 1)} ${n(q * (ri + LAND))}L${n(A + g + 1)} ${n(q * (ri - 1))}L${n(A - 1)} ${n(q * (ri - 1))}L${n(A - 1)} ${n(q * (ri + LAND))}Z`, { fill: FILL2, w: 2 });
  }
  return s;
}
// socket end in section: A = centre to socket bottom, J deep, g bore radius, h body radius, w waterway, ro body behind
function socket(A, J, g, h, w, ro) {
  const F = A + J, b = A - 14;
  return area(poly([[b - 9, -ro], [b, -h], [F, -h], [F, h], [b, h], [b - 9, ro]]), FILL) +
    path(poly([[b - 9, -ro], [b, -h], [F, -h], [F, h], [b, h], [b - 9, ro]], false)) +
    area(poly([[b - 11, -w], [A, -w], [A, -g], [F + .5, -g], [F + .5, g], [A, g], [A, w], [b - 11, w]]), PAPER) +
    path(poly([[b - 11, -w], [A, -w], [A, -g], [F, -g]], false)) + path(poly([[b - 11, w], [A, w], [A, g], [F, g]], false)) +
    line(A, -w, A, w, { w: 2 }) + line(F, -g, F, g, { w: 2 });
}
// pipe in a socket: gap at the bottom, fillet weld at the face
const GAP = 9;
function socketPipe(A, J, g, w, len) {
  const F = A + J, r = g - 2.5; let s = area(`M${n(A + 1.5)} ${n(-g + 1)}H${n(F + 3)}V${n(g - 1)}H${n(A + 1.5)}Z`, PAPER);
  s += pipeCut(A + GAP, F + len, r, w);
  for (const q of [-1, 1]) s += path(poly([[F, q * r], [F, q * (g + 14)], [F + 17, q * r]]), { fill: FILL2, w: 2 });
  return s;
}

// ---------- drawings ----------
const GEN = {};

// --- threaded ---
const TH = { ro: 31, h: 40, g: 28, bl: 40, E: 32 };
function thdElbow(D, key, a2, o = {}) {
  const A = o.A || 116, c = [o.cx || 104, 104], { ro, h, g, bl, E } = TH, end = c[0] + A;
  const y1 = c[1] - h - 22;
  let s = tubes([bend(c, 0, A - 6, a2, (o.male ? 78 : A - 6), o.r || 50)], ro);
  s += leg(c, 0, band(A, bl, h) + thdOpen(A, E, g, h));
  if (o.male) {
    s += leg(c, a2, line(78, -ro, 78, ro) + path(poly([[78, -g], [A + 26, -g + 3], [A + 26, g - 3], [78, g]]), { fill: FILL }) + maleThd(80, A + 24, g - 1.5));
  } else s += leg(c, a2, band(A, bl, h) + thdPipe(A, 26, g - 3, 78));
  const far = o.male ? A + 26 : A + 84;
  s += cl(c[0] - (a2 === 90 ? 44 : 22), c[1], end + 14, c[1]) + cl(...pol(c, a2 + 180, a2 === 90 ? h + 28 : 20), ...pol(c, a2, far + 4));
  if (a2 !== 90) s += ext(c[0], y1 - 6, c[0], c[1] - ro - 4) + line(c[0], c[1] - ro - 4, c[0], c[1], { w: 2, dash: '5 4' });
  s += ext(end, c[1] - h - 4, end, y1 - 6);
  s += dimH(c[0], end, y1, D(key));
  const xh = end + 28;
  if (D('H')) s += ext(end + 4, c[1] - h, xh + 6, c[1] - h) + ext(end + 4, c[1] + h, xh + 6, c[1] + h) + dimV(xh, c[1] - h, c[1] + h, D('H'));
  if (D('E')) { const y = c[1] + h + 22; s += ext(end - E, c[1] + h + 3, end - E, y + 7) + ext(end, c[1] + h + 3, end, y + 7) + dimH(end - E, end, y, D('E'), { outside: true, tail: 20, side: 'right' }); }
  return { s, c, end, A };
}
GEN['thd-90'] = D => {
  const { s, c, A } = thdElbow(D, 'A', 90), H = 316;
  let b = s; const yb = c[1] + A;
  if (D('A')) b += ext(c[0] - 44, yb, 16, yb) + ext(c[0] - 44, c[1], 16, c[1]) + dimV(24, c[1], yb, D.k('A'));
  b += leader(176, 268, c[0] + 26, 268, 'Threaded pipe');
  return [H, b + foot(H)];
};
GEN['thd-45'] = D => {
  const { s, c } = thdElbow(D, 'C', 135, { A: 98, cx: 152, r: 60 }), H = 278;
  const q = pol(c, 135, 150);
  return [H, s + leader(150, 232, q[0] + 20, q[1] + 14, 'Threaded pipe') + foot(H)];
};
GEN['thd-street90'] = D => {
  const { s, c, A } = thdElbow(D, 'A', 90, { male: true }), H = 294, y = c[1] + A + 26, key = D('J') ? 'J' : D('B') ? 'B' : D('M') ? 'M' : null;
  let b = s;
  if (key) b += ext(c[0] - 34, y, 40, y) + ext(c[0] - 44, c[1], 40, c[1]) + dimV(48, c[1], y, D(key), { place: 'below', lx: 40 });
  b += leader(170, 206, c[0] + 28, 206, 'Male thread');
  return [H, b + foot(H)];
};
GEN['thd-tee'] = D => {
  const { ro, h, g, bl, E } = TH, A = 88, c = [150, 150], H = 262, end = c[0] + A;
  let s = tubes([straight(c, 0, -A + 6, A - 6), straight(c, -90, 0, A - 6)], ro);
  s += leg(c, 0, band(A, bl, h) + thdOpen(A, E, g, h)) + leg(c, 180, band(A, bl, h) + thdPipe(A, 26, g - 3, 52)) + leg(c, -90, band(A, bl, h) + thdOpen(A, E, g, h));
  s += cl(8, c[1], end + 14, c[1]) + cl(c[0], c[1] - A - 12, c[0], c[1] + ro + 40);
  const y = c[1] + h + 34, xl = c[0] - h - 26;
  if (D('A')) s += ext(end, c[1] + h + 4, end, y + 6) + ext(c[0] - A, c[1] + h + 4, c[0] - A, y + 6) + cl(c[0], c[1] + 60, c[0], y + 8) +
    dimH(c[0], end, y, D('A')) + dimH(c[0] - A, c[0], y, D.k('A')) +
    ext(c[0] - h - 4, c[1] - A, xl - 6, c[1] - A) + dimV(xl, c[1] - A, c[1], D.k('A'), { place: 'left', dy: -14 });
  if (D('H')) s += ext(end + 4, c[1] - h, end + 26, c[1] - h) + ext(end + 4, c[1] + h, end + 26, c[1] + h) + dimV(end + 20, c[1] - h, c[1] + h, D('H'));
  if (D('E')) { const x = c[0] + h + 22, y0 = c[1] - A; s += ext(c[0] + h + 4, y0, x + 6, y0) + ext(c[0] + h + 4, y0 + E, x + 6, y0 + E) + dimV(x, y0, y0 + E, D('E'), { outside: false }); }
  return [H, s + foot(H)];
};
function thdStraight(D, key, o) {                  // coupling
  const { h, g, bl, E } = TH, c = [172, 100], L = 74, H = 214, end = c[0] + L, st = c[0] - L;
  let s = tubes([straight(c, 0, -L + 6, L - 6)], TH.ro + 3);
  s += leg(c, 0, band(L, bl, h) + thdOpen(L, E, g, h)) + leg(c, 180, band(L, bl, h) + thdPipe(L, 26, g - 3, 78));
  s += cl(8, c[1], end + 14, c[1]);
  s += ext(st, c[1] - h - 4, st, 32) + ext(end, c[1] - h - 4, end, 32) + dimH(st, end, 38, D(key));
  if (D('H')) s += ext(end + 4, c[1] - h, end + 30, c[1] - h) + ext(end + 4, c[1] + h, end + 30, c[1] + h) + dimV(end + 24, c[1] - h, c[1] + h, D('H'));
  if (D('E')) { const y = c[1] + h + 24; s += ext(end - E, c[1] + h + 3, end - E, y + 7) + ext(end, c[1] + h + 3, end, y + 7) + dimH(end - E, end, y, D('E'), { outside: true, tail: 20, side: 'right' }); }
  return [H, s + pointer(58, 176, 50, 128) + text(8, 194, 'Threaded pipe') + foot(H)];
}
GEN['thd-coupling'] = D => thdStraight(D, D('W') ? 'W' : 'L');
GEN['thd-union'] = D => {
  const { h, g, E } = TH, c = [172, 112], L = 84, H = 244, end = c[0] + L, st = c[0] - L, N = 56;
  const hex = (x0, x1, r) => `<rect x="${x0}" y="${-r}" width="${x1 - x0}" height="${2 * r}" rx="5" fill="${FILL}" stroke="${INK}" stroke-width="${S}"/>` + line(x0, -r * .5, x1, -r * .5, { w: 2 }) + line(x0, r * .5, x1, r * .5, { w: 2 });
  let s = tubes([straight(c, 0, -L + 6, L - 6)], TH.ro + 2);
  s += leg(c, 0, thdOpen(L, E, g, h)) + leg(c, 180, hex(L - 38, L, h) + thdPipe(L, 0, g - 3, 72)) + leg(c, 0, hex(-26, 30, N));
  s += cl(8, c[1], end + 14, c[1]);
  s += ext(st, c[1] - h - 4, st, 30) + ext(end, c[1] - h - 4, end, 30) + dimH(st, end, 36, D('L') || D('W'));
  if (D('H')) s += ext(c[0] + 34, c[1] - N, end + 30, c[1] - N) + ext(c[0] + 34, c[1] + N, end + 30, c[1] + N) + dimV(end + 24, c[1] - N, c[1] + N, D('H'));
  if (D('E')) { const y = c[1] + N + 24; s += ext(end - E, c[1] + h + 3, end - E, y + 7) + ext(end, c[1] + h + 3, end, y + 7) + dimH(end - E, end, y, D('E'), { outside: true, tail: 20, side: 'right' }); }
  s += leader(130, 206, c[0] - 8, c[1] + N + 2, 'Union nut');
  return [H, s + foot(H)];
};
GEN['thd-reducer'] = D => {
  const c = [172, 112], L = 74, H = 240, end = c[0] + L, st = c[0] - L, h1 = 56, h2 = 36, g1 = 43, g2 = 24, E = 32;
  const o = [[-L + 34, -h1 + 7], [-4, -h1 + 7], [L - 40, -h2 + 5], [L - 20, -h2 + 5], [L - 20, h2 - 5], [L - 40, h2 - 5], [-4, h1 - 7], [-L + 34, h1 - 7]];
  let s = leg(c, 0, path(poly(o), { fill: FILL }) + band(L, 40, h2) + thdOpen(L, E, g2, h2)) + leg(c, 180, band(L, 40, h1) + thdPipe(L, 28, g1 - 3, 72));
  s += cl(8, c[1], end + 14, c[1]);
  s += ext(st, c[1] - h1 - 4, st, 30) + ext(end, c[1] - h2 - 4, end, 30) + dimH(st, end, 36, D('L') || D('W'));
  if (D('H')) s += ext(end + 4, c[1] - h2, end + 30, c[1] - h2) + ext(end + 4, c[1] + h2, end + 30, c[1] + h2) + dimV(end + 24, c[1] - h2, c[1] + h2, D('H'));
  if (D('E')) { const y = c[1] + h1 + 22; s += ext(end - E, c[1] + h2 + 3, end - E, y + 7) + ext(end, c[1] + h2 + 3, end, y + 7) + dimH(end - E, end, y, D('E'), { outside: true, tail: 20, side: 'right' }); }
  s += text(st + 4, c[1] + h1 + 28, 'Large end', { anchor: 'middle' });
  return [H, s + foot(H)];
};

// --- butt weld ---
const WALL = 15;
function bwElbow(D, key, a2, A, r, cx, ro, H, note) {
  const ri = ro - WALL, c = [cx, 66 + ro], end = cx + A, y1 = c[1] - ro - 24;
  let s = tubes([bend(c, 0, A - 2, a2, A - 2, r)], ro, ri);
  s += leg(c, 0, bevel(A, ro, ri)) + leg(c, a2, buttJoint(A, ro, ri, 72));
  s += cl(c[0] - 12, c[1], end + 14, c[1]) + cl(c[0], y1 - 6, c[0], c[1] + 14);
  s += path(bend(c, 0, A, a2, A + 76, r), { w: 2, dash: '16 4 5 4' });
  s += ext(end, c[1] - ro - 2, end, y1 - 6) + dimH(c[0], end, y1, D(key));
  if (D('OD')) s += ext(end + 3, c[1] - ro, end + 38, c[1] - ro) + ext(end + 3, c[1] + ro, end + 38, c[1] + ro) + dimV(end + 32, c[1] - ro, c[1] + ro, D('OD'));
  s += leader(end + 26, c[1] + ro + 30, end - 3, c[1] + ro - 4, 'Bevel');
  const w = pol(c, a2, A + 2), nn = pol([0, 0], a2 - 90, ro + 5);
  s += leader(w[0] + nn[0] + 36, w[1] + nn[1] + 14, w[0] + nn[0], w[1] + nn[1], 'Butt weld');
  return { s, c, ro, end };
}
GEN['bw-90lr'] = D => {
  const A = 128, { s, c, ro } = bwElbow(D, 'A', 90, A, A, 84, 46, 0), H = 338;
  let b = s; if (D('A')) b += ext(c[0] - ro - 4, c[1] + A, 12, c[1] + A) + cl(12, c[1], c[0] - 12, c[1]) + dimV(20, c[1], c[1] + A, D.k('A'), { dy: -42 });
  return [H, b + text(6, H - 8, 'Long radius', { size: 15 }) + foot(H)];
};
GEN['bw-90sr'] = D => {
  const A = 88, { s, c, ro } = bwElbow(D, 'A', 90, A, A, 108, 48, 0), H = 300;
  let b = s; if (D('A')) b += ext(c[0] - ro - 4, c[1] + A, 28, c[1] + A) + cl(28, c[1], c[0] - 12, c[1]) + dimV(36, c[1], c[1] + A, D.k('A'), { place: 'left' });
  return [H, b + text(6, H - 8, 'Short radius', { size: 15 }) + foot(H)];
};
GEN['bw-45'] = D => {
  const { s } = bwElbow(D, D('B') ? 'B' : 'A', 135, 62, 62 / Math.tan(rad(22.5)), 160, 46, 0), H = 280;
  return [H, s + foot(H)];
};
function bwTee(D, red) {
  const ro = 46, ri = ro - WALL, bo = red ? 32 : 46, bi = bo - (red ? 13 : WALL), C = 88, M = red ? 84 : 88, c = [158, 146], end = c[0] + C, H = 274;
  let s;
  if (!red) s = tubes([straight(c, 0, -C + 2, C - 2), straight(c, -90, 0, M - 2)], ro, ri);
  else {
    const R = straight(c, 0, -C + 2, C - 2), B = straight(c, -90, 0, M - 2), L = (d, w, k) => path(d, { w, stroke: k });
    s = L(R, 2 * ro + S, INK) + L(B, 2 * bo + S, INK) + L(R, 2 * ro - S, FILL) + L(B, 2 * bo - S, FILL) + L(R, 2 * ri + S, INK) + L(B, 2 * bi + S, INK) + L(R, 2 * ri - S, PAPER) + L(B, 2 * bi - S, PAPER);
  }
  s += leg(c, 0, bevel(C, ro, ri)) + leg(c, 180, buttJoint(C, ro, ri, 58)) + leg(c, -90, bevel(M, bo, bi));
  s += cl(6, c[1], end + 14, c[1]) + cl(c[0], c[1] - M - 14, c[0], c[1] + ro + 40);
  const y = c[1] + ro + 34, xm = c[0] - bo - 22, y0 = c[1] - M;
  s += ext(end, c[1] + ro + 3, end, y + 6) + dimH(c[0], end, y, D('C') || D('A'));
  s += ext(c[0] - C, c[1] + ro + 8, c[0] - C, y + 6) + dimH(c[0] - C, c[0], y, D.k(D('C') ? 'C' : 'A'));
  if (D('M')) s += ext(c[0] - bo - 3, y0, xm - 6, y0) + dimLine([xm, y0], [xm, c[1]]) + label(xm - 9, c[1] - ro - 20, D('M'), { anchor: 'end', max: xm - 12, grow: 'up' });
  if (D('OD')) s += ext(end + 3, c[1] - ro, end + 26, c[1] - ro) + ext(end + 3, c[1] + ro, end + 26, c[1] + ro) + dimV(end + 20, c[1] - ro, c[1] + ro, D('OD'));
  s += leader(c[0] + bo + 34, y0 + 20, c[0] + bo - 4, y0 + 3, red ? 'Bevel (outlet)' : 'Bevel');
  return [H, s + text(6, H - 8, 'Welded to pipe, left', { size: 15, weight: 600, fill: MUTED }) + foot(H)];
}
GEN['bw-tee'] = D => bwTee(D, false);
GEN['bw-redtee'] = D => bwTee(D, true);
function bwRed(D, ecc) {
  const c = [166, 128], L = 64, R = 60, r = 38, W1 = 14, W2 = 14, off = ecc ? R - r : 0, st = c[0] - L, end = c[0] + L, H = ecc ? 262 : 244;
  const shape = (a, b, w) => `M${-L} ${-a}C${-L + 50} ${-a} ${L - 50} ${off - b} ${L} ${off - b}L${L} ${off + b}` + (w === 'flat' ? `L${-L} ${a}Z` : `C${L - 50} ${off + b} ${-L + 50} ${a} ${-L} ${a}Z`);
  let s = leg(c, 0, path(shape(R, r, ecc && 'flat'), { fill: FILL }) + path(shape(R - W1, r - W2, 0), { fill: PAPER }));
  s += leg(c, 180, buttJoint(L, R, R - W1, 72)) + leg([c[0], c[1] + off], 0, bevel(L, r, r - W2));
  s += cl(8, c[1], ecc ? end - 6 : end + 14, c[1]) + (ecc ? cl(st + 10, c[1] + off, end + 16, c[1] + off) : '');
  s += ext(st, c[1] - R - 10, st, 32) + ext(end, c[1] + off - r - 4, end, 32) + dimH(st, end, 38, D('H') || D('L'));
  const small = D('OD2') ? 'OD2' : D('ODS') ? 'ODS' : null, xo = end + 30;
  if (small) s += ext(end + 3, c[1] + off - r, xo + 6, c[1] + off - r) + ext(end + 3, c[1] + off + r, xo + 6, c[1] + off + r) + dimV(xo, c[1] + off - r, c[1] + off + r, D(small));
  if (D('OD')) { const x = 58; s += dimLine([x, c[1] - R], [x, c[1] + R]) + label(6, c[1] - R - 10, D('OD'), { max: 92, grow: 'up' }); }
  if (!small) s += leader(end + 32, c[1] + off - r - 18, end - 3, c[1] + off - r + 5, 'Bevel');
  if (ecc) s += leader(238, c[1] + R + 32, 182, c[1] + R + 2, 'Flat side') + line(st, c[1] + R, end - 6, c[1] + R, { stroke: ACC, w: 4 });
  s += leader(96, c[1] + R + 34, st + 1, c[1] + R + 6, 'Butt weld');
  return [H, s + foot(H)];
}
GEN['bw-conc'] = D => bwRed(D, false);
GEN['bw-ecc'] = D => bwRed(D, true);
GEN['bw-cap'] = D => {
  const c = [160, 128], ro = 64, ri = 49, F = 34, H = 250;            // bevel face at c.x-F? face left, crown right
  const f = -F - 26, crown = 66, k = 18;                               // skirt from f to k, then an ellipse to crown
  const sh = (r, cr) => `M${f} ${-r}L${k} ${-r}A${cr - k} ${r} 0 0 1 ${k} ${r}L${f} ${r}Z`;
  let s = leg(c, 0, path(sh(ro, crown), { fill: FILL }) + path(sh(ri, crown - 15), { fill: PAPER })) + leg(c, 180, buttJoint(-f, ro, ri, 72));
  const st = c[0] + f, end = c[0] + crown;
  s += cl(8, c[1], end + 16, c[1]);
  s += ext(st, c[1] - ro - 10, st, 30) + ext(end, c[1] - 6, end, 30) + dimH(st, end, 36, D('E'));
  if (D('OD')) s += ext(c[0] + k + 6, c[1] - ro, end + 34, c[1] - ro) + ext(c[0] + k + 6, c[1] + ro, end + 34, c[1] + ro) + dimV(end + 28, c[1] - ro, c[1] + ro, D('OD'));
  s += leader(150, c[1] + ro + 34, st + 1, c[1] + ro + 7, 'Butt weld');
  return [H, s + foot(H)];
};

// --- socket weld ---
const SW = { J: 54, g: 30, h: 48, w: 19, ro: 36 };
// A/J rows above and B/D at the open end; shared by every socket-weld view
function swDims(D, c, A, J, keyA, rows = true) {
  const { g, h } = SW, bot = c[0] + A, F = bot + J, yJ = c[1] - h - 20, yA = yJ - 34;
  let s = '';
  if (rows) {
    s += line(bot, c[1] - g, bot, c[1] - h, { w: 2, dash: '5 4' }) + ext(bot, c[1] - h - 3, bot, yA - 6) + ext(F, c[1] - h - 3, F, yJ - 6);
    s += dimH(c[0], bot, yA, D(keyA)) + dimH(bot, F, yJ, D('J'), { lx: bot + J / 2 + 8 });
  }
  const xb = F + 26, xd = F + 74;
  if (D('B')) s += ext(F + 3, c[1] - g, xb + 6, c[1] - g) + ext(F + 3, c[1] + g, xb + 6, c[1] + g) + dimV(xb, c[1] - g, c[1] + g, D('B'), { place: 'above', reach: h - g + 46, lx: xb - 8, anchor: 'start', max: 110 });
  if (D('D')) s += ext(F + 3, c[1] - h, xd + 6, c[1] - h) + ext(F + 3, c[1] + h, xd + 6, c[1] + h) + dimV(xd, c[1] - h, c[1] + h, D('D'), { place: 'below', reach: 6, max: 125 });
  return s;
}
function gapLab(D) { return D('G') || D('gap'); }
function swElbow(D, a2, A, cx, r, H) {
  const { J, g, h, w, ro } = SW, c = [cx, 134], top = c[1] - h - 60;
  let s = tubes([bend(c, 0, A - 12, a2, A - 12, r)], ro, w) + leg(c, 0, socket(A, J, g, h, w, ro)) + leg(c, a2, socket(A, J, g, h, w, ro) + socketPipe(A, J, g, w, 58));
  s += cl(c[0] - 14, c[1], c[0] + A + J + 12, c[1]) + cl(c[0], top, c[0], c[1] + 14) + cl(...pol(c, a2, 14), ...pol(c, a2, A + J + 66));
  s += swDims(D, c, A, J, 'A');
  const gp = pol(pol(c, a2, A + GAP / 2), a2 - 90, g - 10), wp = pol(pol(c, a2, A + J + 5), a2 - 90, g + 7), L = gapLab(D), tx = a2 === 90 ? c[0] + 88 : c[0] + 26;
  s += leader(tx, gp[1] + (a2 === 90 ? 8 : 44), ...gp, 'Gap at bottom', { lab: L });
  s += leader(tx, wp[1] + (a2 === 90 ? 12 : 46), ...wp, 'Fillet weld');
  return [H, s + foot(H)];
}
GEN['sw-90'] = D => {
  const A = 74, [H, s] = swElbow(D, 90, A, 86, 40, 340), c = [86, 134];
  return [H, s + (D('A') ? cl(8, c[1], 70, c[1]) + ext(34, c[1] + A, 8, c[1] + A) + dimV(16, c[1], c[1] + A, D.k('A')) : '')];
};
GEN['sw-45'] = D => swElbow(D, 135, 62, 134, 60, 316);
GEN['sw-tee'] = D => {
  const { J, g, h, w } = SW, A = 62, c = [150, 170], F = c[0] + A + J, H = 340, bot = c[0] + A;
  const run = straight(c, 0, -A - J, A + J), br = straight(c, -90, 0, A + J);
  const bore = (extra = '') => area(`M${A - 4} ${-w + S / 2}H${A + 1}V${-g}H${A + J}V${g}H${A + 1}V${w - S / 2}H${A - 4}Z`, PAPER) +
    path(poly([[A, -w], [A, -g], [A + J, -g]], false)) + path(poly([[A, w], [A, g], [A + J, g]], false)) + line(A, -w, A, w, { w: 2 }) + line(A + J, -h - S / 2, A + J, h + S / 2) + extra;
  let s = tubes([run, br], h, w) + leg(c, 0, bore()) + leg(c, -90, bore()) + leg(c, 180, bore(socketPipe(A, J, g, w, 30)));
  s += cl(4, c[1], F + 12, c[1]) + cl(c[0], c[1] - A - J - 10, c[0], c[1] + h + 74);
  const yJ = c[1] + h + 34, yA = yJ + 34;
  s += line(bot, c[1] + g, bot, c[1] + h, { w: 2, dash: '5 4' }) + ext(bot, c[1] + h + 3, bot, yA + 6) + ext(F, c[1] + h + 3, F, yJ + 6);
  s += dimH(bot, F, yJ, D('J'), { lx: bot + J / 2 + 6 }) + dimH(c[0], bot, yA, D('A'));
  const xb = F + 22, xd = F + 66;
  if (D('B')) s += ext(F + 3, c[1] - g, xb + 6, c[1] - g) + ext(F + 3, c[1] + g, xb + 6, c[1] + g) + dimV(xb, c[1] - g, c[1] + g, D('B'), { place: 'above', reach: h - g + 12, max: 110, lx: xb - 8, anchor: 'start' });
  if (D('D')) s += ext(F + 3, c[1] - h, xd + 6, c[1] - h) + ext(F + 3, c[1] + h, xd + 6, c[1] + h) + dimV(xd, c[1] - h, c[1] + h, D('D'), { place: 'below', reach: 40, max: 125 });
  const yg = c[1] + h + 70, gl = gapLab(D);
  s += pointer(70, yg - 16, c[0] - A - GAP / 2, c[1] + g - 8) + (gl ? label(6, yg, gl) : text(6, yg, 'Gap at bottom'));
  s += pointer(44, c[1] - h - 28, c[0] - A - J - 5, c[1] - g - 7) + text(4, c[1] - h - 36, 'Fillet weld');
  return [H, s + (D('A') ? text(6, H - 8, 'A is the same at each end', { size: 15, weight: 600, fill: MUTED }) : '') + foot(H)];
};
// straight socket-weld bodies: coupling, union, reducer
function swStraight(D, kind) {
  const { J, g, h, w } = SW, half = kind === 'coupling' ? 22 : 34, c = [142, 134], H = 286, l = c[0] - half, r = c[0] + half, F = r + J, S0 = l - J;
  const red = kind === 'reducer', G = red ? 30 : g, h1 = red ? 60 : h, g1 = red ? 42 : g, w1 = red ? 30 : w;
  const body = red
    ? [[-half - J, -h1], [-half + 14, -h1], [half - 12, -h], [half + J, -h], [half + J, h], [half - 12, h], [-half + 14, h1], [-half - J, h1]]
    : [[-half - J, -h], [half + J, -h], [half + J, h], [-half - J, h]];
  const bore = [[-half - J, -g1], [-half, -g1], [-half, -w1], [half, -w], [half, -G], [half + J, -G], [half + J, G], [half, G], [half, w], [-half, w1], [-half, g1], [-half - J, g1]];
  let s = leg(c, 0, path(poly(body), { fill: FILL }) + path(poly(bore), { fill: PAPER }) + line(half, -w, half, w, { w: 2 }) + line(-half, -w1, -half, w1, { w: 2 }));
  if (kind === 'union') {
    const nut = q => path(poly([[-14, q * (h - 8)], [-14, q * (h + 16)], [20, q * (h + 16)], [20, q * (h - 8)]]), { fill: FILL2 });
    s += leg(c, 0, nut(-1) + nut(1) + line(4, -w, 4, -h + 8, { w: 2 }) + line(4, w, 4, h - 8, { w: 2 }));
  }
  s += leg(c, 180, socketPipe(half, J, g1, w1, 48));
  s += cl(2, c[1], F + 12, c[1]);
  const top = c[1] - Math.max(h1, kind === 'union' ? h + 16 : 0), yE = 40, yJ = c[1] - h - 20;
  s += line(l, c[1] - g1, l, c[1] - h1, { w: 2, dash: '5 4' }) + line(r, c[1] - g, r, c[1] - h, { w: 2, dash: '5 4' });
  if (D('E')) s += ext(l, top - 3, l, yE - 6) + ext(r, c[1] - h - 3, r, yE - 6) + dimH(l, r, yE, D('E'));
  if (D('J')) s += (D('E') ? '' : ext(r, c[1] - h - 3, r, yJ - 6)) + ext(F, c[1] - h - 3, F, yJ - 6) + dimH(r, F, yJ, D('J'), { lx: r + J / 2 + 8 });
  const xb = F + 24, xd = F + 72;
  if (D('B')) s += ext(F + 3, c[1] - g, xb + 6, c[1] - g) + ext(F + 3, c[1] + g, xb + 6, c[1] + g) + dimV(xb, c[1] - g, c[1] + g, D('B'), { place: 'above', reach: h - g + 46, lx: xb - 8, anchor: 'start', max: 110 });
  if (D('D')) s += ext(F + 3, c[1] - h, xd + 6, c[1] - h) + ext(F + 3, c[1] + h, xd + 6, c[1] + h) + dimV(xd, c[1] - h, c[1] + h, D('D'), { place: 'below', reach: 6, max: 125 });
  if (D('L')) { const y = c[1] + Math.max(h1, h) + 40; s += ext(S0, c[1] + h1 + 4, S0, y + 6) + ext(F, c[1] + h + 4, F, y + 6) + dimH(S0, F, y, D('L')); }
  else {
    const y = c[1] + h1 + (kind === 'union' ? 40 : 30);
    s += leader(l + 24, y + 18, l - GAP / 2, c[1] + g1 - 8, 'Gap at bottom', { lab: gapLab(D) });
    s += pointer(S0 - 2, y - 2, S0 - 5, c[1] + g1 + 7) + text(4, y + 14, 'Fillet') + text(4, y + 31, 'weld');
  }
  return [H, s + foot(H)];
}
GEN['sw-coupling'] = D => swStraight(D, 'coupling');
GEN['sw-union'] = D => swStraight(D, 'union');
GEN['sw-reducer'] = D => swStraight(D, 'reducer');

// --- flanges: cut through the axis, face down, pipe up ---
function flange(D, kind) {
  const X = 180, face = 196, RF = 7, back = 150, hf = 122, hr = 68, kb = 95, hh = 10, po = 34, pi = 24;
  const hubTop = { wn: 84, so: 118, thd: 112, sw: 112, blind: back }[kind], hubB = 54, hubT = { wn: po, so: 50, thd: 50, sw: 52 }[kind];
  const y3 = face + 34, H = face + 140;
  let s = '';
  // solid outline of the forging
  const out = [[-hr, face], [-hr, face - RF], [-hf, face - RF], [-hf, back]];
  if (kind !== 'blind') out.push([-hubB - 4, back], [-hubB, back - 5], [-hubT, kind === 'wn' ? hubTop + 14 : hubTop + 4], [-hubT + (kind === 'wn' ? 0 : 3), hubTop]);
  const full = [...out, ...out.map(p => [-p[0], p[1]]).reverse()].map(p => [X + p[0], p[1]]);
  s += path(poly(full), { fill: FILL });
  // bolt holes
  for (const q of [-1, 1]) {
    s += area(`M${X + q * kb - hh} ${back - 2}H${X + q * kb + hh}V${face - RF + 2}H${X + q * kb - hh}Z`, PAPER) + line(X + q * kb - hh, back, X + q * kb - hh, face - RF) + line(X + q * kb + hh, back, X + q * kb + hh, face - RF) +
      line(X + q * kb - hh, back, X + q * kb + hh, back, { w: 2 }) + line(X + q * kb - hh, face - RF, X + q * kb + hh, face - RF, { w: 2 });
  }
  const up = body => leg([X, 0], -90, body);       // leg x = height, i.e. x = -y
  const hole = (r, y0, y1) => area(`M${X - r} ${y0}H${X + r}V${y1}H${X - r}Z`, PAPER) + line(X - r, y0, X - r, y1) + line(X + r, y0, X + r, y1);
  let words = '';
  if (kind === 'wn') {
    s += hole(pi, hubTop - 2, face + .8) + line(X - pi, face, X + pi, face, { w: 2 }) + up(buttJoint(-hubTop, po, pi, 62));
    words = leader(250, 58, X + po + 7, hubTop - 2, 'Butt weld');
  }
  if (kind === 'so') {
    const pe = face - 14;
    s += hole(po + 2, hubTop - 1, face + .8) + line(X - po, face, X + po, face, { w: 2 }) + up(pipeCut(-pe, -30, po, pi));
    for (const q of [-1, 1]) s += path(poly([[X + q * po, hubTop], [X + q * (po + 15), hubTop], [X + q * po, hubTop - 17]]), { fill: FILL2, w: 2 }) +
      path(poly([[X + q * (po + 2), face - 2], [X + q * (po + 2), pe], [X + q * (pi + 1), pe]]), { fill: FILL2, w: 2 });
    words = leader(246, 74, X + po + 9, hubTop - 8, 'Fillet weld');
  }
  if (kind === 'thd') {
    const pe = face - 26, T = (q, a, b) => teeth(a, b, po + 2, 6, q).map(p => [X + p[1], p[0]]);
    s += hole(po - 6, hubTop - 1, face + .8) + line(X - po + 6, face, X + po - 6, face, { w: 2 });
    s += up(pipeCut(-pe, -30, po, pi));
    for (const q of [-1, 1]) {
      const t = T(q, hubTop, face - 14);
      s += area(poly([[X + q * (po + 8), hubTop], ...t, [X + q * (po + 8), face - 14]]), FILL) + path(poly(t, false), { w: 2 }) + line(X + q * po, hubTop, X + q * (hubT - 3), hubTop);
    }
    for (let y = hubTop - 5; y > hubTop - 26; y -= 6.5) s += line(X - po, y, X - pi, y - 2, { w: 2 }) + line(X + pi, y, X + po, y - 2, { w: 2 });
    words = leader(246, 74, X + po + 1, hubTop - 12, 'NPT thread');
  }
  if (kind === 'sw') {
    const bot = face - 28;
    s += hole(pi, bot, face + .8) + line(X - pi, face, X + pi, face, { w: 2 }) + hole(po + 2, hubTop - 1, bot) + line(X - po - 2, bot, X + po + 2, bot);
    s += up(pipeCut(-(bot - 9), -30, po, pi));
    for (const q of [-1, 1]) s += path(poly([[X + q * po, hubTop], [X + q * (po + 15), hubTop], [X + q * po, hubTop - 17]]), { fill: FILL2, w: 2 });
    words = leader(246, 58, X + po + 9, hubTop - 8, 'Fillet weld') + leader(246, 92, X + pi + 4, bot - 4.5, 'Gap', { lab: gapLab(D) });
  }
  s += cl(X, kind === 'blind' ? back - 20 : 12, X, face + 16) + cl(X - kb, back - 16, X - kb, face + 74) + cl(X + kb, back - 16, X + kb, face + 74);
  if (D('R')) s += ext(X - hr, face + 4, X - hr, y3 + 6) + ext(X + hr, face + 4, X + hr, y3 + 6) + dimH(X - hr, X + hr, y3, D('R'));
  s += dimH(X - kb, X + kb, y3 + 34, D('K'));
  if (D('O')) s += ext(X - hf, face - RF + 4, X - hf, y3 + 74) + ext(X + hf, face - RF + 4, X + hf, y3 + 74) + dimH(X - hf, X + hf, y3 + 68, D('O'));
  if (D('T')) { const x = X + hf + 22; s += ext(X + hf + 3, back, x + 6, back) + ext(X + hr + 4, face, x + 6, face) + dimV(x, back, face, D('T'), { place: 'above', reach: 4, anchor: 'end', lx: VW - 6, max: 110 }); }
  if (D('Y') && kind !== 'blind') { const x = X - hf - 26; s += ext(X - hubT - (kind === 'wn' ? 12 : 4), hubTop, x - 6, hubTop) + ext(X - hr - 4, face, x - 6, face) + dimV(x, hubTop, face, D('Y'), { place: 'above', reach: 2, anchor: 'start', lx: 6, max: 128 }); }
  s += words + foot(H);
  return kind === 'blind' ? [H - 84, `<g transform="translate(0 -84)">${s}</g>`] : [H, s];
}
for (const k of ['wn', 'so', 'thd', 'sw', 'blind']) GEN['fl-' + k] = D => flange(D, k);

GEN['fl-bolts'] = (D, row) => {
  const X = 180, Y = 200, Ro = 124, v = row || {};
  const real = isNum(v.O) && isNum(v.K) && isNum(v.HD) && v.O > 0 && v.HD > 0 && v.K + v.HD < v.O;
  const q = real ? Ro / (v.O / 2) : 0, Rk = real ? v.K / 2 * q : 94, rh = real ? Math.max(3.5, v.HD / 2 * q) : 12;
  const inner = Rk - rh - 4, Rr = isNum(v.R) && real && v.R < v.K ? v.R / 2 * q : Math.min(68, inner), Rb = Math.min(Rr * .62, 46);
  const N = row ? v.N : 8, count = Number.isInteger(N) && N >= 2 && N <= 80 ? N : 0;
  let s = circle(X, Y, Ro, { fill: FILL }) + circle(X, Y, Rr, { w: 2 }) + circle(X, Y, Rb, { fill: PAPER });
  s += circle(X, Y, Rk, { w: 2, stroke: ACC, dash: '16 4 5 4' });
  const at = i => pol([X, Y], -90 + 180 / count + i * 360 / count, Rk);
  for (let i = 0; i < count; i++) s += circle(...at(i), rh, { fill: PAPER, w: rh < 6 ? 2 : S });
  const inside = D('N') && Rb > 26, gapR = inside ? Rb - 6 : 0;          // centrelines stop at the bore when the count is written there
  s += cl(X - gapR, Y, X - Ro - 12, Y) + cl(X + gapR, Y, X + Ro + 12, Y) + cl(X, Y - gapR, X, Y - Ro - 12) + cl(X, Y + gapR, X, Y + Ro + 12);
  const yk = 46, yo = Y + Ro + 36;
  if (D('K')) s += ext(X - Rk, Y - 2, X - Rk, yk - 6) + ext(X + Rk, Y - 2, X + Rk, yk - 6) + dimH(X - Rk, X + Rk, yk, D('K'));
  if (D('O')) s += ext(X - Ro, Y + 6, X - Ro, yo + 6) + ext(X + Ro, Y + 6, X + Ro, yo + 6) + dimH(X - Ro, X + Ro, yo, D('O'));
  if (D('HD')) {                                   // leader to a hole at the upper right
    let best = null, bd = 1e9; for (let i = 0; i < count; i++) { const p = at(i), d = Math.hypot(p[0] - (X + 86), p[1] - (Y - 64)); if (d < bd) { bd = d; best = p; } }
    if (best) { const a = Math.atan2(92 - best[1], 318 - best[0]); s += pointer(318, 92, best[0] + rh * Math.cos(a), best[1] + rh * Math.sin(a), ACC); }
    s += label(354, 66, D('HD'), { anchor: 'end', stack: D('HD').v != null });
  }
  let H = yo + 18;
  s += text(6, 18, count ? 'Holes straddle both centrelines' : 'Bolt count not available', { size: 15, weight: 600, fill: MUTED });
  if (D('N')) s += (inside ? label(X, Y - 4, D('N'), { anchor: 'middle' }) + text(X, Y + 18, 'holes', { anchor: 'middle' }) : label(6, 74, D('N')));
  if (D('SL') || D('BD') || D('WR')) {
    const y = H + 74, x0 = 66, x1 = 232, r = 11, nh = 21; H = y + 70;
    s += line(0, yo + 22, VW, yo + 22, { w: 2, stroke: MUTED });
    s += `<rect x="${x0}" y="${y - r}" width="${x1 - x0}" height="${2 * r}" rx="3" fill="${FILL}" stroke="${INK}" stroke-width="${S}"/>` + `<g transform="translate(0 ${y})">${maleThd(x0 + 2, x1, r)}</g>`;
    for (const a of [x0 + 22, x1 - 22 - 26]) s += `<rect x="${a}" y="${y - nh}" width="26" height="${2 * nh}" rx="4" fill="${FILL}" stroke="${INK}" stroke-width="${S}"/>` + line(a, y, a + 26, y, { w: 2 });
    s += cl(x0 - 10, y, x1 + 10, y);
    if (D('SL')) s += ext(x0, y - r - 3, x0, y - 40) + ext(x1, y - r - 3, x1, y - 40) + dimH(x0, x1, y - 34, D('SL'));
    if (D('BD')) s += ext(x0 - 3, y - r, x0 - 26, y - r) + ext(x0 - 3, y + r, x0 - 26, y + r) + dimV(x0 - 20, y - r, y + r, D('BD'), { outside: true, tail: 20, place: 'below', reach: 20, lx: 46, max: 130 });
    const hx = 288, hr = 26, ap = hr * Math.cos(Math.PI / 6);
    s += path(poly([0, 60, 120, 180, 240, 300].map(a => pol([hx, y], a, hr))), { fill: FILL }) + circle(hx, y, 11, { fill: FILL2 });
    if (D('WR')) s += ext(hx + 14, y - ap, hx + 48, y - ap) + ext(hx + 14, y + ap, hx + 48, y + ap) + dimV(hx + 42, y - ap, y + ap, D('WR'), { place: 'below', reach: 2, anchor: 'end', lx: VW - 6, max: 140 });
  }
  return [H, s];
};

// --- calculator diagrams ---
const WORDS = {
  set: 'Set', run: 'Run', travel: 'Travel', angle: 'Angle', rise: 'Rise', roll: 'Roll', trueOffset: 'True offset', rollAngle: 'Roll angle',
  radius: 'Radius', od: 'OD', takeoff: 'Takeoff', back: 'Back', centre: 'Centre', throat: 'Throat', drop: 'Drop', degrees: 'Angle', percent: 'Grade', inPerFt: 'Per foot',
};
const arc = (c, r, a1, a2) => path(`M${pol(c, a1, r).map(n).join(' ')}A${r} ${r} 0 0 ${a2 > a1 ? 1 : 0} ${pol(c, a2, r).map(n).join(' ')}`, { w: 2, stroke: ACC });
GEN['offset-simple'] = D => {
  const a = [64, 190], b = [192, 62], H = 280, d = `M8 ${a[1]}L${a.join(' ')}L${b.join(' ')}L352 ${b[1]}`;
  let s = tubes([d], 13) + path(d, { w: 2, dash: '16 4 5 4' });
  s += cl(a[0] + 18, a[1], b[0] + 32, a[1]) + ext(a[0], a[1] + 18, a[0], 240) + ext(b[0], a[1] + 6, b[0], 240) + ext(b[0], b[1] + 20, b[0], a[1] - 44);
  const o = pol([0, 0], -135, 34), p = [a[0] + o[0], a[1] + o[1]], q = [b[0] + o[0], b[1] + o[1]];
  s += ext(...pol(a, -135, 15), ...pol(a, -135, 40)) + ext(...pol(b, -135, 15), ...pol(b, -135, 40)) + (D('travel') ? dimLine(p, q) + label(q[0] - 26, 36, D('travel'), { anchor: 'end', max: 134 }) : '');
  s += dimH(a[0], b[0], 234, D('run')) + dimV(b[0] + 26, b[1], a[1], D('set'));
  if (D('angle')) s += arc(a, 58, 0, -45) + label(a[0] + 66, a[1] - 8, D('angle'), { max: 84, grow: 'up' });
  return [H, s + foot(H)];
};
GEN['offset-rolling'] = D => {
  const A = [24, 312], P = [160, 312], Q = [226, 254], E = [226, 84], H = 412;
  const R2 = [A[0] + 66, A[1] - 58], f = { w: 2, stroke: MUTED, dash: '7 5' };
  let s = path(poly([A, P, Q, R2]), { w: 2, stroke: MUTED, fill: 'none', dash: '7 5' });
  s += line(...R2, R2[0], E[1], f) + line(R2[0], E[1], ...E, f) + line(...A, A[0], A[1] - 170, f) + line(A[0], A[1] - 170, P[0], P[1] - 170, f) + line(P[0], P[1] - 170, ...P, f) + line(A[0], A[1] - 170, R2[0], E[1], f) + line(P[0], P[1] - 170, ...E, f);
  const d = `M4 ${A[1]}L${A.join(' ')}L${E.join(' ')}L352 ${E[1]}`;
  s += dimLine(P, E);
  s += tubes([d], 10) + path(d, { w: 2, dash: '16 4 5 4' });
  s += ext(A[0], A[1] + 14, A[0], 360) + ext(P[0], P[1] + 5, P[0], 360) + dimH(A[0], P[0], 354, D('run'), { lx: 116 });
  s += dimLine(P, Q) + (D('roll') ? label(216, 300, D('roll'), { max: 140 }) : '');
  s += dimV(Q[0], E[1] + 12, Q[1], D('rise'), { dy: -36 });
  if (D('trueOffset')) s += pointer(236, 206, P[0] + (P[1] - 212) * 66 / 228, 212) + label(241, 211, D('trueOffset'), { max: 115 });
  if (D('travel')) s += pointer(92, 168, 119, 194) + label(84, 160, D('travel'), { anchor: 'middle', max: 118, grow: 'up' });
  if (D('angle')) s += arc(A, 46, 0, -47.6) + pointer(48, 372, A[0] + 44, A[1] - 12) + label(10, 390, D('angle'), { max: 150 });
  if (D('rollAngle')) s += arc(P, 40, -41.3, -73.9) + pointer(214, 340, ...pol(P, -54, 40)) + label(200, 360, D('rollAngle'), { max: 152 });
  return [H, s + foot(H)];
};
GEN['elbow-odd'] = D => {
  const O = [36, 292], R = 166, ro = 34, an = 55, H = 398, P = (a, r) => pol(O, -a, r), pt = (a, r) => P(a, r).map(n).join(' ');
  const band_ = (a1, a2) => `M${pt(a1, R - ro)}L${pt(a1, R + ro)}A${R + ro} ${R + ro} 0 0 0 ${pt(a2, R + ro)}L${pt(a2, R - ro)}A${R - ro} ${R - ro} 0 0 1 ${pt(a1, R - ro)}Z`;
  let s = path(band_(an, 90), { w: 2, stroke: MUTED, dash: '7 5' }) + path(band_(0, an), { fill: FILL });
  s += path(`M${pt(0, R)}A${R} ${R} 0 0 0 ${pt(an, R)}`, { w: 2, dash: '16 4 5 4' });
  s += path(`M${pt(0, R - ro)}A${R - ro} ${R - ro} 0 0 0 ${pt(an, R - ro)}`, { stroke: ACC, w: 4 }) + path(`M${pt(0, R + ro)}A${R + ro} ${R + ro} 0 0 0 ${pt(an, R + ro)}`, { stroke: ACC, w: 4 });
  s += line(...O, ...P(an, R + ro + 16), { w: 2, dash: '16 4 5 4' }) + cl(...O, O[0] + R + ro + 10, O[1]) + circle(...O, 4, { fill: INK });
  const t = R * Math.tan(rad(an / 2)), X = [O[0] + R, O[1] - t];
  s += line(O[0] + R, O[1], ...X, { w: 2, stroke: MUTED }) + line(...X, ...P(an, R), { w: 2, stroke: MUTED }) + circle(...X, 3.5, { fill: INK, w: 2 });
  if (D('takeoff')) { const x = 270; s += ext(X[0] + 6, X[1], x + 6, X[1]) + ext(O[0] + R + ro + 4, O[1], x + 6, O[1]) + dimV(x, X[1], O[1], D('takeoff')); }
  s += text(...P(an, R + ro + 22), 'Cut', { anchor: 'middle' });
  const L = (y, k, a, r) => D(k) ? leader(222, y, ...P(a, r), '', { lab: D(k) }) : '';
  s += L(38, 'throat', 47, R - ro) + L(74, 'centre', 40, R) + L(110, 'back', 34, R + ro + 2);
  if (D('angle')) s += arc(O, 52, 0, -an) + label(O[0] + 56, O[1] - 30, D('angle'), { max: 74, grow: 'mid' });
  const y = O[1] + 40;
  if (D('od')) s += ext(O[0] + R - ro, O[1] + 4, O[0] + R - ro, y + 6) + ext(O[0] + R + ro, O[1] + 4, O[0] + R + ro, y + 6) + dimH(O[0] + R - ro, O[0] + R + ro, y, D('od'));
  if (D('radius')) s += cl(...O, O[0], y + 44) + ext(O[0] + R, y + 4, O[0] + R, y + 44) + (D('od') ? '' : ext(O[0] + R, O[1] + 4, O[0] + R, y + 4)) + dimH(O[0], O[0] + R, y + 38, D('radius'));
  return [H, s + foot(H)];
};
GEN['slope'] = D => {
  const a = [14, 82], b = [230, 142], H = 248, d = `M${a.join(' ')}L${b.join(' ')}`;
  let s = tubes([d], 14) + path(d, { w: 2, dash: '16 4 5 4' });
  for (const p of [a, b]) s += line(...pol(p, 105.5, 15), ...pol(p, -74.5, 15));
  s += cl(a[0], a[1], 252, a[1]) + ext(a[0], a[1] - 20, a[0], 34) + ext(b[0], a[1] - 4, b[0], 34) + ext(b[0] + 10, b[1], 256, b[1]);
  s += dimH(a[0], b[0], 40, D('run')) + dimV(250, a[1], b[1], D('drop'));
  const ang = D('degrees') || D('angle'), t = 15.5;
  if (ang) s += arc(a, 150, 0, t);
  if (ang) s += pointer(150, 170, ...pol(a, 9, 150)) + label(148, 188, ang, { anchor: 'middle', max: 160 });
  s += line(40, 128, 84, 140, { w: 3 }) + arrow(94, 142.8, t, INK) + text(34, 162, 'Fall');
  const rows = ['inPerFt', 'percent'].map(k => D(k)).filter(Boolean);
  rows.forEach((l, i) => { s += label(i ? 190 : 8, 216, l); });
  return [H, s + foot(H)];
};

// ---------- public ----------
const NAMES = {
  'thd-90': 'Threaded 90 degree elbow', 'thd-45': 'Threaded 45 degree elbow', 'thd-tee': 'Threaded tee', 'thd-coupling': 'Threaded coupling', 'thd-union': 'Threaded union', 'thd-reducer': 'Threaded reducing coupling', 'thd-street90': 'Threaded 90 degree street elbow',
  'bw-90lr': 'Butt weld long radius 90 degree elbow', 'bw-90sr': 'Butt weld short radius 90 degree elbow', 'bw-45': 'Butt weld 45 degree elbow', 'bw-tee': 'Butt weld tee', 'bw-redtee': 'Butt weld reducing tee', 'bw-conc': 'Butt weld concentric reducer', 'bw-ecc': 'Butt weld eccentric reducer', 'bw-cap': 'Butt weld cap',
  'sw-90': 'Socket weld 90 degree elbow', 'sw-45': 'Socket weld 45 degree elbow', 'sw-tee': 'Socket weld tee', 'sw-coupling': 'Socket weld coupling', 'sw-union': 'Socket weld union', 'sw-reducer': 'Socket weld reducing coupling',
  'fl-wn': 'Weld neck flange', 'fl-so': 'Slip-on flange', 'fl-thd': 'Threaded flange', 'fl-sw': 'Socket weld flange', 'fl-blind': 'Blind flange', 'fl-bolts': 'Flange bolt holes, stud and nut',
  'offset-simple': 'Simple offset', 'offset-rolling': 'Rolling offset', 'elbow-odd': 'Odd-angle elbow cut from a 90', slope: 'Pipe slope',
};
export const DRAWINGS = Object.keys(NAMES);

const CALC = new Set(['offset-simple', 'offset-rolling', 'elbow-odd', 'slope']);
const defFmt = v => String(v);

/** dims omitted: every letter is shown without a value. row omitted: letters only. */
export function drawFitting(drawingId, dims, row, fmt = defFmt) {
  const gen = GEN[drawingId], title = NAMES[drawingId];
  if (!gen) return svg(60, 'Drawing not available', text(VW / 2, 36, 'Drawing not available', { anchor: 'middle' }));
  const by = dims && new Map(dims.map(d => [d.key, d]));
  const word = k => CALC.has(drawingId) ? WORDS[k] || k : k;
  const D = k => {
    if (by && !by.has(k)) return null;
    if (!by && /^(OD2|ODS|G|gap|M|B|J|L|W)$/.test(k) && !(ALLKEYS[drawingId] || []).includes(k)) return null;
    if (!row) return { k: word(k), v: null };
    const v = row[k];
    return { k: word(k), v: v == null || (typeof v === 'number' && !isFinite(v)) || v === '' ? '—' : fmt(v, by ? by.get(k).unit : 'in') };
  };
  D.k = k => (!by || by.has(k)) ? { k: word(k), v: null } : null;   // repeat of a letter, no value
  const [h, body] = gen(D, row);
  return svg(h, title, body);
}
const ALLKEYS = {
  'thd-90': ['A', 'H', 'E'], 'thd-45': ['C', 'H', 'E'], 'thd-tee': ['A', 'H', 'E'], 'thd-coupling': ['W', 'H', 'E'], 'thd-union': ['L', 'H', 'E'], 'thd-reducer': ['L', 'H', 'E'], 'thd-street90': ['A', 'J', 'H', 'E'],
  'bw-90lr': ['A', 'OD'], 'bw-90sr': ['A', 'OD'], 'bw-45': ['B', 'OD'], 'bw-tee': ['C', 'M', 'OD'], 'bw-redtee': ['C', 'M', 'OD'], 'bw-conc': ['H', 'OD', 'OD2'], 'bw-ecc': ['H', 'OD', 'OD2'], 'bw-cap': ['E', 'OD'],
  'sw-90': ['A', 'J', 'B', 'D'], 'sw-45': ['A', 'J', 'B', 'D'], 'sw-tee': ['A', 'J', 'B', 'D'], 'sw-coupling': ['E', 'J', 'B', 'D'], 'sw-union': ['E', 'J', 'B', 'D'], 'sw-reducer': ['E', 'J', 'B', 'D'],
  'fl-wn': ['O', 'T', 'K', 'Y', 'R'], 'fl-so': ['O', 'T', 'K', 'Y', 'R'], 'fl-thd': ['O', 'T', 'K', 'Y', 'R'], 'fl-sw': ['O', 'T', 'K', 'Y', 'R'], 'fl-blind': ['O', 'T', 'K', 'R'], 'fl-bolts': ['O', 'K', 'N', 'HD', 'BD', 'SL', 'WR'],
  'offset-simple': ['set', 'run', 'travel', 'angle'], 'offset-rolling': ['rise', 'roll', 'trueOffset', 'run', 'travel', 'angle', 'rollAngle'], 'elbow-odd': ['angle', 'radius', 'od', 'takeoff', 'back', 'centre', 'throat'], slope: ['run', 'drop', 'degrees', 'percent', 'inPerFt'],
};
/** keys each drawing can show, so the UI can tell which dims need a table row only */
export const DRAWING_KEYS = ALLKEYS;

// ---------- pipe section, to scale ----------
const okPipe = p => p && isNum(p.od) && isNum(p.wall) && p.od > 0 && p.wall > 0 && p.wall * 2 < p.od;
// Edges are exact: the ring fill runs from ID to OD and the outline is drawn INSIDE the wall, never outside it.
function ring(x, y, od, wall, k) {
  const ro = od / 2 * k, ri = (od / 2 - wall) * k, w = ro - ri, f = v => +v.toFixed(3);
  const c = r => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
  const fillR = (r1, r2, c1) => `<path d="${c(r1)}${c(r2)}" fill="${c1}" fill-rule="evenodd" stroke="none"/>`;
  if (w < 4) return fillR(ro, ri, INK);
  const e = Math.min(2.5, w * .22);
  return fillR(ro, ri, INK) + fillR(ro - e, ri + e, FILL2);
}
// all callouts for one pipe whose bottom sits on yb, centred at x, inside columns x0..x1.
// A pipe too small to see its bore also gets an enlarged view, clearly marked, for the wall callout.
const TINY = 24, BIG = 78;                         // px: tiny OD limit, size of the enlarged view
const tiny = (p, k) => p.od * k < TINY;
function sectionCallouts(p, fmt, k, x, yb, x0, x1) {
  const f = v => fmt(v, 'in'), id = p.od - 2 * p.wall, small = tiny(p, k), st = { w: 2, stroke: ACC };
  const y = yb - p.od / 2 * k, ro = p.od / 2 * k, ri = (p.od / 2 - p.wall) * k;
  const mid = x; if (small) x = Math.max(x0 + 36, x - 60);   // leaves room for the numbers beside the tiny pipe
  let s = ring(x, y, p.od, p.wall, k), cx = x, cy = y, co = ro, ci = ri;
  if (small) {
    const kb = BIG / p.od; cy = yb - ro * 2 - 48 - BIG / 2; cx = mid - 14; co = BIG / 2; ci = (p.od / 2 - p.wall) * kb;
    s += ring(cx, cy, p.od, p.wall, kb) + text(mid, cy + BIG / 2 + 21, `Enlarged ${Math.round(kb / k)}\u00d7`, { anchor: 'middle', size: 15, fill: MUTED });
  } else {
    const e = ro + 8, o = { w: 2, stroke: MUTED, dash: ro > 40 ? '16 4 5 4' : '5 3' };
    s += line(x - e, y, x + e, y, o) + line(x, y - e, x, y + e, o);
  }
  const bar = (r, yy, k1, v) => {
    const from = small ? yb + 4 : y + 2;
    return ext(x - r, from, x - r, yy + 6) + ext(x + r, from, x + r, yy + 6) + dimLine([x - r, yy], [x + r, yy], { outside: 2 * r < 34, tail: 24 }) + (small ? label(x + r + 32, yy + 6, { k: k1, v }) : label(x, yy - 9, { k: k1, v }, { anchor: 'middle' }));
  };
  s += bar(ri, yb + 36, 'ID', f(id)) + bar(ro, yb + 74, 'OD', f(p.od));
  // wall: one arrow on the outer face, one on the inner face
  const a = -52, tip = pol([cx, cy], a, co), inn = pol([cx, cy], a, ci), ly = cy - co - 26, tx = tip[0] + (tip[1] - ly) / Math.tan(rad(-a));
  s += line(...pol(tip, a, 6), tx, ly, st) + arrow(...tip, a + 180) + line(...inn, ...tip, st);
  if (ci > 14) s += line(...pol(inn, a, -6), ...pol(inn, a, -Math.min(24, ci)), st) + arrow(...inn, a);
  const v = f(p.wall), w = width(`Wall ${v}`);
  return s + label(Math.max(x0 + 4 + w / 2, Math.min(tx, x1 - 4 - w / 2)), ly - 6, { k: 'Wall', v }, { anchor: 'middle' });
}
const badPipe = (h, x) => text(x, h, 'No size', { anchor: 'middle', fill: MUTED });

export function drawPipeSection(p, fmt = defFmt, scalePxPerIn) {
  if (!okPipe(p)) return svg(80, 'Pipe section not available', text(VW / 2, 46, 'Pipe section not available', { anchor: 'middle' }));
  const k = isNum(scalePxPerIn) && scalePxPerIn > 0 ? Math.min(scalePxPerIn, 250 / p.od) : 236 / p.od;
  const R = p.od / 2 * k, yb = 78 + 2 * R + (tiny(p, k) ? BIG + 48 : 0), H = yb + 112, x = VW / 2;
  let s = p.label ? text(VW / 2, 24, p.label, { anchor: 'middle', size: 19, weight: 800 }) : '';
  s += sectionCallouts(p, fmt, k, x, yb, 4, VW - 4) + foot(H, 'Drawn to scale');
  return svg(H, `Pipe cross-section${p.label ? ', ' + p.label : ''}, to scale`, s);
}
export function drawCompare(a, b, fmt = defFmt) {
  const A = okPipe(a), B = okPipe(b);
  if (!A && !B) return svg(80, 'Pipe comparison not available', text(VW / 2, 46, 'Pipe comparison not available', { anchor: 'middle' }));
  const k = 150 / Math.max(A ? a.od : 0, B ? b.od : 0), split = t => { const c = width(t, 17) > 168 ? t.lastIndexOf(' ', 16) : -1; return c > 0 ? [t.slice(0, c), t.slice(c + 1)] : [t]; },
    two = [a, b].some(p => p && p.label && split(p.label).length > 1), yb = (two ? 98 : 80) + 150, H = yb + 114;   // both rest on one line
  let s = line(180, 8, 180, H - 32, { w: 2, stroke: MUTED });
  [[a, A, 90, 0, 178], [b, B, 270, 182, 360]].forEach(([p, ok, x, x0, x1]) => {
    if (p && p.label) {
      split(p.label).forEach((t, i) => { s += text(x, 22 + i * 19, t, { anchor: 'middle', size: 17, weight: 800 }); });
    }
    if (!ok) { s += badPipe(yb - 60, x); return; }
    s += sectionCallouts(p, fmt, k, x, yb, x0, x1);
  });
  return svg(H, `Pipe comparison at one scale: ${(a && a.label) || 'first'} and ${(b && b.label) || 'second'}`, s + foot(H, A && B ? 'Both drawn to one scale' : 'Drawn to scale'));
}
