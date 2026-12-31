GH='https://github.com/'
ws='web search result text only, the page itself was not opened; the search asked for sizes, never for values'
sources={
 'matco':dict(title='Weld Fittings ASTM A234, dimensional specification',publisher='Matco-Norca (copy hosted for PACE Supply)',edition='undated; states ASME B16.9 and B16.28',url='https://s3-us-west-1.amazonaws.com/demo.pacesupply.com/DAMRoot/Original/10/PACE_WFF-ASTM-A234P5withDimensions.pdf',how='PDF downloaded, both dimension pages read by script'),
 'weldbend':dict(title='Weldbend catalog page 76, Caps, Schedule STD and XS',publisher='Weldbend Corporation',edition='2010',url='https://s3.us-east-2.amazonaws.com/mid-city.com/resources/WLDBENE00009_76.pdf',how='PDF downloaded, read by script. Its cap "Height H" is our E. Its O.D. column is used as pipe OD at the weld for the elbow and tee tables too'),
 'anvil':dict(title='Pipe Fitters Handbook, page 57, Weld Fittings',publisher='Anvil International',edition='APFH-12.11 (NPS 1/2 to 12 only, concentric reducers only)',url='https://s3.us-east-1.amazonaws.com/anvilintl.com-newprod/resources/literature/ASC-HB-Pipe-Fitters-Handbook-v01.pdf',how='PDF downloaded, page read by eye and copied as printed'),
 'etb':dict(title='Butt-Welding Fittings - Dimensions',publisher='The Engineering ToolBox',edition='2008 page (NPS 1 to 10)',url='https://www.engineeringtoolbox.com/butt-weld-fittings-dimensions-d_1127.html',how='page downloaded, read by script'),
 'gosurvey':dict(title='StandardPipePartTables.hpp, ASME B16.9 tables in inches',publisher='chetjones003/GoSurvey (GitHub, CAD software)',edition='commit b2c12f4',url=GH+'chetjones003/GoSurvey/blob/b2c12f4/src/document/src/StandardPipePartTables.hpp',how='repository downloaded, read by script. Software, not a fitting maker'),
 'calcbasis':dict(title='P-118, dimensions of ASME B16.9 butt-welding fittings',publisher='CalcBasis (GitHub)',edition='commit 7544e0d; says it was compared size by size with Texas Flange and ProjectMaterials charts',url=GH+'CalcBasis/calcbasis/blob/7544e0d/packages/calcbasis-mechanical/src/calcbasis_mechanical/piping/p118_buttweld_fittings.py',how='repository downloaded, read by script. Reducer length is listed by large end only'),
 'piperef':dict(title='Pipe Ref, ASME B16.9 butt-weld fittings',publisher='piperef-project (GitHub / piperef.net)',edition='commit d55b7ed',url=GH+'piperef-project/piperef/blob/d55b7ed/assets/app.js',how='repository downloaded, read by script. Reducer length is listed by large end, stated to be the same for concentric and eccentric'),
 'quetzal':dict(title='Quetzal piping library, tablez Elbow, Tee and Reduct CSV files (mm)',publisher='EdgarJRobles/quetzal (GitHub, CAD software)',edition='commit f875515',url=GH+'EdgarJRobles/quetzal/tree/main/tablez',how='files read by script. Its NPS 1/2 and 3/4 elbows are just 1.5 x pipe size, not B16.9, so they were not used'),
 'pipingengineer':dict(title='Butt Weld Reducing Tees and Crosses, inch dimensions as per ASME B16.9',publisher='pipingengineer.org',edition='not stated',url='https://www.pipingengineer.org/butt-weld-reducing-tees-and-crosses-inch-dimensions-as-per-asme-b16-9/',how=ws),
 'aienginear':dict(title='Pipe Tee Dimensions, Equal and Reducing Tee Chart (ASME B16.9)',publisher='aienginear.com',edition='not stated',url='https://aienginear.com/pipe-tee-dimensions/',how=ws),
 'pipingworld':dict(title='Dimensions of Reducing Outlet Tees, ASME B16.9',publisher='piping-world.com',edition='not stated',url='https://www.piping-world.com/dimensions-of-reducing-outlet-tees',how=ws)}
IN=lambda k,l:dict(key=k,label=l,unit='in')
OD=IN('OD','Pipe outside diameter at the weld')
def soft(w): return (' No fitting-maker sheet was found for these sizes, only software or web tables that agree with each other; measure the fitting first: '+', '.join(r.replace('x',' x ') for r in sorted(w,key=order))+'.') if w else ''
PRINT=' Inches are as printed: 0.12 is 1/8, 0.38 is 3/8, 0.62 is 5/8, 0.88 is 7/8.'
TABLES=[
 ('bw-90lr','90° elbow, long radius',[IN('A','Center to end'),OD],lambda w:'NPS 3/4: this is the current figure, 1.50 (B16.9-2018 prints 38 mm). Older editions and the Anvil handbook print 1-1/8, and fittings that short are still around. Measure before you cut.'+PRINT+soft(w)),
 ('bw-90sr','90° elbow, short radius',[IN('A','Center to end'),OD],lambda w:'Starts at NPS 1. Short radius elbows used to be in a separate standard, ASME B16.28.'+soft(w)),
 ('bw-45','45° elbow, long radius',[IN('B','Center to end'),OD],lambda w:'NPS 3/4: this is the current figure, 0.75 (B16.9-2018 prints 19 mm). Older editions and the Anvil handbook print 7/16. Measure before you cut. NPS 14 is blank because the sources disagree.'+PRINT+soft(w)),
 ('bw-tee','Straight tee',[IN('C','Run, center to end'),IN('M','Outlet, center to end'),OD],lambda w:'On a straight tee C and M are the same in these sizes.'+PRINT+soft(w)),
 ('bw-redtee','Reducing tee',[IN('C','Run, center to end'),IN('M','Outlet, center to end')],lambda w:'Size is run x outlet. For runs NPS 14 and larger, B16.9 only recommends M, it does not require it, so measure the outlet.'+PRINT+soft(w)),
 ('bw-conc','Concentric reducer',[IN('H','End to end')],lambda w:'Size is large end x small end. Length goes by the large end.'+soft(w)),
 ('bw-ecc','Eccentric reducer',[IN('H','End to end')],lambda w:'Size is large end x small end. Same length as the concentric reducer. The Anvil handbook lists concentric only, so it is not counted here.'+soft(w)),
 ('bw-cap','Cap',[IN('E','Length'),OD],lambda w:'E is for STD and XS wall; Weldbend prints the same length for both. B16.9 allows a longer cap (E1) on heavier wall. Watch this on Sch 80 in NPS 10 and up, where Sch 80 is heavier than XS. Measure heavy-wall caps.'+soft(w))]
gaps=[
 '45° elbow NPS 14, center to end: left blank. Matco-Norca prints 8.70 in; three other tables (GoSurvey, CalcBasis, Pipe Ref) print 8.75 in. Probably a misprint on the Matco-Norca sheet, but not proven. Check the maker\'s sheet or measure.',
 '3/4 elbows: editions differ. Stored: 90° long radius 1.50 in, 45° 0.75 in (current). Older figure: 1-1/8 in and 7/16 in. A fitting on the shelf could be either.',
 'Caps heavier than XS wall (length E1, for example Sch 160 and XXS): blank. Only one search summary gave E1 values.',
 'Outlets and small ends under NPS 1/2 (1/2 x 3/8, 1/2 x 1/4, 3/4 x 3/8 tees; 3/4 x 3/8 and 1 x 3/8 reducers): left out, only one source lists each.',
 'Size pairs not in the reducing tee or reducer lists were not found in two sources. That does not mean nobody makes them.',
 'B16.9 dimension tolerances (how far a real fitting can be off these figures) are not included; they were not sourced.',
 'The ASME B16.9 standard itself was not read. Everything here comes from maker sheets and published copies of its tables.']
confirm=[
 'Center-to-end sizes against the maker\'s sheet or a tape on the actual fitting before cutting, above all 3/4 elbows and tee outlets on NPS 14 and larger runs.',
 'Fitting wall thickness, material grade and low-temperature impact rating for ammonia service against ASME B31.5, CSA B52 and the job spec. These tables give lengths only.',
 'Which way an eccentric reducer goes (flat side up or down) against the job drawings.',
 'Root gap for each weld against the welding procedure. These figures are to the end of the fitting and include no gap.']
