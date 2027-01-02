// Frostline calculators. Pure maths: no DOM, no data tables.
//
// Units in and out: inches, feet only where the name says Ft, degrees, °F, psia unless the name says psig.
// Impossible or missing input returns { error: "plain words" }. Nothing here returns NaN or Infinity.
// A blank take-off (null) is an ERROR, never zero: tables use null for "not verified", and treating
// that as zero would cut the pipe long.

const RAD = Math.PI / 180;
const RANKINE = 459.67;            // °F -> °R, exact by definition
const PSI_KPA = 6.894757293;       // kPa per psi
const INHG_PSI = 0.49115408;       // psi per inch of mercury at 32 °F (3.386389 kPa)

const err = (error) => ({ error });
const isBlank = (v) => v === null || v === undefined || v === '';
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
export const isError = (r) => r !== null && typeof r === 'object' && typeof r.error === 'string';

/** Last line of defence: no result object leaves with a non-finite number in it. */
function out(r) {
  for (const v of Object.values(r)) {
    if (typeof v === 'number' && !Number.isFinite(v)) return err('Those numbers do not give a usable answer. Check the inputs.');
  }
  return r;
}
const outNum = (n) => (Number.isFinite(n) ? n : err('Those numbers do not give a usable answer. Check the inputs.'));

/** First problem found in a list of [value, name, rule], or null. rule: 'pos' > 0, 'nonneg' >= 0, 'any'. */
function check(list) {
  for (const [v, name, rule] of list) {
    if (isBlank(v)) return err(`Enter ${name}.`);
    if (isError(v)) return v;            // a refused earlier step: keep its own message
    if (!isNum(v)) return err(`${cap(name)} is not a number.`);
    if (rule === 'pos' && v <= 0) return err(`${cap(name)} must be more than zero.`);
    if (rule === 'nonneg' && v < 0) return err(`${cap(name)} cannot be negative.`);
  }
  return null;
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------------------------------------------------------------- lengths

const VULGAR = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };

/** The fractions on a tape. Anything else, such as 1/23, is a slip of the thumb. */
const TAPE = ['2', '4', '8', '16', '32', '64'];
/** "12" "12.5" "3/8" "1-3/8" "1 3/8" -> number, else null. No sign. */
function parseMixed(s) {
  let m;
  if (/^(\d+\.?\d*|\.\d+)$/.test(s)) return parseFloat(s);
  // A fraction has to be under 1: 11/2 is 1/2 or 1-1/2 with a slip in it, never 5-1/2.
  if ((m = /^(\d+)\s*\/\s*(\d+)$/.exec(s))) return TAPE.includes(m[2]) && +m[1] < +m[2] ? +m[1] / +m[2] : null;
  if ((m = /^(\d+)(?:\s*-\s*|\s+)(\d+)\s*\/\s*(\d+)$/.exec(s))) {
    return TAPE.includes(m[3]) && +m[2] < +m[3] ? +m[1] + +m[2] / +m[3] : null;
  }
  return null;
}

/** Typed length -> inches, or null if it cannot be read with certainty. */
export function parseLen(str) {
  if (typeof str === 'number') return Number.isFinite(str) ? str : null;
  if (typeof str !== 'string') return null;
  let s = str.trim().toLowerCase()
    .replace(/[½¼¾⅛⅜⅝⅞]/g, (c) => ` ${VULGAR[c]}`)
    .replace(/[‐‑‒–—−]/g, '-').replace(/⁄/g, '/')
    .replace(/[’‘′`]/g, "'").replace(/[”“″]/g, '"')
    .replace(/^([^']*'[^']*[^'\s])''$/, '$1"')   // two strokes are inches only after a feet mark: 3'' alone may be 3' tapped twice
    .replace(/\s+/g, ' ').trim();
  let sign = 1;
  if (s.startsWith('-')) { sign = -1; s = s.slice(1).trim(); }
  if (!s) return null;
  const done = (v) => (v === null || !Number.isFinite(v) ? null : v === 0 ? 0 : sign * v);

  let m = /^(\d+\.?\d*|\.\d+) ?(mm|cm|m)$/.exec(s);
  if (m) return done((parseFloat(m[1]) * { mm: 1, cm: 10, m: 1000 }[m[2]]) / 25.4);

  s = s.replace(/ ?(feet|foot|ft)\.?(?![a-z])/, "'").replace(/ ?(inches|inch|in)\.?$/, '"');
  let feet = 0;
  const q = s.indexOf("'");
  if (q >= 0) {
    if (s.slice(0, q).includes('/')) return null;   // 1/23' 6 is 1/2 and 3' 6 run together
    feet = parseMixed(s.slice(0, q).trim());
    if (feet === null) return null;
    s = s.slice(q + 1).trim();
    if (!s) return done(feet * 12);
    s = s.replace(/^- ?/, '');           // 3'-4 1/2"
  }
  if (s.endsWith('"')) s = s.slice(0, -1).trim();
  const inches = parseMixed(s);
  return inches === null || (q >= 0 && inches >= 12) ? null : done(feet * 12 + inches);   // 3'66 is 3'6 tapped twice
}

/** Nearest 1/den, whole count so carries (15.99 -> 16) happen before anything is printed. Halves round up in size. */
function toParts(inches, den) {
  const total = Math.round(Math.abs(inches) * den + 1e-7);
  let n = total % den, d = den;
  while (n && n % 2 === 0 && d % 2 === 0) { n /= 2; d /= 2; }
  return { neg: inches < 0 && total > 0, whole: Math.floor(total / den), frac: n ? `${n}/${d}` : '' };
}

/** 1.375 -> 1-3/8"   Not a number -> "—". */
export function fmtFrac(inches, den = 16) {
  if (!isNum(inches)) return '—';
  const { neg, whole, frac } = toParts(inches, den);
  return `${neg ? '-' : ''}${frac ? (whole ? `${whole}-${frac}` : frac) : whole}"`;
}

/** 40.5 -> 3'-4 1/2"   Under a foot keeps the 0'-. */
export function fmtFtIn(inches, den = 16) {
  if (!isNum(inches)) return '—';
  const { neg, whole, frac } = toParts(inches, den);
  const ft = Math.floor(whole / 12), rem = whole % 12;
  return `${neg ? '-' : ''}${ft}'-${frac ? `${rem} ${frac}` : rem}"`;
}

export const inToMm = (v) => v * 25.4;
export const mmToIn = (v) => v / 25.4;

// ---------------------------------------------------------------- offsets and elbows

/**
 * Two 45s (or any matching pair). angle = the fitting angle, 45 for a 45.
 * Give exactly two of set, run, travel, angle. All lengths centre to centre.
 * -> { set, run, travel, angle }
 */
export function simpleOffset({ set, run, travel, angle } = {}) {
  const given = [[set, 'the set', 'pos'], [run, 'the run', 'pos'], [travel, 'the travel', 'pos'], [angle, 'the angle', 'pos']]
    .filter(([v]) => !isBlank(v));
  const bad = check(given);
  if (bad) return bad;
  if (given.length !== 2) return err(given.length < 2 ? 'Enter any two of set, run, travel and angle.' : 'Enter only two of set, run, travel and angle. Clear the others.');

  if (!isBlank(angle)) {
    if (angle > 90) return err('The fitting angle must be 90° or less.');
    const sin = Math.sin(angle * RAD);
    const cos = angle === 90 ? 0 : Math.cos(angle * RAD);
    if (!isBlank(run)) {
      if (cos === 0) return err('With 90° fittings the run is zero, so run cannot be used to work it out. Enter the set.');
      travel = run / cos;
    } else if (!isBlank(set)) travel = set / sin;
    return out({ set: isBlank(set) ? travel * sin : set, run: isBlank(run) ? travel * cos : run, travel, angle });
  }
  if (isBlank(travel)) {
    travel = Math.hypot(set, run);
  } else if (isBlank(run)) {
    if (travel < set) return err('The travel cannot be shorter than the set.');
    run = Math.sqrt((travel - set) * (travel + set));
  } else {
    if (travel <= run) return err('The travel must be longer than the run.');
    set = Math.sqrt((travel - run) * (travel + run));
  }
  return out({ set, run, travel, angle: Math.atan2(set, run) / RAD });
}

/**
 * Give rise, roll and the fitting angle; or rise, roll and run to find the angle needed.
 * rollAngle = how far the fitting is turned up from level (0 = all roll, 90 = all rise).
 * rollFromVertical = the same position measured from straight up. The two add to 90.
 * -> { trueOffset, travel, run, angle, rollAngle, rollFromVertical }
 */
export function rollingOffset({ rise, roll, angle, run } = {}) {
  const bad = check([[rise, 'the rise', 'nonneg'], [roll, 'the roll', 'nonneg']]);
  if (bad) return bad;
  if (rise === 0 && roll === 0) return err('Rise and roll are both zero, so there is no offset.');
  if (isBlank(angle) && isBlank(run)) return err('Enter the fitting angle.');
  if (!isBlank(angle) && !isBlank(run)) return err('Enter the fitting angle or the run, not both.');
  const trueOffset = Math.hypot(rise, roll);
  const s = simpleOffset({ set: trueOffset, angle, run });
  if (isError(s)) return s;
  return out({ trueOffset, travel: s.travel, run: s.run, angle: s.angle, rollAngle: Math.atan2(rise, roll) / RAD, rollFromVertical: Math.atan2(roll, rise) / RAD });
}

/**
 * Odd-angle piece cut from a 90. radius = centreline bend radius (equals centre-to-end of the 90).
 * Arc lengths are measured along the elbow from one end to the cut line. No allowance for kerf or bevel.
 * -> { takeoff, back (outside, heel), centre, throat (inside) }
 */
export function oddElbow({ angle, radius, od } = {}) {
  const bad = check([[angle, 'the angle', 'pos'], [radius, 'the elbow radius', 'pos'], [od, 'the pipe outside diameter', 'pos']]);
  if (bad) return bad;
  if (angle > 90) return err('A 90° elbow can only be cut down to 90° or less.');
  if (radius <= od / 2) return err('The elbow radius must be more than half the outside diameter.');
  const a = angle * RAD;
  return out({
    takeoff: angle === 90 ? radius : radius * Math.tan(a / 2),
    back: (radius + od / 2) * a,
    centre: radius * a,
    throat: (radius - od / 2) * a,
  });
}

// ---------------------------------------------------------------- take-offs and cut length

/** Threaded: centre-to-end less thread engagement. -> number */
export function takeoffThreaded({ centreToEnd, engagement } = {}) {
  const bad = check([[centreToEnd, 'the centre-to-end', 'pos'], [engagement, 'the thread engagement', 'nonneg']]);
  if (bad) return bad;
  if (engagement >= centreToEnd) return err('The thread engagement is longer than the fitting centre-to-end. Check both numbers.');
  return outNum(centreToEnd - engagement);
}

/** Socket weld: centre to socket bottom plus the pull-back gap. -> number */
export function takeoffSocket({ centreToBottom, gap } = {}) {
  const bad = check([[centreToBottom, 'the centre to socket bottom', 'pos'], [gap, 'the gap (0 if none)', 'nonneg']]);
  return bad || outNum(centreToBottom + gap);
}

/** Butt weld: centre-to-end plus the whole root gap for that joint. -> number */
export function takeoffButt({ centreToEnd, rootGap } = {}) {
  const bad = check([[centreToEnd, 'the centre-to-end', 'pos'], [rootGap, 'the root gap (0 if none)', 'nonneg']]);
  return bad || outNum(centreToEnd + rootGap);
}

/**
 * takeoffA / takeoffB: numbers in inches; 0 for a plain end; blank is an error.
 * extra: inches ADDED to the answer. Pass a negative number to take more off (root gaps, valve, gasket). Default 0.
 * -> { cut, deductions }
 */
export function cutLength({ centreToCentre, takeoffA, takeoffB, extra } = {}) {
  if (isBlank(extra)) extra = 0;
  const bad = check([[centreToCentre, 'the centre-to-centre length', 'pos'],
    [takeoffA, 'the first take-off (0 for a plain end)', 'nonneg'], [takeoffB, 'the second take-off (0 for a plain end)', 'nonneg'],
    [extra, 'the extra length', 'any']]);
  if (bad) return bad;
  const deductions = takeoffA + takeoffB - extra;
  const cut = centreToCentre - deductions;
  if (cut <= -1 / 32) return err(`The fittings take up more than the centre-to-centre length by ${fmtFrac(-cut)}. They will not fit.`);
  if (cut < 1 / 32) return err('The fittings take up the whole length. There is no pipe between them.');
  return out({ cut, deductions });
}

// ---------------------------------------------------------------- slope and expansion

/**
 * run = level (horizontal) distance in inches. Give exactly one of inPerFt, percent, degrees, drop.
 * run may be left out when only converting; then run, drop and length come back null.
 * ratio is the N in "1 in N" (null when level). length is measured along the slope.
 * -> { run, drop, length, inPerFt, percent, degrees, ratio }
 */
export function slope({ run, inPerFt, percent, degrees, drop } = {}) {
  const given = [[inPerFt, 'the slope', 'nonneg'], [percent, 'the slope', 'nonneg'], [degrees, 'the slope', 'nonneg'], [drop, 'the drop', 'nonneg']]
    .filter(([v]) => !isBlank(v));
  if (given.length !== 1) return err(given.length ? 'Enter the slope one way only. Clear the others.' : 'Enter the slope or the drop.');
  const hasRun = !isBlank(run);
  const bad = check([...given, ...(hasRun ? [[run, 'the run', 'pos']] : [])]);
  if (bad) return bad;
  if (!hasRun && !isBlank(drop)) return err('Enter the run as well as the drop.');
  if (!isBlank(degrees) && degrees >= 90) return err('The slope must be less than 90°.');
  const g = !isBlank(inPerFt) ? inPerFt / 12 : !isBlank(percent) ? percent / 100 : !isBlank(degrees) ? Math.tan(degrees * RAD) : drop / run;
  return out({
    run: hasRun ? run : null,
    drop: hasRun ? g * run : null,
    length: hasRun ? Math.hypot(run, g * run) : null,
    inPerFt: g * 12, percent: g * 100, degrees: Math.atan(g) / RAD, ratio: g > 0 ? 1 / g : null,
  });
}

/**
 * Both table values must come from the same table (same reference temperature).
 * change is in inches: plus = grows, minus = shrinks.
 * -> { change, direction: "grows" | "shrinks" | "no change" }
 */
export function expansion({ lengthFt, inPer100ftFrom, inPer100ftTo } = {}) {
  const bad = check([[lengthFt, 'the pipe length', 'pos'], [inPer100ftFrom, 'the table value at the starting temperature', 'any'], [inPer100ftTo, 'the table value at the ending temperature', 'any']]);
  if (bad) return bad;
  const change = ((inPer100ftTo - inPer100ftFrom) * lengthFt) / 100;
  return out({ change, direction: change > 0 ? 'grows' : change < 0 ? 'shrinks' : 'no change' });
}

// ---------------------------------------------------------------- pressure and temperature

/** U.S. Standard Atmosphere, troposphere form. The day's real barometer moves a few tenths of a psi around this. */
export function atmPsia(elevationFt) {
  const bad = check([[elevationFt, 'the elevation', 'any']]);
  if (bad) return bad;
  if (elevationFt < -1500 || elevationFt > 30000) return err('Elevation must be between -1,500 and 30,000 ft.');
  return outNum(14.696 * Math.pow(1 - 6.8754e-6 * elevationFt, 5.2559));
}

/** Elevation is required on purpose: assuming sea level in Alberta is up to about 2 psi wrong. */
export function psigToPsia(psig, elevationFt) {
  const bad = check([[psig, 'the gauge pressure', 'any']]);
  if (bad) return bad;
  const atm = atmPsia(elevationFt);
  if (isError(atm)) return atm;
  const p = psig + atm;
  return p > 0 ? outNum(p) : err('That vacuum is deeper than a perfect vacuum at this elevation. Check the gauge reading.');
}
export function psiaToPsig(psia, elevationFt) {
  const bad = check([[psia, 'the absolute pressure', 'nonneg']]);
  if (bad) return bad;
  const atm = atmPsia(elevationFt);
  return isError(atm) ? atm : outNum(psia - atm);
}
export const psiToKpa = (v) => v * PSI_KPA;
export const kpaToPsi = (v) => v / PSI_KPA;
/** 5 in. Hg of vacuum -> -2.46 psig, and back. */
export const inHgVacToPsig = (v) => -v * INHG_PSI;
export const psigToInHgVac = (v) => -v / INHG_PSI;
export const fToC = (v) => (v - 32) / 1.8;
export const cToF = (v) => v * 1.8 + 32;
/** Temperature DIFFERENCES (superheat, subcooling): no 32 offset. */
export const dFtoDC = (v) => v / 1.8;

/** Accepts the .sat array or the whole r717 module. Rows with a blank value are skipped. */
function satRows(table) {
  const rows = Array.isArray(table) ? table : table && table.sat;
  if (!Array.isArray(rows)) return null;
  const ok = rows.filter((r) => r && isNum(r.tF) && isNum(r.psia) && r.psia > 0);
  return ok.length >= 2 ? ok : null;
}
/** Straight-line on ln(p) against 1/T between the two neighbouring rows. Never past the ends of the table. */
function bracket(rows, key, v) {
  if (v < rows[0][key] || v > rows[rows.length - 1][key]) return null;
  let i = 1;
  while (rows[i][key] < v) i++;
  return [rows[i - 1], rows[i]];
}

/** Saturation temperature °F at psia. -> number */
export function satTemp(psia, table) {
  const bad = check([[psia, 'the pressure', 'pos']]);
  if (bad) return bad;
  const rows = satRows(table);
  if (!rows) return err('The ammonia table is not loaded.');
  const b = bracket(rows, 'psia', psia);
  if (!b) return err('That pressure is outside the ammonia table.');
  const [lo, hi] = b;
  const f = Math.log(psia / lo.psia) / Math.log(hi.psia / lo.psia);
  const x0 = 1 / (lo.tF + RANKINE), x1 = 1 / (hi.tF + RANKINE);
  return outNum(1 / (x0 + f * (x1 - x0)) - RANKINE);
}

/** Saturation pressure psia at °F. -> number */
export function satPress(tF, table) {
  const bad = check([[tF, 'the temperature', 'any']]);
  if (bad) return bad;
  const rows = satRows(table);
  if (!rows) return err('The ammonia table is not loaded.');
  const b = bracket(rows, 'tF', tF);
  if (!b) return err('That temperature is outside the ammonia table.');
  const [lo, hi] = b;
  const x0 = 1 / (lo.tF + RANKINE), x1 = 1 / (hi.tF + RANKINE);
  const f = (1 / (tF + RANKINE) - x0) / (x1 - x0);
  return outNum(lo.psia * Math.pow(hi.psia / lo.psia, f));
}

function satAtGauge({ psig, lineF, elevFt } = {}, table) {
  const bad = check([[psig, 'the gauge pressure', 'any'], [lineF, 'the line temperature', 'any'], [elevFt, 'the elevation', 'any']]);
  if (bad) return bad;
  if (lineF <= -RANKINE) return err('That line temperature is below absolute zero.');
  const psia = psigToPsia(psig, elevFt);
  if (isError(psia)) return psia;
  const satF = satTemp(psia, table);
  return isError(satF) ? satF : { satF, psia, lineF };
}

/** -> { superheat, satF, psia, warning }  warning is "" unless the answer is negative. */
export function superheat(input, table) {
  const s = satAtGauge(input, table);
  if (isError(s)) return s;
  const v = s.lineF - s.satF;
  return out({ superheat: v, satF: s.satF, psia: s.psia,
    warning: v < 0 ? 'The line is colder than saturation. That is not superheat: check the gauge, the thermometer and the elevation, or the line holds liquid.' : '' });
}

/** -> { subcooling, satF, psia, warning }  warning is "" unless the answer is negative. */
export function subcooling(input, table) {
  const s = satAtGauge(input, table);
  if (isError(s)) return s;
  const v = s.satF - s.lineF;
  return out({ subcooling: v, satF: s.satF, psia: s.psia,
    warning: v < 0 ? 'The line is warmer than saturation. That is not subcooling: check the gauge, the thermometer and the elevation, or the line holds vapour.' : '' });
}

// ---------------------------------------------------------------- pipe

function checkPipe(od, wall) {
  return check([[od, 'the outside diameter', 'pos'], [wall, 'the wall thickness', 'pos']])
    || (wall * 2 >= od ? err('The wall is too thick for that outside diameter.') : null);
}

/**
 * Plain-end carbon steel weight, lb/ft, ASME B36.10M form. -> number
 * 10.69 is a four-figure constant, so answers are good to about 0.1 %. Older tables printed with 10.68
 * read slightly lower (6" std: 18.97 there, 18.99 here).
 */
export function pipeWeight({ od, wall } = {}) {
  return checkPipe(od, wall) || outNum(10.69 * (od - wall) * wall);
}

/** Bore volume. -> { id, areaIn2, ft3PerFt, galPerFt (US), litrePerM } */
export function pipeVolume({ od, wall } = {}) {
  const bad = checkPipe(od, wall);
  if (bad) return bad;
  const id = od - 2 * wall;
  const areaIn2 = (Math.PI / 4) * id * id;
  return out({ id, areaIn2, ft3PerFt: areaIn2 / 144, galPerFt: (areaIn2 * 12) / 231, litrePerM: areaIn2 * 0.64516 });
}
