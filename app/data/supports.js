export default {
 "id": "supports",
 "sources": {
  "iiar": {
   "title": "IIAR 2 public review draft PR2, Appendix F (informative), Table F.1 Recommended Maximum Spacing of Hangers and Minimum Rod Size",
   "publisher": "International Institute of All-Natural Refrigeration",
   "edition": "Public review draft, adapted from MSS SP-58-2018",
   "url": "https://web.iiar.org/iiar/standards/iiar_2/IIAR_PR2.pdf",
   "how": "Read through web search extracts of the page; the page itself could not be opened from here. The same rows came back in four separate searches."
  },
  "iiar14": {
   "title": "IIAR 2-2014 Table F.1 (unofficial copy, posted under the title \"IIAR PR2\")",
   "publisher": "IIAR, copy hosted on Scribd",
   "edition": "2014, adapted from MSS SP-58-2009",
   "url": "https://www.scribd.com/document/379090753/IIAR-PR2",
   "how": "Read through web search extracts of the page; the page itself could not be opened from here. NPS 5 and 6 came back in two searches, NPS 18 and 20 in one."
  },
  "ashrae": {
   "title": "ASHRAE Refrigeration Handbook, Chapter 2 Ammonia Refrigeration Systems",
   "publisher": "ASHRAE",
   "edition": "2022, I-P",
   "url": "https://handbook.ashrae.org/Handbooks/R22/IP/R22_Ch02/R22_ch02_ip.aspx",
   "how": "Read through web search extracts of the page; the page itself could not be opened from here. Used only for the \"8 to 10 ft\" and \"within 2 ft\" wording in the notes."
  },
  "sts": {
   "title": "Pipe Hanger Spacing: B31.1 Support Span Chart by Size",
   "publisher": "STS Industrial",
   "edition": "cites ASME B31.1 Table 121.5-1",
   "url": "https://www.stsindustrial.com/faqs/pipe-supports/pipe-hanger-spacing",
   "how": "Read through web search extracts of the page; the page itself could not be opened from here."
  },
  "etb": {
   "title": "Horizontal Pipe Hanger Supports - Spacing and Rod Size",
   "publisher": "Engineering ToolBox",
   "edition": "web page, names no standard",
   "url": "https://www.engineeringtoolbox.com/piping-support-d_362.html",
   "how": "Page downloaded and its table read by script."
  }
 },
 "gaps": [
  "ASME B31.5 and CSA B52: neither support table could be opened, so no number here comes from the refrigeration code or the Canadian code.",
  "IIAR 2 spacing for NPS 8, 10, 12, 14, 16 and 24: those rows never showed in anything we could read. The B31.1 or general table shows instead, under its own name.",
  "NPS 18 hanger rod: IIAR 2-2014 copy says 1-1/4 in, the general table says 1 in. Left blank.",
  "NPS 3-1/2: no source lists it. Left blank.",
  "Hanger rod size for NPS 8 to 16 and NPS 24: no source tied to a named standard was readable. Left blank.",
  "NPS 2-1/2: the draft and the 2014 copy both say 11 ft, but one search said another IIAR draft shows 10 ft. 11 ft is shown because two IIAR texts and the general table agree."
 ],
 "confirm": [
  "Check spacing and rod size against ASME B31.5, CSA B52, the printed IIAR 2 and the job spec before hanging pipe. The job spec wins if it is tighter.",
  "These are bare maximums for straight pipe. Insulation, frost and ice, valves, flanges, wind, seismic and hot gas thermal movement all call for closer supports.",
  "The B31.1 numbers are from the power piping code. They are not refrigeration code values."
 ],
 "tables": [
  {
   "id": "iiar2",
   "name": "Ammonia steel pipe, NPS 4 and smaller",
   "std": "IIAR 2 Table F.1, public review draft",
   "cls": "",
   "drawing": "",
   "dims": [
    {
     "key": "S",
     "label": "Max support spacing",
     "unit": "ft"
    },
    {
     "key": "ROD",
     "label": "Min hanger rod",
     "unit": "in"
    }
   ],
   "rows": {
    "1/8": {
     "S": 7,
     "ROD": 0.375
    },
    "1/4": {
     "S": 7,
     "ROD": 0.375
    },
    "3/8": {
     "S": 7,
     "ROD": 0.375
    },
    "1/2": {
     "S": 7,
     "ROD": 0.375
    },
    "3/4": {
     "S": 7,
     "ROD": 0.375
    },
    "1": {
     "S": 7,
     "ROD": 0.375
    },
    "1-1/4": {
     "S": 9,
     "ROD": 0.375
    },
    "1-1/2": {
     "S": 9,
     "ROD": 0.375
    },
    "2": {
     "S": 10,
     "ROD": 0.375
    },
    "2-1/2": {
     "S": 11,
     "ROD": 0.5
    },
    "3": {
     "S": 12,
     "ROD": 0.5
    },
    "4": {
     "S": 14,
     "ROD": 0.625
    }
   },
   "sources": [
    "iiar",
    "ashrae",
    "etb"
   ],
   "check": "one-source",
   "note": "From the public review draft of IIAR 2, not the final printed standard. IIAR says its table is adapted from MSS SP-58 and leaves out seismic, thermal and other dynamic loads. The spans match the water-filled column of a general trade table, where that table lists the size. The ASHRAE ammonia chapter is tighter: hangers no more than 8 to 10 ft apart depending on pipe size, and one within 2 ft of any change in direction. Use the tighter figure unless the job spec says otherwise. Straight pipe only: valves, flanges and risers need their own support."
  },
  {
   "id": "iiar2-2014",
   "name": "Ammonia steel pipe, larger sizes (2014 edition)",
   "std": "IIAR 2-2014 Table F.1, unofficial copy",
   "cls": "",
   "drawing": "",
   "dims": [
    {
     "key": "S",
     "label": "Max support spacing",
     "unit": "ft"
    },
    {
     "key": "ROD",
     "label": "Min hanger rod",
     "unit": "in"
    }
   ],
   "rows": {
    "5": {
     "S": 16,
     "ROD": 0.625
    },
    "6": {
     "S": 17,
     "ROD": 0.75
    },
    "18": {
     "S": 28,
     "ROD": null
    },
    "20": {
     "S": 30,
     "ROD": 1.25
    }
   },
   "sources": [
    "iiar14",
    "ashrae",
    "etb"
   ],
   "check": "one-source",
   "note": "From an unofficial copy of the 2014 edition, so treat it as a guide until checked against the real book. IIAR says any span over 12 ft on NPS 4 and larger must be confirmed for concentrated, seismic, thermal and other dynamic loads. The ASHRAE ammonia chapter is tighter: no more than 8 to 10 ft apart, and one within 2 ft of any change in direction."
  },
  {
   "id": "b311-water",
   "name": "Steel pipe full of liquid (power piping code)",
   "std": "ASME B31.1 Table 121.5-1",
   "cls": "",
   "drawing": "",
   "dims": [
    {
     "key": "S",
     "label": "Max spacing, water-filled",
     "unit": "ft"
    }
   ],
   "rows": {
    "1": {
     "S": 7
    },
    "2": {
     "S": 10
    },
    "3": {
     "S": 12
    },
    "4": {
     "S": 14
    },
    "6": {
     "S": 17
    },
    "8": {
     "S": 19
    },
    "12": {
     "S": 23
    },
    "16": {
     "S": 27
    },
    "20": {
     "S": 30
    },
    "24": {
     "S": 32
    }
   },
   "sources": [
    "sts",
    "etb"
   ],
   "check": "two-source",
   "note": "Horizontal straight pipe, standard weight or heavier, up to 750 °F. Worked out for 2,300 psi bending stress and 0.1 in sag, insulated pipe. Not for spans with valves, flanges or other concentrated loads. This is the power piping code, not the refrigeration code. Pipe full of water: use this one for liquid lines."
  },
  {
   "id": "b311-gas",
   "name": "Steel pipe carrying gas (power piping code)",
   "std": "ASME B31.1 Table 121.5-1",
   "cls": "",
   "drawing": "",
   "dims": [
    {
     "key": "S",
     "label": "Max spacing, steam, gas or air",
     "unit": "ft"
    }
   ],
   "rows": {
    "1": {
     "S": 9
    },
    "2": {
     "S": 13
    },
    "3": {
     "S": 15
    },
    "4": {
     "S": 17
    },
    "6": {
     "S": 21
    },
    "8": {
     "S": 24
    },
    "12": {
     "S": 30
    },
    "16": {
     "S": 35
    },
    "20": {
     "S": 39
    },
    "24": {
     "S": 42
    }
   },
   "sources": [
    "sts",
    "etb"
   ],
   "check": "two-source",
   "note": "Horizontal straight pipe, standard weight or heavier, up to 750 °F. Worked out for 2,300 psi bending stress and 0.1 in sag, insulated pipe. Not for spans with valves, flanges or other concentrated loads. This is the power piping code, not the refrigeration code. Dry gas only: a suction or relief line that can hold liquid, oil or frost weighs more."
  },
  {
   "id": "trade-water",
   "name": "Steel pipe full of liquid, in-between sizes",
   "std": "General trade table, no standard named",
   "cls": "",
   "drawing": "",
   "dims": [
    {
     "key": "S",
     "label": "Max spacing, water-filled",
     "unit": "ft"
    }
   ],
   "rows": {
    "1/2": {
     "S": 7
    },
    "3/4": {
     "S": 7
    },
    "1-1/2": {
     "S": 9
    },
    "2-1/2": {
     "S": 11
    },
    "10": {
     "S": 22
    },
    "14": {
     "S": 25
    },
    "18": {
     "S": 28
    }
   },
   "sources": [
    "etb"
   ],
   "check": "one-source",
   "note": "Only the sizes the B31.1 table above does not list. The page does not say which standard it comes from. Not for spans with valves, flanges or other concentrated loads."
  },
  {
   "id": "trade-gas",
   "name": "Steel pipe carrying steam, in-between sizes",
   "std": "General trade table, no standard named",
   "cls": "",
   "drawing": "",
   "dims": [
    {
     "key": "S",
     "label": "Max spacing, steam-filled",
     "unit": "ft"
    }
   ],
   "rows": {
    "1/2": {
     "S": 8
    },
    "3/4": {
     "S": 9
    },
    "1-1/2": {
     "S": 12
    },
    "2-1/2": {
     "S": 14
    },
    "10": {
     "S": 26
    },
    "14": {
     "S": 32
    },
    "18": {
     "S": 37
    }
   },
   "sources": [
    "etb"
   ],
   "check": "one-source",
   "note": "Only the sizes the B31.1 table above does not list. The page does not say which standard it comes from. Not for spans with valves, flanges or other concentrated loads."
  }
 ]
};
