# Frostline — build contract (Stage 1 only)
Offline PWA for an ammonia (R-717) pipefitter in Alberta. Threaded + welded STEEL only, no copper.
Vanilla ES modules, no build step, no CDN, no external requests of any kind. iOS Safari 16+.
Stage 2 (isometric) and Stage 3 (ortho/material list) are NOT to be started.

RULE ONE: never guess a number. Unknown = null, plus an entry in `gaps`. Do not fill from memory. This is
used to cut real pipe in an ammonia plant. 

Files
  app/index.html, app/css.css, app/sw.js, app/manifest.webmanifest, app/js/app.js, js/ui.js   (lead)
  app/js/calc.js     pure maths, no DOM, no data tables         (builder: calc)
  tests/calc.test.mjs, app/js/examples.js                       (builder: calc)
  app/js/draw.js     SVG string generators                      (builder: draw)
  app/data/r717.js   ammonia saturation table                   (builder: r717)
  app/data/pipe.js threaded.js buttweld.js socketweld.js flanges.js threads.js supports.js expansion.js  (data)

Internal units: inches, lb/ft, degrees, °F, psia unless a name says otherwise. Display conversion is the UI's job.

NPS keys (strings): 1/8 1/4 3/8 1/2 3/4 1 1-1/4 1-1/2 2 2-1/2 3 3-1/2 4 5 6 8 10 12 14 16 18 20 24
Two-size keys: big first, "x": "2x1-1/2".

## Data module shape (every data file: `export default {...}`)
{ id, 
  sources: { key:{title, publisher, edition, url, how:"what was actually read and how"} },
  gaps:   [ "plain-English: what is blank and why" ],
  confirm:[ "plain-English: what to confirm and against what (CSA B52 / ASME B31.5 / job spec / manufacturer)" ],
  tables: [ { id:"thd-90-150", name:"90° elbow", std:"ASME B16.3", cls:"150", drawing:"thd-90",
      dims:[{key:"A", label:"Center to end", unit:"in"}],   // unit: in | lb | tpi | count | text | deg
      rows:{ "1/2":{A:1.12}, "3/4":{A:null} },
      sources:["key"], check:"two-source"|"one-source"|"computed", note:"" } ] }

## draw.js
export function drawFitting(drawingId, dims, row, fmt) -> SVG string; dims/row as above, fmt(value,unit)->string.
 Dimension letters on the drawing MUST equal the dims keys. A null value is labelled with the letter and "—".
export function drawPipeSection({od, wall, label}, fmt, scalePxPerIn) -> to-scale section SVG, OD/ID/wall labelled
export function drawCompare(a, b, fmt) -> both sections side by side at ONE common scale
export const DRAWINGS = [ids]
IDs: thd-90 thd-45 thd-tee thd-coupling thd-union thd-reducer thd-street90
     bw-90lr bw-90sr bw-45 bw-tee bw-redtee bw-conc bw-ecc bw-cap
     sw-90 sw-45 sw-tee sw-coupling sw-union sw-reducer
     fl-wn fl-so fl-thd fl-sw fl-blind fl-bolts (bolt-hole face view; bolt count from row.N)
     offset-simple offset-rolling elbow-odd slope  (calculator diagrams)
Dim keys used by data:
 threaded: A centre-to-end, C centre-to-end 45, W coupling end-to-end, L union/reducer length, H band/outside dia, E thread length
 buttweld: A centre-to-end 90, B centre-to-end 45, C run centre-to-end tee, M outlet centre-to-end tee, H reducer end-to-end, E cap length, OD
 socketweld: A centre-to-socket-bottom, J socket depth min, B socket bore, E laying length (between socket bottoms) coupling, D body outside dia
 flanges: O flange OD, T thickness, K bolt circle, N bolt-hole count, HD hole dia, BD bolt dia, SL stud length, WR wrench size, Y length thru hub, R raised-face dia
SVG styling: only CSS custom properties, so light/dark both work: --ink, --muted, --fill (steel), --fill2 (weld/cut), --accent, --paper.
 Stroke >= 2, text >= 15 units in a 360-wide viewBox, no overlap, role="img" + <title>. No scripts, no <style>, unique ids.

## calc.js (all pure; return {error:"plain words"} for impossible input, never NaN)
parseLen(str)-> inches or null: accepts 12, 12.5, 3/8, 1-3/8, 1 3/8, 3'4-1/2", 3' 4 1/2, 25mm
fmtFrac(inches, 16) -> 1-3/8" ; fmtFtIn(inches, 16) -> 3'-4 1/2" ; rounding carries properly (15.99 -> 16")
simpleOffset({set,run,travel,angle})  any two known -> all four (inches,deg)
rollingOffset({rise,roll,angle}) -> trueOffset, travel, run, rollAngle
oddElbow({angle,radius,od}) -> takeoff=R*tan(a/2), arcs back/centre/throat for cutting from a 90
takeoffThreaded({centreToEnd, engagement}); takeoffSocket({centreToBottom, gap}); takeoffButt({centreToEnd, rootGap})
cutLength({centreToCentre, takeoffA, takeoffB, extra}) 
slope({run, inPerFt|percent|degrees|drop}) -> all forms
expansion({lengthFt, inPer100ftFrom, inPer100ftTo})  (table values supplied by caller)
atmPsia(elevationFt) standard atmosphere ; psigToPsia, psiToKpa, etc.
satTemp(psia, table), satPress(tF, table)  interpolate on ln(p) vs 1/T ; superheat({psig,lineF,elevFt},table) ; subcooling(...)
pipeWeight({od,wall}) = 10.69*(od-wall)*wall lb/ft (ASME B36.10M form; do not use more digits without saying so) ; pipeVolume -> ft3/ft, US gal/ft, L/m
examples.js: export default [{name, inputs, expected, tolerance, basis:"how expected was obtained: hand trig / published example + url", run:()=>actual}] — used by BOTH node tests and the in-app "Calculator checks" screen.
