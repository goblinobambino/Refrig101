/** Reads a .zip piece by piece from disk, so a backup full of manuals is never in memory all at once. */
import {inflateSync} from 'fflate';
export type Entry = {name: string; size: number; read: () => Promise<Uint8Array>};
const bytes = async (b: Blob, from: number, to: number) => new Uint8Array(await b.slice(from, to).arrayBuffer());
const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
/** Throws if the file is cut short or is not a zip. Sizes come from the directory at the end, and reading an entry never yields more than its stated size. */
export async function openZip(file: Blob): Promise<Map<string, Entry>> {
  const tailAt = Math.max(0, file.size - 65557), tail = await bytes(file, tailAt, file.size), t = view(tail); let end = tail.length - 22; while (end >= 0 && t.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('zip: no directory');
  const count = t.getUint16(end + 10, true), size = t.getUint32(end + 12, true), at = t.getUint32(end + 16, true); if (at + size > tailAt + end) throw new Error('zip: directory out of place');
  const dir = await bytes(file, at, at + size), d = view(dir), out = new Map<string, Entry>(); let p = 0;
  for (let i = 0; i < count; i++) {
    if (d.getUint32(p, true) !== 0x02014b50) throw new Error('zip: bad directory');
    const method = d.getUint16(p + 10, true), packed = d.getUint32(p + 20, true), full = d.getUint32(p + 24, true), n = d.getUint16(p + 28, true), head = d.getUint32(p + 42, true), name = new TextDecoder().decode(dir.subarray(p + 46, p + 46 + n));
    if (out.has(name)) throw new Error('zip: same name twice');
    out.set(name, {name, size: full, read: async () => {
      const h = view(await bytes(file, head, head + 30)); if (h.getUint32(0, true) !== 0x04034b50) throw new Error('zip: bad entry');
      const from = head + 30 + h.getUint16(26, true) + h.getUint16(28, true), raw = await bytes(file, from, from + packed); if (raw.length !== packed) throw new Error('zip: cut short');
      if (method === 0) { if (packed !== full) throw new Error('zip: sizes differ'); return raw; } if (method !== 8) throw new Error('zip: unknown packing');
      const x = inflateSync(raw, {out: new Uint8Array(full)}); if (x.length !== full) throw new Error('zip: sizes differ'); return x; }});
    p += 46 + n + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
  }
  return out;
}
