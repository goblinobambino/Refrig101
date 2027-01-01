/** Plain words for directions and for what is still wrong. Pure. */
import type {Iso, Problem, V3, Worked} from '../../domain/iso/types';
/** North, then clockwise seen from above. */
const ROUND = ['North', 'East', 'South', 'West'];
/** "North, up, 3 squares". `north` is how the drawing's north arrow is turned. */
export function direction([x, y, z]: V3, north: Iso['north']): string {
  const at = (i: number) => ROUND[(i - north + 4) % 4], w = [y > 0 ? at(0) : y < 0 ? at(2) : '', x > 0 ? at(1) : x < 0 ? at(3) : ''].filter(Boolean).sort((a, b) => ROUND.indexOf(a) % 2 - ROUND.indexOf(b) % 2); if (z) w.push(z > 0 ? 'up' : 'down');
  const s = w.join(', ').toLowerCase(); return s && s[0].toUpperCase() + s.slice(1);
}
const n = (v: number, one: string, more: string) => `${v} ${v === 1 ? one : more}`;
export const unmeasured = (iso: Iso) => iso.runs.filter(r => !r.length.trim());
export type Trouble = {problems: Problem[]; missing: number; short: string};
/** The one line that is always on screen. Missing lengths are counted apart, because they are the usual thing to go and measure. */
export function trouble(iso: Iso, w: Worked): Trouble {
  const missing = unmeasured(iso), rest = w.problems.filter(p => !/no length yet\.$/.test(p.text)), mark = (id: string) => w.pieces.find(p => p.run === id)?.mark ?? '';
  const problems: Problem[] = [...missing.map((r): Problem => ({level: 'stop', text: `Run ${mark(r.id)} has no length.`, run: r.id})), ...rest];
  const short = [missing.length && n(missing.length, 'length missing', 'lengths missing'), rest.length && (missing.length ? `${rest.length} more` : n(rest.length, 'thing to check', 'things to check'))].filter(Boolean).join(', ');
  return {problems, missing: missing.length, short: short || (iso.runs.length ? 'No problems found' : 'Nothing drawn yet')};
}
/** "3 down the page" is no use on site, so a sketch line is read out in squares. */
export const squares = (dx: number, dy: number) => [dx && `${Math.abs(dx)} across`, dy && `${Math.abs(dy)} ${dy < 0 ? 'up' : 'down'}`].filter(Boolean).join(', ') || 'Not moved';
