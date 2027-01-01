/** Writes REPORT.md from the live data and the live calculators, so it cannot drift from what the app does. Run: npm run report */
import {test} from 'vitest'; import {writeFileSync} from 'node:fs';
import {EXAMPLES, checkExample} from '../src/domain/engine'; import {SETS, PIPE, R717} from '../src/data/tables';
test('report', () => {
  const ex = EXAMPLES.map((e: any) => ({e, r: checkExample(e) as any})), show = (v: any) => typeof v === 'number' ? String(+v.toFixed(4)) : v && typeof v === 'object' ? Object.entries(v).map(([k, x]) => `${k} ${typeof x === 'number' ? +x.toFixed(4) : x}`).join(', ') : String(v);
  const good = (r: any) => r.pass; if (ex.some(x => !good(x.r))) throw new Error('a worked example is wrong');
  const say = (v: any) => v == null || v?.error ? 'refuses to answer' : v, only = (a: any, want: any) => a && want && typeof a === 'object' && !a.error ? Object.fromEntries(Object.keys(want).map(k => [k, a[k]])) : a;
  const sets: [string, any][] = [['Pipe', PIPE], ['R-717 ammonia', R717], ['NPT threads', SETS.threads], ['Threaded fittings', SETS.threaded], ['Butt weld fittings', SETS.buttweld], ['Socket weld fittings', SETS.socketweld], ['Flanges', SETS.flanges], ['Pipe supports', SETS.supports], ['Thermal expansion', SETS.expansion]];
  const list = (k: string) => sets.filter(([, s]) => s[k]?.length).map(([n, s]) => `### ${n}\n${s[k].map((g: string) => `- ${g}`).join('\n')}`).join('\n\n');
  const cell = (s: any) => show(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  writeFileSync('REPORT.md', `# Checks, blanks and what to confirm

Made from the app's own data by \`npm run report\`. Nothing in the app is marked Verified until you check it yourself.

## Calculator worked examples: ${ex.filter(x => good(x.r)).length} of ${ex.length} correct
The expected answers were worked out separately from the app's code.

| Example | Expected | App gives |
|---|---|---|
${ex.map(({e, r}) => `| ${cell(e.name)} | ${cell(say(e.expected))} | ${cell(say(only(r.actual, e.expected)))} |`).join('\n')}

## Left blank or not certain
${list('gaps')}

## Confirm before relying on it
${list('confirm')}
`);
});
