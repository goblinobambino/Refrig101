/** Plain words for directions and for what is still wrong. Pure. */
import type {Split} from '../../domain/iso/edit';
import {armsAt, pieceOf} from '../../domain/iso/engine';
import type {Iso, Problem, V3, Worked} from '../../domain/iso/types';
/** North, then clockwise seen from above. */
const ROUND = ['North', 'East', 'South', 'West'];
/** "North, up, 3 squares". `north` is how the drawing's north arrow is turned. */
export function direction([x, y, z]: V3, north: Iso['north']): string {
  const at = (i: number) => ROUND[(i - north + 4) % 4], w = [y > 0 ? at(0) : y < 0 ? at(2) : '', x > 0 ? at(1) : x < 0 ? at(3) : ''].filter(Boolean).sort((a, b) => ROUND.indexOf(a) % 2 - ROUND.indexOf(b) % 2); if (z) w.push(z > 0 ? 'up' : 'down');
  const s = w.join(', ').toLowerCase(); return s && s[0].toUpperCase() + s.slice(1);
}
const n = (v: number, one: string, more: string) => `${v} ${v === 1 ? one : more}`;
export const unmeasured = (iso: Iso) => iso.runs.filter(r => !r.length.trim() && !r.direct); // fitting to fitting is worked out, not measured
/** "Run 2", or "Run 2, part 1 of 3" where one pipe passes branch outlets and is measured in parts. Null where there is no pipe to cut. */
export function runName(w: Worked, id: string): string | null { const p = pieceOf(w, id), i = p?.runs?.indexOf(id) ?? -1; return p ? `Run ${p.mark}${p.runs && p.runs.length > 1 && i >= 0 ? `, part ${i + 1} of ${p.runs.length}` : ''}` : null; }
/** Where the length of this run has to be measured to, when an end is not a plain corner. For reading before the length is typed. */
export function measureTo(iso: Iso, w: Worked, id: string): string[] {
  const p = pieceOf(w, id), r = iso.runs.find(x => x.id === id); if (!p || !r) return []; const all = p.warnings.filter(t => /the length is (measured|taken) to/i.test(t)); if (!p.runs || p.runs.length < 2) return all;
  const names = [r.a, r.b].filter(n => armsAt(iso, n).filter(a => p.runs!.includes(a.run.id)).length < 2).map(n => (w.fitted.get(n)?.name ?? '').toLowerCase()), kinds = ['reducer', 'coupling', 'straight joint', 'union', 'flange', 'cap']; // one pipe in several parts: only what is at the ends of this part
  return all.filter(t => kinds.some(k => t.toLowerCase().includes(k) && names.some(n => n.includes(k))));
}
const ENDS: Record<string, string> = {up: 'top', down: 'bottom'};
/** Asks for one distance in a run that has become two. Says which end to measure from by where it is and what is there, because both ends are often the same elbow. */
export function splitQuestion(iso: Iso, w: Worked, s: Split): string {
  const r = iso.runs.find(x => x.id === s.runs[0])!, q = iso.runs.find(x => x.id === s.runs[1])!, from = r.a === s.node ? r.b : r.a, to = q.a === s.node ? q.b : q.a, at = (id: string) => iso.nodes.find(n => n.id === id)!, low = (t: string) => t && t[0].toLowerCase() + t.slice(1), /* short, so the keys below stay in sight */ name = (id: string) => low((w.fitted.get(id)?.name ?? '').split(',')[0]);
  const a = at(from), b = at(to), where = direction(a.at.map((v, i) => v - b.at[i]) as V3, iso.north).toLowerCase().split(', ').map(x => ENDS[x] ?? x).join(' '), what = [name(from), a.tag].filter(Boolean).join(', ');
  return `How far from the ${where} end${what ? ` (${what})` : ''} to the middle of the ${name(s.node) || 'new point'}?`;
}
export type Trouble = {problems: Problem[]; missing: number; short: string};
/** The one line that is always on screen. Missing lengths are counted apart, because they are the usual thing to go and measure. */
export function trouble(iso: Iso, w: Worked): Trouble {
  const missing = unmeasured(iso), rest = w.problems.filter(p => !/no length yet\.$/.test(p.text));
  const problems: Problem[] = [...missing.map((r): Problem => ({level: 'stop', text: `${runName(w, r.id) ?? 'This run'} has no length.`, run: r.id})), ...rest];
  const short = [missing.length && n(missing.length, 'length missing', 'lengths missing'), rest.length && (missing.length ? `${rest.length} more` : n(rest.length, 'thing to check', 'things to check'))].filter(Boolean).join(', ');
  return {problems, missing: missing.length, short: short || (iso.runs.length ? 'No problems found' : 'Nothing drawn yet')};
}
/** "3 down the page" is no use on site, so a sketch line is read out in squares. */
export const squares = (dx: number, dy: number) => [dx && `${Math.abs(dx)} across`, dy && `${Math.abs(dy)} ${dy < 0 ? 'up' : 'down'}`].filter(Boolean).join(', ') || 'Not moved';
