# Checks, blanks and what to confirm

Made from the app's own data by `npm run report`. Nothing in the app is marked Verified until you check it yourself.

## Calculator worked examples: 70 of 70 correct
The expected answers were worked out separately from the app's code.

| Example | Expected | App gives |
|---|---|---|
| Read 3'4-1/2" | 40.5 | 40.5 |
| Read 3' 4 1/2 | 40.5 | 40.5 |
| Read 1 3/8 | 1.375 | 1.375 |
| Read 25mm | 0.9842 | 0.9843 |
| Refuse 1-11/8 as a likely typo | refuses to answer | refuses to answer |
| Rounding carries to the next inch | 16" | 16" |
| Fraction is reduced | 1-3/8" | 1-3/8" |
| Rounding carries to the next foot | 3'-0" | 3'-0" |
| Feet and inches | 3'-4 1/2" | 3'-4 1/2" |
| Zero inches is printed, never dropped | 1'-0 13/16" | 1'-0 13/16" |
| 22.5° fittings, 18 in set | travel 47.0363, run 43.4558 | travel 47.0363, run 43.4558 |
| 60° fittings, 10 in set | travel 11.547, run 5.7735 | travel 11.547, run 5.7735 |
| Set 5 and run 12, find the angle | travel 13, angle 22.6199 | travel 13, angle 22.6199 |
| Travel 25 and run 24, find the set | set 7, angle 16.2602 | set 7, angle 16.2602 |
| Travel 20 with 45s | set 14.1421, run 14.1421 | set 14.1421, run 14.1421 |
| Travel shorter than set is refused | refuses to answer | refuses to answer |
| Rise 16, roll 12, 45° fittings | trueOffset 20, travel 28.2843, run 20, rollAngle 53.1301 | trueOffset 20, travel 28.2843, run 20, rollAngle 53.1301 |
| Rise 7, roll 24, 22.5° fittings | trueOffset 25, travel 65.3281, run 60.3553, rollAngle 16.2602, rollFromVertical 73.7398 | trueOffset 25, travel 65.3281, run 60.3553, rollAngle 16.2602, rollFromVertical 73.7398 |
| Rise 10, roll 17, 60° fittings | trueOffset 19.7231, travel 22.7743, run 11.3871, rollAngle 30.4655 | trueOffset 19.7231, travel 22.7743, run 11.3871, rollAngle 30.4655 |
| No rise and no roll is refused | refuses to answer | refuses to answer |
| 45° cut from a 6 in long radius 90 | takeoff 3.7279, back 9.6702, centre 7.0686, throat 4.467 | takeoff 3.7279, back 9.6702, centre 7.0686, throat 4.467 |
| 22.5° cut from a 4 in long radius 90 | takeoff 1.1935, back 3.2398, centre 2.3562, throat 1.4726 | takeoff 1.1935, back 3.2398, centre 2.3562, throat 1.4726 |
| 60° cut from a 2 in long radius 90 | takeoff 1.7321, back 4.3851, centre 3.1416, throat 1.898 | takeoff 1.7321, back 4.3851, centre 3.1416, throat 1.898 |
| 120° from a 90 is refused | refuses to answer | refuses to answer |
| Threaded: centre-to-end 1-1/2, engagement 11/16 | 0.8125 | 0.8125 |
| Engagement longer than the fitting is refused | refuses to answer | refuses to answer |
| Socket weld: centre to bottom 7/8, gap 1/16 | 0.9375 | 0.9375 |
| Blank table value is refused, not treated as zero | refuses to answer | refuses to answer |
| Butt weld: centre-to-end 3, root gap 1/8 | 3.125 | 3.125 |
| Negative root gap is refused | refuses to answer | refuses to answer |
| Threaded, 17 in centre to centre | cut 15.375 | cut 15.375 |
| Socket weld, 30 in centre to centre | cut 28.125 | cut 28.125 |
| Butt weld, 48 in centre to centre, gaps in the take-off | cut 41.75 | cut 41.75 |
| Butt weld, same job, gaps entered as a negative extra | cut 41.75 | cut 41.75 |
| Rolling offset all the way to a tape reading | 23-1/16" | 23-1/16" |
| Fittings too long for the space is refused | refuses to answer | refuses to answer |
| Blank take-off is refused, not treated as zero | refuses to answer | refuses to answer |
| 1/8 in per ft over 40 ft | drop 5, percent 1.0417, degrees 0.5968, ratio 96 | drop 5, percent 1.0417, degrees 0.5968, ratio 96 |
| 3/16 in per ft over 120 ft | drop 22.5 | drop 22.5 |
| 2 % over 50 ft | drop 12, inPerFt 0.24, degrees 1.1458 | drop 12, inPerFt 0.24, degrees 1.1458 |
| 10 in drop over 40 ft | inPerFt 0.25, percent 2.0833, degrees 1.1935 | inPerFt 0.25, percent 2.0833, degrees 1.1935 |
| 1° with no run given | percent 1.7455, inPerFt 0.2095, drop null | percent 1.7455, inPerFt 0.2095, drop null |
| Drop with no run is refused | refuses to answer | refuses to answer |
| 250 ft warming, table 0 to 1.40184 in per 100 ft | change 3.5046, direction grows | change 3.5046, direction grows |
| 150 ft cooling, table 0 to -0.12 in per 100 ft | change -0.18, direction shrinks | change -0.18, direction shrinks |
| Subtracting two values from a table with another zero | change -0.4, direction shrinks | change -0.4, direction shrinks |
| Blank table value is refused | refuses to answer | refuses to answer |
| Air pressure at sea level | 14.696 | 14.696 |
| Air pressure at 3,000 ft | 13.173 | 13.1712 |
| Air pressure at 5,000 ft | 12.23 | 12.2278 |
| Air pressure at 3,500 ft (southern Alberta) | 12.93 | 12.93 |
| 100 psi in kPa | 689.476 | 689.4757 |
| Vacuum: -4.3 psig at sea level | 10.396 | 10.396 |
| -13 psig at 3,500 ft is refused | refuses to answer | refuses to answer |
| 5 in. Hg of vacuum | -2.4558 | -2.4558 |
| 15.7 psig at sea level is 0 °F | 0 | 0.009 |
| Vacuum: -4.3 psig at sea level is -40 °F | -40 | -39.9791 |
| 1000 psia is past the end of the table and is refused | refuses to answer | refuses to answer |
| 100 °F is 197.2 psig at sea level | 211.896 | 211.8895 |
| 15 °F, between published points | 43.125 | 43.1146 |
| 32 psig, 26 °F line, sea level | satF 18.57, superheat 7.43 | satF 18.5791, superheat 7.4209 |
| 25 psig, 20 °F line, 3,500 ft | psia 37.93, satF 9.36, superheat 10.64 | psia 37.93, satF 9.3784, superheat 10.6216 |
| Elevation missing is refused | refuses to answer | refuses to answer |
| 181.1 psig, 85 °F liquid, sea level | satF 95, subcooling 10 | satF 94.9988, subcooling 9.9988 |
| 170 psig, 82 °F liquid, 3,500 ft | satF 90.76, subcooling 8.76 | satF 90.7713, subcooling 8.7713 |
| 6 in, 0.280 wall | 18.99 | 18.9919 |
| 2 in, 0.154 wall | 3.6563 | 3.6563 |
| 6 in, 0.280 wall | id 6.065, areaIn2 28.89, ft3PerFt 0.2006, galPerFt 1.5008, litrePerM 18.639 | id 6.065, areaIn2 28.8903, ft3PerFt 0.2006, galPerFt 1.5008, litrePerM 18.6388 |
| 2 in, 0.218 wall | id 1.939, areaIn2 2.9529, ft3PerFt 0.0205, galPerFt 0.1534 | id 1.939, areaIn2 2.9529, ft3PerFt 0.0205, galPerFt 0.1534 |
| Wall thicker than the pipe is refused | refuses to answer | refuses to answer |

## Left blank or not certain
### Pipe
- NPS 2-1/2 Sch 120 and NPS 3 Sch 120: only one page lists them, so they are left out.
- Schedule 5: Engineering ToolBox and Wikipedia print these walls only as stainless 5S. The carbon Sch 5 label rests on the two software tables.

### R-717 ammonia
- The ASHRAE Handbook and IIAR Ammonia Data Book tables could not be opened, so this table has not been compared with either one.
- The published values were read from web-search extracts, not from the original pages. Re-read them on the pages before relying on the comparison as proof.
- Below -28 °F (vacuum) the only published checks are Engineering LibreTexts, whose data source is not stated, and two rounded Engineering ToolBox values.
- Above 188 °F there is no published check in this table.
- NIST's page prints 0.338 MPa at 220 K and 0.604 MPa at 230 K. Both look like misplaced decimal points, so they were left out rather than corrected.
- The stated uncertainty of the equation for vapour pressure was not found, so none is given.

### NPT threads
- The full text of ASME B1.20.1, and any edition after 1983 (R2006), was not read. The figures come from makers and handbooks that reprint it.
- The Anvil handbook prints API hand-tight lengths for 1/8 and 1/4 in and says so. Those two were not used.
- EN against published make-up tables, EN minus theirs, in inches (Anvil / Engineering ToolBox). 1/2: +0.03 / +0.10. 3/4: -0.01 / +0.05. 1: -0.03 / +0.10. 1-1/4 and 1-1/2: -0.01 / +0.12. 2: -0.05 / +0.07. 3: +0.02 / +0.02. 4: -0.03 / +0.03. 6: -0.10 / +0.02.

### Threaded fittings
- Forged steel unions (MSS SP-83): left out. The makers' lengths disagree, so tighten and measure the union you have.
- Forged steel reducing couplings: only four Class 3000 size pairs, from one source. Nothing for Class 6000.
- Forged steel Class 2000 couplings and street elbows: no table found.
- Forged steel street elbows: 1/8, 1/4, 3/8 in and over 2 in are blank. Fewer than two sources.
- Forged steel Class 2000 45s and tees, and Class 6000 45s: 1/8, 1/4 and 3/8 in are blank, and there is no band diameter. Only one source. The Class 3000 tee band is blank on the same three sizes.
- Class 150 malleable 90, 6 in: blank. Matco-Norca prints 5.13 in, Siam Fittings 132.0 mm (5.20 in).
- Class 300 malleable 90, 4 in: blank. Anvil prints 4.50 in, Siam Fittings 105.0 mm (4.13 in).
- Class 300 malleable tee: 3/4 in is blank (35.6 or 36.6 mm) and 4 in is blank (114 or 105 mm).
- Class 300 malleable 90s: M. A. Stewart prints a minimum centre to end that does not fit Anvil and Siam Fittings: 43.5 mm (1.71 in) on 1/2 against 1.25 in, but shorter than Anvil on 4 in. Its own street elbow and tee do fit. The figures were not used. Measure those elbows.
- Class 300 malleable couplings, reducing couplings and unions: left out. One source only, or the sources disagree.
- Class 300 malleable street elbows, 2-1/2 in and up: one source only.
- Class 150 malleable: 3-1/2 and 8 in, the 5 in street elbow, the 4 in union, and a few reducing couplings (most with a 5, 6 or 8 in large end) are blank. One source only.
- Reducing elbows and tees, and thread length inside the fitting, are not covered.
- The full text of ASME B16.3, B16.11 and B16.39 was not read. Figures are from makers' sheets and published tables.
- Forged steel Class 6000 coupling, 1/8 in: blank. Piping Engineering World says B16.11 does not include that size in Class 6000. Some makers sell one; measure it.
- Forged steel 45° elbows: Bonney Forge prints longer figures on some sizes (3/4 in: 1-1/4 in Class 3000 and 1-1/8 in Class 2000; 2 in Class 2000: 1-3/4). The shorter figures shown agree in at least two other tables. Measure the fitting.
- Class 150 malleable: Matco-Norca and M. A. Stewart may buy from the same factory. That is our inference: both look to be Chinese made and most lengths match. If so, their agreement counts for less.

### Butt weld fittings
- 45° elbow NPS 14: 8.75 in is shown. Texas Flange prints 8.75 in and Wermac 222 mm (8.74 in). Matco-Norca prints 8.70 in, which is the figure you get by working it out from the 21 in radius. The 1/16 in or so matters on a tight fit: measure the elbow.
- 3/4 elbows: editions differ. Stored: 90° long radius 1.50 in, 45° 0.75 in (current). Older figure: 1-1/8 in and 7/16 in. A fitting on the shelf could be either.
- Caps heavier than XS wall (length E1, for example Sch 160 and XXS): blank. Only one search summary gave E1 values.
- Outlets and small ends under NPS 1/2 (1/2 x 3/8, 1/2 x 1/4, 3/4 x 3/8 tees; 3/4 x 3/8 and 1 x 3/8 reducers): left out, only one source lists each.
- Size pairs not in the reducing tee or reducer lists were not found in two sources. That does not mean nobody makes them.
- B16.9 dimension tolerances (how far a real fitting can be off these figures) are not included; they were not sourced.
- The ASME B16.9 standard itself was not read. Everything here comes from maker sheets and published copies of its tables.
- Reducing tees with no maker's sheet behind them, only software or web tables that agree with each other: 1-1/4 x 1/2, 1-1/2 x 1/2, 3 x 1-1/4, 3-1/2 x 3, 3-1/2 x 2-1/2, 3-1/2 x 2, 3-1/2 x 1-1/2, 4 x 3-1/2, 5 x 2, 6 x 3-1/2, 8 x 3-1/2, 10 x 5, 10 x 4, 12 x 5, 14 x 6, 16 x 8, 16 x 6, 18 x 10, 18 x 8, 20 x 14, 20 x 12, 20 x 10, 20 x 8, 24 x 14, 24 x 12, 24 x 10.
- Concentric reducers with no maker's sheet behind them: 14 x 6, 16 x 8, 18 x 10, 20 x 14, 20 x 12.
- Eccentric reducers with no maker's sheet behind them: 1-1/4 x 1/2, 1-1/2 x 1/2, 3 x 1-1/4, 3-1/2 x 3, 3-1/2 x 2-1/2, 3-1/2 x 2, 3-1/2 x 1-1/2, 3-1/2 x 1-1/4, 4 x 3-1/2, 5 x 2, 6 x 3-1/2, 8 x 3-1/2, 10 x 5, 10 x 4, 12 x 5, 14 x 6, 16 x 8, 18 x 10, 20 x 14, 20 x 12.

### Socket weld fittings
- Reducing couplings: left out. B16.11 says a reducing fitting takes its centre-to-socket and outside sizes from the largest end, but no source gave a clear socket-bottom-to-socket-bottom length, and the overall lengths found do not settle it. Measure the fitting.
- Reducing tees: not listed separately. B16.11 para. 6.5 takes centre-to-socket sizes from the largest end, so use the big size and check it on the fitting.
- Outside diameter and centre-to-end of the fitting body: blank. B16.11 sets minimum walls, not body size, so these change with the maker.
- Class 6000 over 2 in: blank. Some makers sell them, but B16.11 does not list them.
- Class 6000 unions: blank. No readable table was found.
- Class 9000: left out.
- Union, 1/2 in: socket bore and depth are blank because only one source could be read for that row.
- Socket bore shows the smallest size only. The largest allowed bore differs by about 0.010 in between sources, which looks like an edition change.
- 2 in Class 3000 45° elbow: Pipe Ref prints 0.88 in to the socket bottom. Unified Alloys prints 1 in and Ferrobend, Teshi and Wermac print 25 to 25.5 mm, so 1 in is shown.
- Union: the inch table and the mm table are exact conversions of each other, so they count as one source.

### Flanges
- 8 in Class 150 stud length is blank: the Anvil handbook says 4-3/4 in, Texas Flange says 4-1/4 in. Measure the joint, or check the standard or your supplier. The longer-running Engineering ToolBox chart says 4-1/2 in.
- 2 in Class 300 stud length is blank: the Anvil handbook says 3-1/4 in, Texas Flange says 3-1/2 in. Measure the joint, or check the standard or your supplier. The longer-running Engineering ToolBox chart says 3-3/4 in.
- Threaded flanges 14 to 24 in: the Anvil handbook stops at 12 in. Y comes from Pipe Ref and from the 2025 table of Huabo, a flange maker, plus the 1/16 in raised face. They agree within 0.025 in.
- Socket weld flanges stop at 3 in, where the Anvil handbook and the 2025 table stop. The depth of the socket is not listed.
- Pipe bores of slip-on and socket weld flanges, hub diameters, flange weights and bolt torque are not listed.
- Lap joint, reducing, orifice, flat-face and ring-type-joint flanges are not listed. Neither are the classes above 300.
- 24 in Class 300 thickness and hub length: no maker's catalogue was read. They rest on the 2025 Huabo table (68.3 mm thick, 105 mm slip-on hub) plus the 1/16 in raised face, matched by software tables.

### Pipe supports
- ASME B31.5 and CSA B52: neither support table could be opened, so no number here comes from the refrigeration code or the Canadian code.
- IIAR 2 spacing for NPS 8, 10, 12, 14, 16 and 24: those rows never showed in anything we could read. The B31.1 or general chart shows instead, under its own name.
- NPS 18 hanger rod: the IIAR 2-2014 copy says 1-1/4 in; Engineering ToolBox and the Anvil handbook say 1 in. Left blank.
- NPS 3-1/2 rests on one publisher, the Anvil handbook: 13 ft full of liquid. For gas it prints 15 ft in its B31.1 column and 16 ft in its general chart, so 15 is shown.
- Hanger rod size for NPS 8 to 16 and NPS 24: no source tied to a named standard was readable. Left blank.
- NPS 2-1/2: the draft and the 2014 copy both say 11 ft, but one search said another IIAR draft shows 10 ft. 11 ft is shown because two IIAR texts and the general table agree.
- B31.1 spacing for NPS 1-1/4, 1-1/2, 2-1/2, 3-1/2, 5, 10, 14 and 18: only Anvil prints it. Victaulic has a similar chart but it could not be read, so there is no second source.
- NPS 5 carrying gas: the Anvil handbook prints 19 ft on one page and 20 ft on another. Left blank.

### Thermal expansion
- The ASME B31.5 expansion table could not be opened, so these are not B31.5 numbers.
- Rows resting on one publisher only (Engineering ToolBox): -60 °F, 100 to 212 °F, and 240 to 300 °F. The rows from -40 to 80 °F and 220 °F are the same in Victaulic. Other tables were compared at 100, 200 and 300 °F and came within 0.03 in per 100 ft.
- Colder than -60 °F is left blank: only one table goes there. It works out to about 1.21 in of shrink per 100 ft from 70 to -100 °F. A blog estimates about 1.08 in from an average rate it picked; that is not an ASME figure, and the blog's own table does not support it.
- Published tables differ by up to 0.03 in per 100 ft on the rows compared, about 1/32 in. On a 300 ft run that is about 3/32 in.

## Confirm before relying on it
### Pipe
- Pipe wall is nominal. Mill tolerance (commonly minus 12.5% on seamless) and corrosion allowance are not taken off. Confirm the schedule against the job spec and ASME B31.5.

### R-717 ammonia
- Compare with the plant's own ammonia P-T chart, the IIAR Ammonia Data Book or the ASHRAE Handbook before using this for charging, relief or design work.
- Pressures are absolute. A gauge reads against local air pressure, which is lower than sea level across Alberta. Set the site elevation before converting psig, above all near 0 psig and in vacuum.
- Values are for pure ammonia. Water or air in the system changes the real pressure for a given temperature.
- Relief valve settings and design pressures come from CSA B52, ASME B31.5 and the job spec, not from this table.

### NPT threads
- Thread make-up is an average, not a promise. Check one made-up joint against EN before cutting to the 1/16.
- Check that threaded joints are allowed at your size, pressure and service in CSA B52, ASME B31.5 and the job spec. This app has not read those limits.
- Bonomi, a valve maker, recommends 1.5 to 2.5 wrench turns up to 2 in, fewer than the 3 turns in EN. Fewer turns means less make-up and a longer assembly than worked out here.

### Threaded fittings
- SAFETY, malleable iron and brass: a Minnesota state guide, not Canadian code, bars brass parts on ammonia, requires steel-to-steel union seats, allows no malleable iron under Class 300, calls the rest not recommended, and bars it all from low-temperature refrigerated ammonia. Confirm against CSA B52, ASME B31.5 and the job spec before using any.
- Check that threaded joints are allowed at your size, pressure and temperature in CSA B52, ASME B31.5 and the job spec. This app has not read the B52 or B31.5 limits, so it does not give one.
- A public review draft of IIAR 2, a US ammonia standard, bars threaded refrigerant joints over 2 in. Check the edition and the rule that apply to your job.
- Fitting lengths have a tolerance, and makers differ. Measure the fitting in your hand when the cut is tight.

### Butt weld fittings
- Centre-to-end sizes against the maker's sheet or a tape on the actual fitting before cutting, above all 3/4 elbows and tee outlets on NPS 14 and larger runs.
- Fitting wall thickness, material grade and low-temperature impact rating for ammonia service against ASME B31.5, CSA B52 and the job spec. These tables give lengths only.
- Which way an eccentric reducer goes (flat side up or down) against the job drawings.
- Root gap for each weld against the welding procedure. These figures are to the end of the fitting and include no gap.

### Socket weld fittings
- Bottom gap (about 1/16 in): confirm in the WPS and in the B31.5 edition named in the job spec. Only broken-up figure text from the 2006 B31.5 was found.
- Confirm B31.5, CSA B52 and the job spec allow socket weld in your size and service, and which class to use.
- Dimensions come from supplier copies of B16.11 and MSS SP-83, read through web-search extracts, not from the standards themselves. Measure one fitting from each batch before cutting a run.

### Flanges
- Stud length changes with the gasket, a ring-type joint, flat or tongue-and-groove faces, spacers or line blinds, washers, and wafer or lug valves between the flanges. Measure the joint before you order studs.
- Gasket type and material for ammonia: job spec, checked against ASME B31.5 and CSA B52.
- Stud and nut grade: job spec. Low-temperature lines may need a low-temperature grade instead of plain B7 studs with 2H nuts. Check ASME B31.5 and CSA B52.
- Flange material and class for the design pressure and lowest temperature: job spec and ASME B31.5. This app does not give pressure ratings.
- Ammonia plants also use tongue-and-groove flanges, and oval or square refrigeration flanges made by the valve maker. ASME B16.5 dimensions do not fit those. Use the manufacturer's drawing.
- Whether threaded, slip-on or socket weld flanges are allowed on the line: job spec, CSA B52 and ASME B31.5.
- Bolting steel to a cast iron valve or pump: these tables do not cover cast iron flanges (ASME B16.1). Check facing, gasket and bolting with the manufacturer.
- Wrench size: check the nut in your hand. One bolt chart (Engineering ToolBox) lists 1-3/4 in for a 1-1/8 in heavy hex bolt head; the two heavy hex nut tables used here both say 1-13/16 in.
- All dimensions against the edition of ASME B16.5 named in the job spec. The standard itself was not available to check against.

### Pipe supports
- Check spacing and rod size against ASME B31.5, CSA B52, the printed IIAR 2 and the job spec before hanging pipe. The job spec wins if it is tighter.
- These are bare maximums for straight pipe. Insulation, frost and ice, valves, flanges, wind, seismic and hot gas thermal movement all call for closer supports.
- The B31.1 numbers are from the power piping code. They are not refrigeration code values.

### Thermal expansion
- Confirm pipe growth, loops, guides and anchors against ASME B31.5 and the job spec. The designer sets the design temperatures.
- Carbon steel only. Stainless moves about half as much again as carbon steel in the same published table.
