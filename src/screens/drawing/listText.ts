/** The cut list and material list in words, for the screen and for copying into a message. Pure. */
import type {Iso, Item, Piece, Worked} from '../../domain/iso/types';
export type Show = (inches: number) => {text: string; exact: string};
/** Every blank is explained, and every warning that belongs to a figure goes with it. */
export const pieceRow = (p: Piece, show: Show) => ({cut: p.cut == null ? null : show(p.cut).text, notes: [p.cut != null ? show(p.cut).exact : '', p.centre != null ? `${show(p.centre).text} centre to centre` : '', p.cut == null ? p.why || 'Not enough is known to work it out.' : '', ...p.warnings].filter(Boolean)});
export const itemRow = (i: Item, show: Show) => ({name: [i.size && i.size.split('x').map(s => s + '"').join(' × '), i.name].filter(Boolean).join(' '), qty: i.unit === 'in' ? show(i.qty).text : String(i.qty), note: i.incomplete ?? ''});
export function listText({title, job, iso, worked, trouble}: {title: string; job: string; iso: Iso; worked: Worked; trouble: string}, len: (v: number) => string): string {
  const show: Show = v => ({text: len(v), exact: ''}), head = [title, job, iso.title.line && `Line ${iso.title.line}`, iso.title.rev && `Rev ${iso.title.rev}`, iso.title.date].filter(Boolean).join(', ');
  return [head, worked.problems.length ? `Not finished: ${trouble}.` : '', '', 'CUT LIST', ...worked.pieces.flatMap(p => { const r = pieceRow(p, show); return [`${p.mark}. ${p.size}" ${/^\d/.test(p.sch) ? 'Sch ' : ''}${p.sch}: ${r.cut ? `cut ${r.cut}` : 'NO CUT LENGTH'}`, ...r.notes.map(n => `   ${n}`)]; }), '', 'MATERIALS', ...worked.items.flatMap(i => { const r = itemRow(i, show); return [`${r.qty} ${i.unit === 'in' ? 'of' : 'x'} ${r.name}`, ...(r.note ? [`   ${r.note}`] : [])]; }), '', 'Worked out from typed lengths. Measure before you cut.'].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
}
