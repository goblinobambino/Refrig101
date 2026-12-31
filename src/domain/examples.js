// Worked examples for the calculators. Used by tests/calc.test.mjs AND the in-app "Calculator checks" screen.
// Every `expected` was worked out by hand or taken from a published example, as `basis` says. None was copied from the code.
// expected: a number, a string, null, an object (only the listed keys are compared) or { error: true } when the calculator must refuse.
// tolerance: a number, or an object with one number per key. Text must match exactly.
import * as C from './calc.js';
import r717 from '../data/tables/r717.js';

const ex = (calc, name, inputs, expected, tolerance, basis, fn) =>
  ({ calc, name, inputs, expected, tolerance, basis, run: () => (fn ? fn(inputs) : C[calc](inputs)) });
const REFUSE = { error: true };

const OEP = 'open-exam-prep.com (trade exam study guide, read as a web-search extract)';
const SEEN = 'A web search also turned up a published example with these numbers and this answer, but the exact page was not opened, so the hand sum is the proof.';
const BC = 'BC Plumbing Apprenticeship, Block C, C-1.7 Calculate Piping Measurements, https://c-tradeactivities-electrical-bcplumbingapprl1.pressbooks.tru.ca/chapter/c-1-7-calculate-piping-measurements/ (read as a web-search extract)';
const PT = 'Published ammonia P-T points, sea level: 0 °F 15.7 psig, 10 °F 23.8, 20 °F 33.5, 90 °F 166.0, 95 °F 181.1, 100 °F 197.2, -40 °F -4.3 psig (https://ptchart.org/r-717/ and https://hvacptcharts.com/refrigerant/r-717/, read as web-search extracts)';

export default [
  // ---------------------------------------------------------------- reading and printing lengths
  ex('parseLen', 'Read 3\'4-1/2"', '3\'4-1/2"', 40.5, 1e-9, '3 × 12 = 36, plus 4.5 = 40.5 in.'),
  ex('parseLen', 'Read 3\' 4 1/2', "3' 4 1/2", 40.5, 1e-9, '3 × 12 = 36, plus 4.5 = 40.5 in.'),
  ex('parseLen', 'Read 1 3/8', '1 3/8', 1.375, 1e-9, '3 ÷ 8 = 0.375, plus 1.'),
  ex('parseLen', 'Read 25mm', '25mm', 0.98425, 0.00001, '25 ÷ 25.4 = 0.98425.'),
  ex('parseLen', 'Refuse 1-11/8 as a likely typo', '1-11/8', null, 0, 'A fraction after a whole number must be less than 1.'),
  ex('fmtFrac', 'Rounding carries to the next inch', 15.99, '16"', 0, '15.99 × 16 = 255.84, nearest is 256 sixteenths = 16 in.'),
  ex('fmtFrac', 'Fraction is reduced', 1.375, '1-3/8"', 0, '0.375 × 16 = 6 sixteenths = 3/8.'),
  ex('fmtFtIn', 'Rounding carries to the next foot', 35.98, '3\'-0"', 0, '35.98 × 16 = 575.68, nearest is 576 sixteenths = 36 in = 3 ft.'),
  ex('fmtFtIn', 'Feet and inches', 40.5, '3\'-4 1/2"', 0, '40.5 − 36 = 4.5.'),
  ex('fmtFtIn', 'Zero inches is printed, never dropped', 12.8125, '1\'-0 13/16"', 0, '12.8125 − 12 = 0.8125 = 13/16. The 0 stays so it cannot be misread.'),

  // ---------------------------------------------------------------- simple offset
  ex('simpleOffset', '22.5° fittings, 18 in set', { set: 18, angle: 22.5 }, { travel: 47.0363, run: 43.4558 }, 0.001,
    `Hand trig: travel = 18 ÷ sin 22.5° (0.3826834) = 47.036; run = 18 ÷ tan 22.5° (0.4142136) = 43.456. ${SEEN}`),
  ex('simpleOffset', '60° fittings, 10 in set', { set: 10, angle: 60 }, { travel: 11.547, run: 5.7735 }, 0.001,
    'Hand trig: 10 ÷ 0.8660254 = 11.547; 10 ÷ 1.7320508 = 5.7735.'),
  ex('simpleOffset', 'Set 5 and run 12, find the angle', { set: 5, run: 12 }, { travel: 13, angle: 22.6199 }, 0.001,
    '5-12-13 triangle. Angle = arctan(5 ÷ 12) = 22.62°.'),
  ex('simpleOffset', 'Travel 25 and run 24, find the set', { travel: 25, run: 24 }, { set: 7, angle: 16.2602 }, 0.001,
    '7-24-25 triangle. Angle = arcsin(7 ÷ 25) = 16.26°.'),
  ex('simpleOffset', 'Travel 20 with 45s', { travel: 20, angle: 45 }, { set: 14.1421, run: 14.1421 }, 0.001, '20 × 0.7071068 = 14.142, both ways.'),
  ex('simpleOffset', 'Travel shorter than set is refused', { set: 12, travel: 10 }, REFUSE, 0, 'The long side of a right triangle cannot be the shorter one.'),

  // ---------------------------------------------------------------- rolling offset
  ex('rollingOffset', 'Rise 16, roll 12, 45° fittings', { rise: 16, roll: 12, angle: 45 }, { trueOffset: 20, travel: 28.2843, run: 20, rollAngle: 53.1301 }, 0.001,
    `Hand: √(256 + 144) = 20; 20 × 1.4142136 = 28.284; arctan(16 ÷ 12) = 53.13° up from level. Same numbers published (20 and 28.28) at ${OEP}.`),
  ex('rollingOffset', 'Rise 7, roll 24, 22.5° fittings', { rise: 7, roll: 24, angle: 22.5 }, { trueOffset: 25, travel: 65.3281, run: 60.3553, rollAngle: 16.2602, rollFromVertical: 73.7398 }, 0.001,
    'Hand: 7-24-25 triangle; 25 × 2.6131259 = 65.328; 25 × 2.4142136 = 60.355; arctan(7 ÷ 24) = 16.26° up from level, 73.74° from straight up.'),
  ex('rollingOffset', 'Rise 10, roll 17, 60° fittings', { rise: 10, roll: 17, angle: 60 }, { trueOffset: 19.7231, travel: 22.7743, run: 11.3871, rollAngle: 30.4655 }, 0.001,
    'Hand: √(100 + 289) = √389 = 19.7231; × 1.1547005 = 22.7743; at 60° the run is half the travel = 11.3871; arctan(10 ÷ 17) = 30.47°.'),
  ex('rollingOffset', 'No rise and no roll is refused', { rise: 0, roll: 0, angle: 45 }, REFUSE, 0, 'There is no offset.'),

  // ---------------------------------------------------------------- odd-angle elbow
  ex('oddElbow', '45° cut from a 6 in long radius 90', { angle: 45, radius: 9, od: 6.625 }, { takeoff: 3.7279, back: 9.6702, centre: 7.0686, throat: 4.4670 }, 0.001,
    'Hand: 9 × tan 22.5° (0.4142136) = 3.7279. 45° = 0.7853982 rad; outside (9 + 3.3125) × 0.7853982 = 9.6702; centre 9 × 0.7853982 = 7.0686; throat (9 − 3.3125) × 0.7853982 = 4.4670.'),
  ex('oddElbow', '22.5° cut from a 4 in long radius 90', { angle: 22.5, radius: 6, od: 4.5 }, { takeoff: 1.1935, back: 3.2398, centre: 2.3562, throat: 1.4726 }, 0.001,
    'Hand: 6 × tan 11.25° (0.1989124) = 1.1935. 22.5° = 0.3926991 rad; × 8.25 = 3.2398; × 6 = 2.3562; × 3.75 = 1.4726.'),
  ex('oddElbow', '60° cut from a 2 in long radius 90', { angle: 60, radius: 3, od: 2.375 }, { takeoff: 1.7321, back: 4.3851, centre: 3.1416, throat: 1.8980 }, 0.001,
    'Hand: 3 × tan 30° (0.5773503) = 1.7321. 60° = 1.0471976 rad; × 4.1875 = 4.3851; × 3 = 3.1416; × 1.8125 = 1.8980.'),
  ex('oddElbow', '120° from a 90 is refused', { angle: 120, radius: 9, od: 6.625 }, REFUSE, 0, 'A 90 has only 90° in it.'),

  // ---------------------------------------------------------------- take-offs
  ex('takeoffThreaded', 'Threaded: centre-to-end 1-1/2, engagement 11/16', { centreToEnd: 1.5, engagement: 0.6875 }, 0.8125, 1e-9, '24/16 − 11/16 = 13/16 = 0.8125.'),
  ex('takeoffThreaded', 'Engagement longer than the fitting is refused', { centreToEnd: 0.5, engagement: 0.6875 }, REFUSE, 0, 'The pipe would pass the centre of the fitting.'),
  ex('takeoffSocket', 'Socket weld: centre to bottom 7/8, gap 1/16', { centreToBottom: 0.875, gap: 0.0625 }, 0.9375, 1e-9, '14/16 + 1/16 = 15/16. The gap makes the pipe shorter.'),
  ex('takeoffSocket', 'Blank table value is refused, not treated as zero', { centreToBottom: null, gap: 0.0625 }, REFUSE, 0, 'A blank means the number was never verified.'),
  ex('takeoffButt', 'Butt weld: centre-to-end 3, root gap 1/8', { centreToEnd: 3, rootGap: 0.125 }, 3.125, 1e-9, '3 + 1/8.'),
  ex('takeoffButt', 'Negative root gap is refused', { centreToEnd: 3, rootGap: -0.125 }, REFUSE, 0, 'A gap cannot be less than nothing.'),

  // ---------------------------------------------------------------- cut length
  ex('cutLength', 'Threaded, 17 in centre to centre', { centreToCentre: 17, centreToEnd: 1.5, engagement: 0.6875 }, { cut: 15.375 }, 1e-9,
    `Published example: 17 − (1-1/2 + 1-1/2) + (11/16 + 11/16) = 15-3/8. ${BC}. Its 1-1/2 and 11/16 are that book's example numbers, not this app's table.`,
    (i) => { const t = C.takeoffThreaded(i); return C.cutLength({ centreToCentre: i.centreToCentre, takeoffA: t, takeoffB: t }); }),
  ex('cutLength', 'Socket weld, 30 in centre to centre', { centreToCentre: 30, centreToBottom: 0.875, gap: 0.0625 }, { cut: 28.125 }, 1e-9,
    `Hand: 30 − 15/16 − 15/16 = 28-1/8. ${SEEN}`,
    (i) => { const t = C.takeoffSocket(i); return C.cutLength({ centreToCentre: i.centreToCentre, takeoffA: t, takeoffB: t }); }),
  ex('cutLength', 'Butt weld, 48 in centre to centre, gaps in the take-off', { centreToCentre: 48, centreToEnd: 3, rootGap: 0.125 }, { cut: 41.75 }, 1e-9,
    `Hand: 48 − 3 − 3 − 1/8 − 1/8 = 41-3/4. ${SEEN}`,
    (i) => { const t = C.takeoffButt(i); return C.cutLength({ centreToCentre: i.centreToCentre, takeoffA: t, takeoffB: t }); }),
  ex('cutLength', 'Butt weld, same job, gaps entered as a negative extra', { centreToCentre: 48, takeoffA: 3, takeoffB: 3, extra: -0.25 }, { cut: 41.75 }, 1e-9,
    'Same hand sum. Extra is added to the length, so two 1/8 gaps go in as −1/4.'),
  ex('cutLength', 'Rolling offset all the way to a tape reading', { rise: 16, roll: 12, angle: 45, centreToEnd: 2.5, rootGap: 0.125 }, '23-1/16"', 0,
    'Hand: travel 28.2843 − 2.625 − 2.625 = 23.0343; 0.0343 × 16 = 0.55, nearest is 1/16.',
    (i) => { const t = C.takeoffButt(i); return C.fmtFrac(C.cutLength({ centreToCentre: C.rollingOffset(i).travel, takeoffA: t, takeoffB: t }).cut); }),
  ex('cutLength', 'Fittings too long for the space is refused', { centreToCentre: 5, takeoffA: 4.625, takeoffB: 4.625 }, REFUSE, 0,
    'Hand: 5 − 4.625 − 4.625 = −4.25. No such pipe.'),
  ex('cutLength', 'Blank take-off is refused, not treated as zero', { centreToCentre: 48, takeoffA: 3, takeoffB: null }, REFUSE, 0,
    'Treating a blank as zero would cut the pipe long.'),

  // ---------------------------------------------------------------- slope
  ex('slope', '1/8 in per ft over 40 ft', { run: 480, inPerFt: 0.125 }, { drop: 5, percent: 1.04167, degrees: 0.59681, ratio: 96 }, 0.0001,
    'Hand: 40 × 1/8 = 5 in; 0.125 ÷ 12 = 1.0417 %; arctan 0.0104167 = 0.5968°; 12 ÷ 0.125 = 96, so 1 in 96.'),
  ex('slope', '3/16 in per ft over 120 ft', { run: 1440, inPerFt: 0.1875 }, { drop: 22.5 }, 0.0001, `Published pair: 22.5 in of fall at 3/16 in per ft is 120 ft of run. ${BC}. Hand: 120 × 0.1875 = 22.5.`),
  ex('slope', '2 % over 50 ft', { run: 600, percent: 2 }, { drop: 12, inPerFt: 0.24, degrees: 1.14576 }, 0.0001, 'Hand: 600 × 0.02 = 12 in; 12 × 0.02 = 0.24; arctan 0.02 = 1.1458°.'),
  ex('slope', '10 in drop over 40 ft', { run: 480, drop: 10 }, { inPerFt: 0.25, percent: 2.08333, degrees: 1.19349 }, 0.0001, 'Hand: 10 ÷ 40 = 0.25 in per ft; 10 ÷ 480 = 2.0833 %; arctan 0.0208333 = 1.1935°.'),
  ex('slope', '1° with no run given', { degrees: 1 }, { percent: 1.74551, inPerFt: 0.209461, drop: null }, 0.0001, 'Hand: tan 1° = 0.0174551; × 12 = 0.20946.'),
  ex('slope', 'Drop with no run is refused', { drop: 5 }, REFUSE, 0, 'A drop alone is not a slope.'),

  // ---------------------------------------------------------------- expansion
  ex('expansion', '250 ft warming, table 0 to 1.40184 in per 100 ft', { lengthFt: 250, inPer100ftFrom: 0, inPer100ftTo: 1.40184 }, { change: 3.5046, direction: 'grows' }, 0.0001,
    'Hand: 1.40184 × 2.5 = 3.5046. The 1.402 in per 100 ft is a published 70 to 250 °F example (0.00000649 × 1200 in × 180 °F), https://pdhonline.com/courses/k141/k141content.pdf, read as a web-search extract.'),
  ex('expansion', '150 ft cooling, table 0 to -0.12 in per 100 ft', { lengthFt: 150, inPer100ftFrom: 0, inPer100ftTo: -0.12 }, { change: -0.18, direction: 'shrinks' }, 1e-9,
    'Hand: −0.12 × 1.5 = −0.18. Checks the arithmetic and the sign only. The table value comes from the expansion table.'),
  ex('expansion', 'Subtracting two values from a table with another zero', { lengthFt: 80, inPer100ftFrom: 0.75, inPer100ftTo: 0.25 }, { change: -0.4, direction: 'shrinks' }, 1e-9,
    'Hand: (0.25 − 0.75) × 0.8 = −0.40. Round numbers chosen to test the arithmetic, not real steel values.'),
  ex('expansion', 'Blank table value is refused', { lengthFt: 80, inPer100ftFrom: null, inPer100ftTo: 0.25 }, REFUSE, 0, 'A blank means the number was never verified.'),

  // ---------------------------------------------------------------- pressure
  ex('atmPsia', 'Air pressure at sea level', 0, 14.696, 0.0005, 'Definition: 101.325 kPa.'),
  ex('atmPsia', 'Air pressure at 3,000 ft', 3000, 13.173, 0.003, 'Published table value, https://engineersedge.com/calculators/standard_atmospheric_data_15729.htm (read as a web-search extract).'),
  ex('atmPsia', 'Air pressure at 5,000 ft', 5000, 12.23, 0.003, 'Published table value, same source as 3,000 ft.'),
  ex('atmPsia', 'Air pressure at 3,500 ft (southern Alberta)', 3500, 12.93, 0.003, 'Hand: 1 − 0.0000068754 × 3500 = 0.975936; ln = −0.0243582; × 5.2559 = −0.128024; e^ = 0.879832; × 14.696 = 12.930.'),
  ex('psiToKpa', '100 psi in kPa', 100, 689.476, 0.001, '1 psi = 6.894757 kPa.'),
  ex('psigToPsia', 'Vacuum: -4.3 psig at sea level', { psig: -4.3, elevFt: 0 }, 10.396, 0.0005, 'Hand: 14.696 − 4.3.', (i) => C.psigToPsia(i.psig, i.elevFt)),
  ex('psigToPsia', '-13 psig at 3,500 ft is refused', { psig: -13, elevFt: 3500 }, REFUSE, 0, 'Air pressure there is 12.93 psia, so −13 is past a perfect vacuum.', (i) => C.psigToPsia(i.psig, i.elevFt)),
  ex('inHgVacToPsig', '5 in. Hg of vacuum', 5, -2.4558, 0.0005, 'Hand: 5 × 0.491154 = 2.4558 below zero.'),

  // ---------------------------------------------------------------- ammonia
  ex('satTemp', '15.7 psig at sea level is 0 °F', { psig: 15.7, elevFt: 0 }, 0, 0.2, PT, (i) => C.satTemp(C.psigToPsia(i.psig, i.elevFt), r717.sat)),
  ex('satTemp', 'Vacuum: -4.3 psig at sea level is -40 °F', { psig: -4.3, elevFt: 0 }, -40, 0.3, PT, (i) => C.satTemp(C.psigToPsia(i.psig, i.elevFt), r717.sat)),
  ex('satTemp', '1000 psia is past the end of the table and is refused', 1000, REFUSE, 0, 'The app does not guess past its table.', (p) => C.satTemp(p, r717.sat)),
  ex('satPress', '100 °F is 197.2 psig at sea level', 100, 211.896, 0.1, `Hand: 197.2 + 14.696 = 211.896. ${PT}`, (t) => C.satPress(t, r717.sat)),
  ex('satPress', '15 °F, between published points', 15, 43.125, 0.15,
    `Hand, from 10 °F (38.496 psia) and 20 °F (48.196 psia): 1/T fraction 0.50529; ln p = 3.650554 + 0.50529 × 0.224722 = 3.764104; p = 43.125. ${PT}`, (t) => C.satPress(t, r717.sat)),
  ex('superheat', '32 psig, 26 °F line, sea level', { psig: 32, lineF: 26, elevFt: 0 }, { satF: 18.57, superheat: 7.43 }, 0.2,
    `Hand, between 10 and 20 °F: 46.696 psia; ln fraction 0.8593; 18.57 °F; 26 − 18.57 = 7.43. A web search turned up a published example giving 18.5 and 7.5; that page was not opened. ${PT}`, (i) => C.superheat(i, r717.sat)),
  ex('superheat', '25 psig, 20 °F line, 3,500 ft', { psig: 25, lineF: 20, elevFt: 3500 }, { psia: 37.93, satF: 9.36, superheat: 10.64 }, 0.2,
    `Hand, between 0 and 10 °F: 25 + 12.930 = 37.930 psia; ln fraction 0.9373; 9.36 °F; 20 − 9.36 = 10.64. Assuming sea level would give 8.66, about 2 °F low. ${PT}`, (i) => C.superheat(i, r717.sat)),
  ex('superheat', 'Elevation missing is refused', { psig: 25, lineF: 20 }, REFUSE, 0, 'Assuming sea level in Alberta gives a wrong answer.', (i) => C.superheat(i, r717.sat)),
  ex('subcooling', '181.1 psig, 85 °F liquid, sea level', { psig: 181.1, lineF: 85, elevFt: 0 }, { satF: 95, subcooling: 10 }, 0.2, `Hand: saturation is 95 °F; 95 − 85 = 10. ${PT}`, (i) => C.subcooling(i, r717.sat)),
  ex('subcooling', '170 psig, 82 °F liquid, 3,500 ft', { psig: 170, lineF: 82, elevFt: 3500 }, { satF: 90.76, subcooling: 8.76 }, 0.2,
    `Hand, between 90 and 95 °F: 170 + 12.930 = 182.930 psia; ln fraction 0.1531; 90.76 °F; 90.76 − 82 = 8.76. ${PT}`, (i) => C.subcooling(i, r717.sat)),

  // ---------------------------------------------------------------- pipe weight and volume
  ex('pipeWeight', '6 in, 0.280 wall', { od: 6.625, wall: 0.28 }, 18.99, 0.005, 'Hand: 10.69 × 6.345 × 0.280 = 18.992. Published 18.99 lb/ft, https://www.wermac.org/pipes/dim_pipes_a53_3.html (read as a web-search extract). Older tables print 18.97.'),
  ex('pipeWeight', '2 in, 0.154 wall', { od: 2.375, wall: 0.154 }, 3.6563, 0.001, 'Hand: 10.69 × 2.221 × 0.154 = 3.6563. Older tables print 3.65.'),
  ex('pipeVolume', '6 in, 0.280 wall', { od: 6.625, wall: 0.28 }, { id: 6.065, areaIn2: 28.89, ft3PerFt: 0.2006, galPerFt: 1.5008, litrePerM: 18.639 }, { id: 1e-6, areaIn2: 0.005, ft3PerFt: 0.0001, galPerFt: 0.0005, litrePerM: 0.005 },
    'Published 28.89 in² and 0.2006 ft³/ft, https://www.engineeringtoolbox.com/ansi-steel-pipes-d_305.html (read as a web-search extract). Hand: 28.89 × 12 ÷ 231 = 1.5008 US gal/ft; 28.89 × 0.64516 = 18.639 L/m.'),
  ex('pipeVolume', '2 in, 0.218 wall', { od: 2.375, wall: 0.218 }, { id: 1.939, areaIn2: 2.9529, ft3PerFt: 0.020506, galPerFt: 0.1534 }, 0.0005, 'Hand: 1.939² = 3.759721; × 0.7853982 = 2.9529; ÷ 144 = 0.020506; × 12 ÷ 231 = 0.1534.'),
  ex('pipeVolume', 'Wall thicker than the pipe is refused', { od: 1, wall: 0.5 }, REFUSE, 0, 'There would be no hole.'),
];

/** Compare one example. -> { pass, actual }  Both the tests and the app use this, so they cannot disagree. */
export function checkExample(e) {
  let actual;
  try { actual = e.run(); } catch (x) { return { pass: false, actual: { error: `Crashed: ${x.message}` } }; }
  return { pass: same(actual, e.expected, e.tolerance), actual };
}
function same(a, x, tol) {
  if (typeof x === 'number') return typeof a === 'number' && Math.abs(a - x) <= tol;
  if (x === null || typeof x === 'string') return a === x;
  if (x.error === true) return C.isError(a);
  return a !== null && typeof a === 'object' && Object.keys(x).every((k) => same(a[k], x[k], typeof tol === 'object' ? tol[k] : tol));
}
