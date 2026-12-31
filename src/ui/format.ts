/** How numbers are shown. Every screen uses these so units stay consistent. */
import {calc} from '../domain/engine'; import {getSettings} from './settings';
const trim = (v: number, d: number) => { const s = v.toFixed(d).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, ''); return s === '-0' ? '0' : s; };
export const dec = (v: number) => trim(v, 3) + '"'; export const mm = (v: number) => trim(v * 25.4, 1) + ' mm'; export const frac = (v: number) => calc.fmtFrac(v, 16);
/** `exact`: a size where rounding to 1/16 would mislead (wall, ID, socket bore). */
export function fmt(v: number | null | undefined, unit = 'in', exact = false): string {
  if (v == null || !Number.isFinite(v)) return '—'; const u = getSettings().units;
  if (unit === 'in') return u === 'mm' ? mm(v) : u === 'dec' || exact ? dec(v) : frac(v);
  if (unit === 'ft') return u === 'mm' ? trim(v * .3048, 1) + ' m' : trim(v, 1) + ' ft';
  if (unit === 'deg') return trim(v, 2) + '°'; if (unit === 'tpi') return trim(v, 1) + ' TPI'; if (unit === 'lb') return trim(v, 2) + ' lb'; return String(v);
}
/** The small second line: the exact figure, so rounding never hides it. */
export function second(v: number | null | undefined, unit = 'in', exact = false): string {
  if (v == null) return ''; const u = getSettings().units; if (unit === 'ft') return u === 'mm' ? trim(v, 1) + ' ft' : trim(v * .3048, 1) + ' m'; if (unit !== 'in') return '';
  return u === 'mm' ? dec(v) : u === 'dec' || exact ? mm(v) : `${dec(v)} · ${mm(v)}`;
}
/** Lengths of pipe: feet and inches once past a foot. */
export const len = (v: number) => { const u = getSettings().units; return u === 'mm' ? mm(v) : u === 'dec' ? dec(v) : Math.abs(v) >= 12 ? calc.fmtFtIn(v, 16) : frac(v); };
export const both = (v: number) => getSettings().units === 'mm' ? `${mm(v)} (${dec(v)})` : `${frac(v)} (${dec(v)})`;
export const press = (psig: number) => getSettings().press === 'kPa' ? `${trim(calc.psiToKpa(psig), 0)} kPag` : psig < -0.05 ? `${trim(psig, 1)} psig (${trim(calc.psigToInHgVac(psig), 1)} inHg vac)` : `${trim(psig, 1)} psig`;
export const temp = (f: number) => getSettings().temp === 'C' ? trim(calc.fToC(f), 1) + ' °C' : trim(f, 1) + ' °F';
export const tempAlt = (f: number) => getSettings().temp === 'C' ? trim(f, 1) + ' °F' : trim(calc.fToC(f), 1) + ' °C';
/** A temperature DIFFERENCE (superheat, subcooling). Never use temp() for these. */
export const tempDiff = (f: number) => getSettings().temp === 'C' ? trim(f / 1.8, 1) + ' °C' : trim(f, 1) + ' °F';
export const fileSize = (n: number) => n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${trim(n / 1e6, 1)} MB`;
