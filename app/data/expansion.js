export default {
 "id": "expansion",
 "sources": {
  "etb": {
   "title": "Piping Materials - Temperature Heat Expansion and Cooling Contraction (carbon and carbon molybdenum steel column)",
   "publisher": "Engineering ToolBox",
   "edition": "web page, names no standard",
   "url": "https://www.engineeringtoolbox.com/thermal-expansion-steam-pipes-d_358.html",
   "how": "Page downloaded and its table read by script."
  },
  "vic": {
   "title": "26.02 Calculating and Accommodating Pipe Line Thermal Growth",
   "publisher": "Victaulic",
   "edition": "manufacturer design data",
   "url": "https://assets.victaulic.com/assets/uploads/literature/26.02.pdf",
   "how": "Read through web search extracts; the PDF could not be opened from here. Its -40, -20, 0, 20, 32, 40, 60, 80 and 220 °F values are identical to the table used."
  },
  "grin": {
   "title": "Mechanical Products Installation Handbook IH-1000M, thermal movement table",
   "publisher": "Grinnell",
   "edition": "cites ASME B31.9, 0.00000633 in/in/°F",
   "url": "https://www.grinnell.com/e-catalog/IH-1000-M-Mechanical-Installation-Handbook/files/basic-html/page401.html",
   "how": "Read through web search extracts. Cross-check only."
  },
  "ee": {
   "title": "Thermal Expansion of Metal Pipe",
   "publisher": "Engineers Edge",
   "edition": "attributed to ASHRAE Fundamentals 2019 in one extract",
   "url": "https://www.engineersedge.com/heat_transfer/thermal_expansion_of_metal_pipe_15701.htm",
   "how": "Read through web search extracts. Cross-check only."
  },
  "b313": {
   "title": "Pipe expansion loops, carbon steel growth from 70 °F",
   "publisher": "EPCLand",
   "edition": "says it is derived from ASME B31.3 Appendix C",
   "url": "https://epcland.com/pipe-expansion-loops/",
   "how": "Read through web search extracts. Cross-check only, warm side only."
  }
 },
 "gaps": [
  "The ASME B31.5 expansion table could not be opened, so these are not B31.5 numbers.",
  "The -60 °F row has only one published table behind it. Every other row from -40 to 80 °F is the same in two publishers.",
  "Colder than -60 °F is left blank. The same table goes colder, but a trade article quoting ASME gives about 1.08 in per 100 ft from 70 to -100 °F where the table gives 1.21 in. They disagree, so neither is shown. If the ASME figure is right, this app slightly overstates shrink at the cold end.",
  "Published tables differ by up to 0.03 in per 100 ft on the rows compared, about 1/32 in. On a 300 ft run that is about 3/32 in."
 ],
 "confirm": [
  "Confirm pipe growth, loops, guides and anchors against ASME B31.5 and the job spec. The designer sets the design temperatures.",
  "Carbon steel only. Stainless moves about half as much again as carbon steel in the same published table."
 ],
 "tables": [
  {
   "id": "cs",
   "name": "Carbon steel pipe growth and shrink",
   "std": "Published manufacturer and web tables, not a B31 code table",
   "cls": "",
   "drawing": "",
   "dims": [
    {
     "key": "E",
     "label": "Growth per 100 ft from 70 °F",
     "unit": "in"
    }
   ],
   "rows": {
    "-60": {
     "E": -0.942
    },
    "-40": {
     "E": -0.802
    },
    "-20": {
     "E": -0.659
    },
    "0": {
     "E": -0.514
    },
    "20": {
     "E": -0.366
    },
    "32": {
     "E": -0.284
    },
    "40": {
     "E": -0.214
    },
    "60": {
     "E": -0.066
    },
    "70": {
     "E": 0
    },
    "80": {
     "E": 0.066
    },
    "100": {
     "E": 0.239
    },
    "120": {
     "E": 0.396
    },
    "140": {
     "E": 0.55
    },
    "160": {
     "E": 0.686
    },
    "180": {
     "E": 0.846
    },
    "200": {
     "E": 1.006
    },
    "212": {
     "E": 1.096
    },
    "220": {
     "E": 1.166
    },
    "240": {
     "E": 1.326
    },
    "260": {
     "E": 1.506
    },
    "280": {
     "E": 1.666
    },
    "300": {
     "E": 1.836
    }
   },
   "sources": [
    "etb",
    "vic",
    "grin",
    "ee",
    "b313"
   ],
   "check": "computed",
   "note": "The published table starts at 0 °F. We moved the zero to 70 °F by taking off 0.514 in, which is halfway between its 60 °F and 80 °F values. Minus means the pipe gets shorter. Values are inches per 100 ft of straight, unrestrained carbon steel pipe."
  }
 ]
};
