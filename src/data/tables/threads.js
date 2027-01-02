// ASME B1.20.1 NPT threads. Every number has its evidence in tools/evidence/threads.json: change both together. A blank (null) was not verified.
export default {
 "id": "threads",
 "sources": {
  "anvilhb": {"title":"Pipe Fitters Handbook","publisher":"Anvil International","edition":"November 2015","url":"https://s3.amazonaws.com/kennypipe/kennypipe/content/1286_Anvil_International_0560018889_Catalog.pdf","how":"PDF downloaded and read: National Pipe Thread Standards table and the \"Normal for Tight Joints\" table. States ASME B1.20.1-1983 (R2006)."},
  "siam": {"title":"Packing lists and specification standard, malleable iron pipe fittings","publisher":"Siam Fittings Co.","edition":"Doc S-MWH.-R.08, 2 Oct 2009","url":"https://iprocure-live.s3.ap-south-1.amazonaws.com/Products/catalogs/1758609147059-SA%20-%20c.pdf","how":"PDF downloaded, tables and drawings read. Fittings in mm to ASME B16.3. Page 21 reprints the ANSI/ASME B1.20.1-1983 thread table in inches, to 6 in."},
  "wiki": {"title":"National pipe thread","publisher":"Wikipedia","edition":"cites Machinery's Handbook, 25th edition","url":"https://en.wikipedia.org/wiki/National_pipe_thread","how":"Page downloaded, hand-tight and effective thread columns read."},
  "etb": {"title":"NPT - National Pipe Taper Threads","publisher":"The Engineering ToolBox","edition":"web page","url":"https://www.engineeringtoolbox.com/npt-national-pipe-taper-threads-d_750.html","how":"Page downloaded. Threads per inch, and its own approximate make-up lengths, read."},
  "bonomi": {"title":"TDS 0017, Assembling NPT Pipe Threads","publisher":"Bonomi Industries","edition":"April 2022 upload","url":"https://www.bonomiindustries.com/sites/default/files/2022-04/TDS0017.pdf","how":"Read through web-search extracts of the page, not opened directly. Says the B1.20.1 thread leaves room for 3 wrench turns to 2 in and 2 turns above. For assembly it recommends less: 1.5 to 2.5 turns to 2 in, 1.5 to 2 turns on 2-1/2 to 4 in."}
 },
 "gaps": [
  "The full text of ASME B1.20.1, and any edition after 1983 (R2006), was not read. The figures come from makers and handbooks that reprint it.",
  "The Anvil handbook prints API hand-tight lengths for 1/8 and 1/4 in and says so. Those two were not used.",
  "EN against published make-up tables, EN minus theirs, in inches (Anvil / Engineering ToolBox). 1/2: +0.03 / +0.10. 3/4: -0.01 / +0.05. 1: -0.03 / +0.10. 1-1/4 and 1-1/2: -0.01 / +0.12. 2: -0.05 / +0.07. 3: +0.02 / +0.02. 4: -0.03 / +0.03. 6: -0.10 / +0.02."
 ],
 "confirm": [
  "Thread make-up is an average, not a promise. Check one made-up joint against EN before cutting to the 1/16.",
  "Check that threaded joints are allowed at your size, pressure and service in CSA B52, ASME B31.5 and the job spec. This app has not read those limits.",
  "Bonomi, a valve maker, recommends 1.5 to 2.5 wrench turns up to 2 in, fewer than the 3 turns in EN. Fewer turns means less make-up and a longer assembly than worked out here.",
  "Alberta: building, repairing or altering threaded refrigerant piping has to be done by a company holding an ABSA certificate of authorization, the same as welded piping (ABSA AB-538)."
 ],
 "tables": [
  {"id": "npt",
   "name": "NPT pipe thread",
   "std": "ASME B1.20.1",
   "cls": "NPT",
   "drawing": "",
   "dims": [{"key":"TPI","label":"Threads per inch","unit":"tpi"},{"key":"EN","label":"Thread make-up into the fitting, worked out (L1 + L3)","unit":"in"},{"key":"L1","label":"Hand-tight engagement (L1)","unit":"in"},{"key":"L3","label":"Wrench make-up (L3)","unit":"in"},{"key":"L2","label":"Effective thread length (L2)","unit":"in"}],
   "sources": ["anvilhb","wiki","siam","bonomi","etb"],
   "check": "two-source",
   "note": "Check make-up on one joint with your own die and fitting first. EN is worked out: L1 (hand tight) plus L3 (wrench: 3 turns to 2 in, 2 turns above). Against published make-up tables, EN runs from about 0.10 in shorter to 0.03 in longer than Anvil's, and up to about 0.12 in longer than Engineering ToolBox's.",
   "rows": {
    "1/8": {"TPI":27,"EN":0.2726,"L1":0.1615,"L3":0.1111,"L2":0.2639},
    "1/4": {"TPI":18,"EN":0.3945,"L1":0.2278,"L3":0.1667,"L2":0.4018},
    "3/8": {"TPI":18,"EN":0.4067,"L1":0.24,"L3":0.1667,"L2":0.4078},
    "1/2": {"TPI":14,"EN":0.5343,"L1":0.32,"L3":0.2143,"L2":0.5337},
    "3/4": {"TPI":14,"EN":0.5533,"L1":0.339,"L3":0.2143,"L2":0.5457},
    "1": {"TPI":11.5,"EN":0.6609,"L1":0.4,"L3":0.2609,"L2":0.6828},
    "1-1/4": {"TPI":11.5,"EN":0.6809,"L1":0.42,"L3":0.2609,"L2":0.7068},
    "1-1/2": {"TPI":11.5,"EN":0.6809,"L1":0.42,"L3":0.2609,"L2":0.7235},
    "2": {"TPI":11.5,"EN":0.6969,"L1":0.436,"L3":0.2609,"L2":0.7565},
    "2-1/2": {"TPI":8,"EN":0.932,"L1":0.682,"L3":0.25,"L2":1.1375},
    "3": {"TPI":8,"EN":1.016,"L1":0.766,"L3":0.25,"L2":1.2},
    "3-1/2": {"TPI":8,"EN":1.071,"L1":0.821,"L3":0.25,"L2":1.25},
    "4": {"TPI":8,"EN":1.094,"L1":0.844,"L3":0.25,"L2":1.3},
    "5": {"TPI":8,"EN":1.187,"L1":0.937,"L3":0.25,"L2":1.4063},
    "6": {"TPI":8,"EN":1.208,"L1":0.958,"L3":0.25,"L2":1.5125},
    "8": {"TPI":8,"EN":1.313,"L1":1.063,"L3":0.25,"L2":1.7125},
    "10": {"TPI":8,"EN":1.46,"L1":1.21,"L3":0.25,"L2":1.925},
    "12": {"TPI":8,"EN":1.61,"L1":1.36,"L3":0.25,"L2":2.125},
    "14": {"TPI":8,"EN":1.812,"L1":1.562,"L3":0.25,"L2":2.25},
    "16": {"TPI":8,"EN":2.062,"L1":1.812,"L3":0.25,"L2":2.45},
    "18": {"TPI":8,"EN":2.25,"L1":2,"L3":0.25,"L2":2.65},
    "20": {"TPI":8,"EN":2.375,"L1":2.125,"L3":0.25,"L2":2.85},
    "24": {"TPI":8,"EN":2.625,"L1":2.375,"L3":0.25,"L2":3.25}
   }}
 ]
};
