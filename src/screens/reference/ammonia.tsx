import {Btn, Callout, Confirm, NumField, Page, Section, Seg, useUi, type Fig} from '../../ui/kit';
import {press, temp, tempAlt, tempDiff} from '../../ui/format';
import {clearCalc, set, setCalc, useSettings} from '../../ui/settings';
import {calc, isRefusal, type Refusal} from '../../domain/engine';
import {R717} from '../../data/tables';
import {packReading, readReading, readingIn} from '../../domain/calculators';
import {SaveBar, TrackView, Verify} from '../shared';
import {Figs, Gaps} from './parts';

const SAT = R717.sat, ID = 'r717', LOW = SAT[0].tF, HIGH = SAT[SAT.length - 1].tF;
const gauge = (u: 'psig' | 'kPa') => u === 'kPa' ? 'kPa gauge' : 'psig';
/** "-2.5 psig (5.2 inHg vac)" as its two parts, so the reading stays on one line. */
const gaugeParts = (psig: number) => { const [g, vac = ''] = press(psig).split(' ('); return [g, vac.replace(')', '')]; };

/** One pressure or temperature input. It remembers the unit it was typed in, so changing the display unit converts it. */
function Reading({k, label, kind}: {k: string; label: string; kind: 'press' | 'temp'}) {
  const s = useSettings(), r = readReading(s.calc[ID]?.[k], kind), unit = kind === 'press' ? s.press : s.temp, word = (u: string) => u === 'kPa' || u === 'psig' ? gauge(u) : `°${u}`;
  return <><NumField label={label} kind="num" value={r ? readingIn(r, unit) : ''} unit={word(unit)} onChange={v => setCalc(ID, k, packReading(v, unit))} />{r && r.unit !== unit && <p className="small muted">You typed {r.typed} {word(r.unit)}. The answer uses that exact figure.</p>}</>;
}
const Answer = ({r, rows, warning}: {r: Refusal | null; rows?: Fig[]; warning?: string}) => <div aria-live="polite">{r ? <Callout kind="warn"><p>{r.error}</p></Callout> : <><Figs rows={rows!} />{warning && <Callout kind="warn"><p>{warning}</p></Callout>}</>}</div>;

function Elevation() {
  const {elev} = useSettings(), ui = useUi();
  return <NumField label="Site elevation" kind="num" value={elev == null ? '' : String(elev)} unit="ft above sea level" placeholder="Tap to enter" side={elev == null ? '' : `ft · ${Math.round(elev * .3048)} m`} onChange={v => { if (v === '') return; const n = +v; if (!(n >= -1000 && n <= 15000)) return ui.toast('Enter an elevation between -1000 and 15000 ft.'); set({elev: n}); }} />;
}
const Settled = () => <><Section title="Has the ammonia table been checked?"><p className="small">The table is calculated from a published equation for pure ammonia, then compared with published values under <a href="#/checks">Calculator checks</a>.</p><Verify blockId="r717.values" /></Section>
  <Confirm items={[...R717.confirm, 'This page assumes your gauge reads zero in open air at the elevation set above. A gauge zeroed at sea level reads differently.']} /><Gaps items={R717.gaps} /></>;

export function AmmoniaPage() {
  const s = useSettings(), elev = s.elev, v = (k: string, kind: 'press' | 'temp') => readReading(s.calc[ID]?.[k], kind)?.base ?? null;
  if (elev == null) return <Page title="R-717 ammonia" sub="Pressure, temperature, superheat and subcooling" up="#/"><TrackView refId="entry:r717" />
    <Callout kind="confirm" title="Set the site elevation first"><p>A gauge reads against the local air, and the air is thinner higher up. At Calgary, a sea-level chart reads about 2 °F (1 °C) too warm at 25 psig, 4 to 5 °F (2.5 °C) at 0 psig, and more in a vacuum.</p><p>Calgary is about 3,500 ft. Edmonton is about 2,200 ft.</p></Callout>
    <Elevation /><SaveBar refId="entry:r717" title="R-717 ammonia" /><Settled /></Page>;
  const air = calc.atmPsia(elev), t = v('t', 'temp'), p = v('p', 'press');
  const pressureAt = (f: number): Answered => { const r = calc.satPress(f, SAT); return isRefusal(r) ? {r} : {r: null, rows: [{label: 'Saturation pressure', text: gaugeParts(r - air)[0], text2: [gaugeParts(r - air)[1], `${r.toFixed(2)} psia`].filter(Boolean).join(' · '), key_: true}]}; };
  const temperatureAt = (g: number): Answered => { const abs = calc.psigToPsia(g, elev) as number | Refusal, r = isRefusal(abs) ? abs : calc.satTemp(abs, SAT); return isRefusal(r) ? {r} : {r: null, rows: [{label: 'Saturation temperature', text: temp(r), text2: tempAlt(r), key_: true}]}; };
  const heat = (kind: 'superheat' | 'subcooling', pk: string, lk: string): Answered | null => { const psig = v(pk, 'press'), lineF = v(lk, 'temp'); if (psig == null || lineF == null) return null;
    const r = kind === 'superheat' ? calc.superheat({psig, lineF, elevFt: elev}, SAT) : calc.subcooling({psig, lineF, elevFt: elev}, SAT); if (isRefusal(r)) return {r};
    return {r: null, warning: r.warning, rows: [{label: kind === 'superheat' ? 'Superheat' : 'Subcooling', text: tempDiff('superheat' in r ? r.superheat : r.subcooling), key_: true}, {label: 'Saturation temperature', text: temp(r.satF), text2: tempAlt(r.satF)}]}; };
  const sh = heat('superheat', 'sp', 'sl'), sc = heat('subcooling', 'lp', 'll');
  return <Page title="R-717 ammonia" sub="Pressure, temperature, superheat and subcooling" up="#/">
    <TrackView refId="entry:r717" />
    <Elevation /><p className="small muted">Air pressure there is about {air.toFixed(2)} psia ({calc.psiToKpa(air).toFixed(1)} kPa absolute).</p>
    <Seg label="Pressure units" value={s.press} options={[['psig', 'psig'], ['kPa', 'kPa gauge']]} onPick={press => set({press})} />
    <Seg label="Temperature units" value={s.temp} options={[['F', '°F'], ['C', '°C']]} onPick={temp => set({temp})} />
    <Section title="Pressure from temperature"><Reading k="t" label="Temperature" kind="temp" />{t != null && <Answer {...pressureAt(t)} />}</Section>
    <Section title="Temperature from pressure"><Reading k="p" label="Gauge pressure" kind="press" />{p != null && <Answer {...temperatureAt(p)} />}</Section>
    <Section title="Superheat"><Reading k="sp" label="Suction pressure" kind="press" /><Reading k="sl" label="Suction line temperature" kind="temp" />{sh && <Answer {...sh} />}</Section>
    <Section title="Subcooling"><Reading k="lp" label="Liquid line pressure" kind="press" /><Reading k="ll" label="Liquid line temperature" kind="temp" />{sc && <Answer {...sc} />}</Section>
    <Btn onClick={() => clearCalc(ID)}>Clear all</Btn>
    <SaveBar refId="entry:r717" title="R-717 ammonia" />
    <Section title="Saturation chart"><p className="small muted">Gauge pressure at {elev} ft.</p><Chart air={air} unit={s.temp} /></Section>
    <Settled />
  </Page>;
}
type Answered = {r: Refusal | null; rows?: Fig[]; warning?: string};

function Chart({air, unit}: {air: number; unit: 'F' | 'C'}) {
  const lo = unit === 'C' ? Math.ceil(calc.fToC(LOW) / 5) * 5 : Math.ceil(LOW / 5) * 5, hi = unit === 'C' ? calc.fToC(HIGH) : HIGH, steps: number[] = []; for (let x = lo; x <= hi; x += 5) steps.push(x);
  return <table className="grid"><thead><tr><th scope="col">°{unit}</th><th scope="col">°{unit === 'C' ? 'F' : 'C'}</th><th scope="col">Gauge</th></tr></thead><tbody>{steps.map(x => { const f = unit === 'C' ? calc.cToF(x) : x, p = calc.satPress(f, SAT), [g, vac] = isRefusal(p) ? ['—', ''] : gaugeParts(p - air);
    return <tr key={x}><td><b>{x}</b></td><td>{(unit === 'C' ? f : calc.fToC(f)).toFixed(1)}</td><td><b>{g}</b>{vac && <><br /><span className="small muted">{vac}</span></>}</td></tr>; })}</tbody></table>;
}
