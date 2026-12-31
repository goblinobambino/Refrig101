// Shared state, formatting and input controls.
import * as C from './calc.js';
import {DN, SIZES} from '../data/index.js';

const KEY = 'frostline.v1';
const START = {size:'2', sch:'40', units:'frac', press:'psig', theme:'auto', elev:null, favs:[], notes:{}, calc:{}, cmp:null};
let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
export const S = {...START, ...saved};
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; }
  catch { toast('Could not save. The phone may be out of storage.'); return false; }
}
export const backupJson = () => JSON.stringify({app:'frostline', format:1, saved:new Date().toISOString(), data:S}, null, 1);
export function restore(text) {
  let j; try { j = JSON.parse(text); } catch { return 'That file is not a Frostline backup.'; }
  if (j?.app !== 'frostline' || !j.data || typeof j.data !== 'object') return 'That file is not a Frostline backup.';
  const d = j.data, next = {...START};
  for (const k of Object.keys(START)) if (k in d && ((START[k] === null && k !== 'elev') || (k === 'elev' && (d[k] === null || Number.isFinite(d[k]))) || (typeof d[k] === typeof START[k] && Array.isArray(d[k]) === Array.isArray(START[k])))) next[k] = d[k];
  if (!SIZES.includes(next.size)) next.size = START.size;
  next.favs = next.favs.filter(f => typeof f === 'string');
  next.notes = Object.fromEntries(Object.entries(next.notes).filter(([, v]) => typeof v === 'string'));
  Object.assign(S, next); save(); return '';
}

export const $ = (q, r = document) => r.querySelector(q);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let tt; export function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }

const trim = (v, d) => v.toFixed(d).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
export const dec = v => trim(v, 3) + '"';
export const mm = v => trim(v * 25.4, 1) + ' mm';
export const frac = v => C.fmtFrac(v, 16);
/** One value as the user has chosen to see it. `fine` = wall-type dimension where 1/16 would mislead. */
export function fmt(v, unit = 'in', fine = false) {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  if (unit === 'in') return S.units === 'mm' ? mm(v) : S.units === 'dec' || fine ? dec(v) : frac(v);
  if (unit === 'lb') return trim(v, 2) + ' lb';
  if (unit === 'deg') return trim(v, 2) + '°';
  if (unit === 'tpi') return trim(v, 1) + ' TPI';
  return String(v);
}
/** Second line under a value: the exact figure, so a rounded fraction never hides it. */
export function sub(v, unit = 'in', fine = false) {
  if (v == null || unit !== 'in') return '';
  if (S.units === 'mm') return dec(v);
  if (S.units === 'dec' || fine) return mm(v);
  return dec(v) + ' · ' + mm(v);
}
export const vcell = (v, unit, fine) => `<td class="v">${esc(fmt(v, unit, fine))}${sub(v, unit, fine) ? `<small>${esc(sub(v, unit, fine))}</small>` : ''}</td>`;
export const len = v => S.units === 'mm' ? mm(v) : S.units === 'dec' ? dec(v) : v >= 12 ? C.fmtFtIn(v, 16) : frac(v);
export const atm = () => S.elev == null ? null : C.atmPsia(S.elev);
export function press(psig) { // gauge reading in chosen unit
  if (S.press === 'kPa') return trim(C.psiToKpa(psig), 0) + ' kPa';
  return psig < -0.05 ? `${trim(psig, 1)} psig (${trim(-psig * 2.03602, 1)} inHg vac)` : trim(psig, 1) + ' psig';
}

// ---- bottom sheet and pickers
let onClose = null, lastFocus = null;
export function sheet(html, bind) {
  const el = $('#sheet'); lastFocus = document.activeElement;
  el.innerHTML = `<div role="dialog" aria-modal="true">${html}</div>`; el.hidden = false; document.body.style.overflow = 'hidden';
  bind?.(el.firstChild); el.onclick = e => { if (e.target === el) closeSheet(); };
  el.querySelector('button,input,textarea')?.focus({preventScroll:true});
}
export function closeSheet() { const el = $('#sheet'); el.hidden = true; el.innerHTML = ''; document.body.style.overflow = ''; lastFocus?.focus?.({preventScroll:true}); const f = onClose; onClose = null; f?.(); }
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });

export function pickSize(cur, done, title = 'Pipe size') {
  sheet(`<h1>${title}</h1><div class="sizes">${SIZES.map(s => `<button data-s="${s}" aria-pressed="${s === cur}">${s}"</button>`).join('')}</div><button class="btn" data-x>Close</button>`,
    el => el.onclick = e => { const b = e.target.closest('button'); if (!b) return; closeSheet(); if (b.dataset.s) done(b.dataset.s); });
}

/** Glove keypad. kind: 'len' (feet, inches, fractions) or 'num' (signed decimal). */
export function keypad({label, kind, value, unit = ''}, done) {
  let t = value ?? '', fresh = true;
  const isLen = kind === 'len';
  const read = () => { if (t.trim() === '') return null; if (isLen) return C.parseLen(t); return /^-?(\d+\.?\d*|\.\d+)$/.test(t.trim()) ? +t : NaN; };
  const lcd = () => { const v = read(); const ok = v !== null && !Number.isNaN(v);
    return `${esc(t) || '&nbsp;'}<small>${t.trim() === '' ? 'Enter a value' : !ok ? 'Not a number yet' : isLen ? `${esc(C.fmtFtIn(v, 16))} · ${esc(dec(v))} · ${esc(mm(v))}` : esc(unit)}</small>`; };
  const F = ['1/16','1/8','3/16','1/4','5/16','3/8','7/16','1/2','9/16','5/8','11/16','3/4','13/16','7/8','15/16'];
  const keys = isLen
    ? ['7','8','9',"' ft",'4','5','6','- in','1','2','3','⌫','0','.','/','C']
    : ['7','8','9','⌫','4','5','6','C','1','2','3','±','0','.'];
  sheet(`<h2 style="margin-top:0">${esc(label)}</h2><div class="lcd" aria-live="polite">${lcd()}</div>
   <div class="pad">${keys.map(k => `<button data-k="${k}">${k}</button>`).join('')}${isLen ? '' : '<button class="ok" data-k="ok">Done</button>'}
   </div>${isLen ? `<div class="pad frs">${F.map(f => `<button class="fr" data-f="${f}">${f}</button>`).join('')}</div>
   <div class="pad end"><button data-k="x">Cancel</button><button data-k="mm">mm</button><button class="ok" data-k="ok">Done</button></div>` : ''}`,
  el => {
    el.onclick = e => {
      const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k, f = b.dataset.f;
      if (k === 'x') return closeSheet();
      if (k === 'ok') { const v = read(); if (Number.isNaN(v) || (v === null && t.trim() !== '')) return toast('That is not a complete number yet.'); closeSheet(); return done(t.trim()); }
      if (f) { if (fresh) t = ''; t = /\d$/.test(t) && !/\d+\/\d+$/.test(t) ? t + '-' + f : /\d+\/\d+"?$/.test(t) ? t.replace(/\d+\/\d+"?$/, f) : t + f; }
      else if (k === '⌫') t = t.slice(0, -1);
      else if (k === 'C') t = '';
      else if (k === '±') t = t.startsWith('-') ? t.slice(1) : '-' + t;
      else if (k === 'mm') t = t.replace(/\s*mm$/, '') + (t.endsWith('mm') ? '' : ' mm');
      else if (k === "' ft") t = t.includes("'") ? t : t + "' ";
      else if (k === '- in') t += '-';
      else t = (fresh ? '' : t) + k;
      fresh = false; $('.lcd', el).innerHTML = lcd();
    };
  });
}
