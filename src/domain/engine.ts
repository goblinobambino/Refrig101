/** Typed front door to the calculation and drawing engines carried over from version 1. */
import * as C from './calc.js'; import * as D from './draw.js'; import examples, {checkExample as chk} from './examples.js';
export type Refusal = {error: string}; type R<T> = T | Refusal; type N = number | null | undefined;
const c = C as any;
export const isRefusal = (x: unknown): x is Refusal => !!x && typeof x === 'object' && typeof (x as any).error === 'string';
export type SatRow = {tF: number; psia: number; rhoL: number; rhoV: number; hL: number; hV: number};
export const calc = c as {
  parseLen(s: string): number | null; fmtFrac(v: number, den?: number): string; fmtFtIn(v: number, den?: number): string;
  simpleOffset(i: {set?: N; run?: N; travel?: N; angle?: N}): R<{set: number; run: number; travel: number; angle: number}>;
  rollingOffset(i: {rise: N; roll: N; angle: N}): R<{trueOffset: number; travel: number; run: number; angle: number; rollAngle: number}>;
  oddElbow(i: {angle: N; radius: N; od: N}): R<{takeoff: number; back: number; centre: number; throat: number}>;
  takeoffThreaded(i: {centreToEnd: N; engagement: N}): R<number>; takeoffSocket(i: {centreToBottom: N; gap: N}): R<number>;
  cutLength(i: {centreToCentre: N; takeoffA: N; takeoffB: N; extra?: N}): R<{cut: number; deductions: number}>;
  slope(i: {run: N; inPerFt?: N; percent?: N; degrees?: N; drop?: N}): R<{run: number; drop: number; inPerFt: number; percent: number; degrees: number}>;
  expansion(i: {lengthFt: N; inPer100ftFrom: N; inPer100ftTo: N}): R<{change: number; direction: string}>;
  atmPsia(ft: number): number; psigToPsia(p: number, ft: number): number; psiToKpa(v: number): number; kpaToPsi(v: number): number; psigToInHgVac(v: number): number; fToC(v: number): number; cToF(v: number): number;
  satTemp(psia: number, t: SatRow[]): R<number>; satPress(tF: number, t: SatRow[]): R<number>;
  superheat(i: {psig: N; lineF: N; elevFt: N}, t: SatRow[]): R<{superheat: number; satF: number; psia: number; warning: string}>;
  subcooling(i: {psig: N; lineF: N; elevFt: N}, t: SatRow[]): R<{subcooling: number; satF: number; psia: number; warning: string}>;
  pipeWeight(i: {od: number; wall: number}): number; pipeVolume(i: {od: number; wall: number}): {id: number; ft3PerFt: number; galPerFt: number; litrePerM: number};
};
export type Dim = {key: string; label: string; unit: string};
type Fmt = (v: number, unit: string) => string;
export const draw = D as unknown as {drawFitting(id: string, dims: Dim[], row: Record<string, number | null | undefined>, fmt: Fmt): string; drawPipeSection(p: {od: number; wall: number; label: string}, fmt: Fmt): string; drawCompare(a: {od: number; wall: number; label: string}, b: {od: number; wall: number; label: string}, fmt: Fmt): string; DRAWINGS: string[]; DRAWING_KEYS: Record<string, string[]>};
export type Example = {calc: string; name: string; inputs: unknown; expected: any; tolerance: any; basis: string};
export const EXAMPLES = examples as unknown as Example[];
export const checkExample = chk as unknown as (e: Example) => {pass: boolean; actual: any};
