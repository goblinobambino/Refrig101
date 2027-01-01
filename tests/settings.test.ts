import {beforeEach, expect, test} from 'vitest';
import {freshDb} from './db';
import {cleanSetting, getSettings, loadSettings} from '../src/ui/settings';
import {parse} from '../src/ui/router';

let d: Awaited<ReturnType<typeof freshDb>>; beforeEach(async () => { d = await freshDb(); });
const put = (o: Record<string, string>) => { for (const [k, v] of Object.entries(o)) d.exec(`INSERT OR REPLACE INTO setting(key,value) VALUES('${k}','${v}')`); };

test('a bad stored setting is dropped and the good ones beside it are kept', async () => {
  put({units: '"mm"'}); await loadSettings(); const before = getSettings(); expect(before.units).toBe('mm');
  put({size: '"99"', sch: '"zz"', press: '"x"', temp: '"q"', theme: '7', cmp: '{}', cls: '{"150":5}', calc: '{"offset":5,"r717":{"a":"5","b":6}}', elev: '"abc"', nonsense: '1', constructor: '1'}); d.exec("INSERT OR REPLACE INTO setting(key,value) VALUES('broken','{')");
  await loadSettings(); expect(getSettings()).toEqual({...before, calc: {r717: {a: '5'}}});
});
test('every kind of setting: good values pass unchanged, bad ones are undefined', () => {
  for (const [k, v] of [['size', '2'], ['sch', '80'], ['units', 'frac'], ['press', 'kPa'], ['temp', 'C'], ['theme', 'dark'], ['elev', 3500], ['elev', null], ['cmp', null], ['cmp', {size: '2', sch: '40'}], ['cls', {}], ['calc', {offset: {set: '10"'}}]] as const) expect(cleanSetting(k as string, v), `${k} ${JSON.stringify(v)}`).toEqual(v);
  for (const [k, v] of [['size', 2], ['size', '2.1'], ['sch', null], ['units', 'evil'], ['elev', NaN], ['elev', 1e9], ['elev', '5'], ['cmp', {}], ['cmp', {size: '2', sch: 'zz'}], ['cmp', []], ['cls', []], ['calc', 'x'], ['nope', 1], ['toString', 1], ['__proto__', {}]] as const) expect(cleanSetting(k as string, v), `${k} ${JSON.stringify(v)}`).toBeUndefined();
});
test('a cut-off link is read as it stands and never throws', () => {
  expect(parse('#/e/100%').path).toEqual(['e', '100%']); expect(parse('#/e/a%20b').path).toEqual(['e', 'a b']); expect(parse('#/search?q=100%').q.get('q')).toBe('100%');
});
