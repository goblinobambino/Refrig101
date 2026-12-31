export default {
 "id": "pipe",
 "sources": {
  "quetzal": {
   "title": "Quetzal piping library, tablez/Pipe_SCH-*.csv",
   "publisher": "EdgarJRobles/quetzal (GitHub)",
   "edition": "commit f875515",
   "url": "https://github.com/EdgarJRobles/quetzal/tree/main/tablez",
   "how": "file downloaded and read by script"
  },
  "fluids": {
   "title": "fluids 1.x, fluids.piping schedule tables",
   "publisher": "Caleb Bell (PyPI)",
   "edition": "cites ASME B36.10M-2004",
   "url": "https://pypi.org/project/fluids/",
   "how": "package installed and read by script"
  },
  "etb": {
   "title": "Steel pipe dimensions and wall tables",
   "publisher": "Engineering ToolBox",
   "edition": "pages d_43, d_305, d_1337",
   "url": "https://www.engineeringtoolbox.com/steel-pipes-dimensions-d_43.html",
   "how": "pages opened and every wall and OD compared by script, no mismatches"
  },
  "wiki": {
   "title": "Nominal Pipe Size",
   "publisher": "Wikipedia",
   "edition": "cites ASME B36.10M",
   "url": "https://en.wikipedia.org/wiki/Nominal_Pipe_Size",
   "how": "page opened and every wall and OD compared by script, no mismatches"
  }
 },
 "gaps": [
  "NPS 2-1/2 Sch 120 and NPS 3 Sch 120: only one page lists them, so they are left out.",
  "Schedule 5: Engineering ToolBox and Wikipedia print these walls only as stainless 5S. The carbon Sch 5 label rests on the two software tables."
 ],
 "confirm": [
  "Pipe wall is nominal. Mill tolerance (commonly minus 12.5% on seamless) and corrosion allowance are not taken off. Confirm the schedule against the job spec and ASME B31.5."
 ],
 "check": "two-source",
 "std": "ASME B36.10M",
 "sizes": [
  {
   "nps": "1/8",
   "od": 0.405,
   "walls": [
    {
     "sch": [
      "10"
     ],
     "t": 0.049
    },
    {
     "sch": [
      "30"
     ],
     "t": 0.057
    },
    {
     "sch": [
      "40",
      "STD"
     ],
     "t": 0.068
    },
    {
     "sch": [
      "80",
      "XS"
     ],
     "t": 0.095
    }
   ]
  },
  {
   "nps": "1/4",
   "od": 0.54,
   "walls": [
    {
     "sch": [
      "10"
     ],
     "t": 0.065
    },
    {
     "sch": [
      "30"
     ],
     "t": 0.073
    },
    {
     "sch": [
      "40",
      "STD"
     ],
     "t": 0.088
    },
    {
     "sch": [
      "80",
      "XS"
     ],
     "t": 0.119
    }
   ]
  },
  {
   "nps": "3/8",
   "od": 0.675,
   "walls": [
    {
     "sch": [
      "10"
     ],
     "t": 0.065
    },
    {
     "sch": [
      "30"
     ],
     "t": 0.073
    },
    {
     "sch": [
      "40",
      "STD"
     ],
     "t": 0.091
    },
    {
     "sch": [
      "80",
      "XS"
     ],
     "t": 0.126
    }
   ]
  },
  {
   "nps": "1/2",
   "od": 0.84,
   "walls": [
    {
     "sch": [
      "5"
     ],
     "t": 0.065
    },
    {
     "sch": [
      "10"
     ],
     "t": 0.083
    },
    {
     "sch": [
      "30"
     ],
     "t": 0.095
    },
    {
     "sch": [
      "40",
      "STD"
     ],
     "t": 0.109
    },
    {
     "sch": [
      "80",
      "XS"
     ],
     "t": 0.147
    },
    {
     "sch": [
      "160"
     ],
     "t": 0.188
    },
    {
     "sch": [
      "XXS"
     ],
     "t": 0.294
    }
   ]
  },
  {
   "nps": "3/4",
   "od": 1.05,
   "walls": [
    {
     "sch": [
      "5"
     ],
     "t": 0.065
    },
    {
     "sch": [
      "10"
     ],
     "t": 0.083
    },
    {
     "sch": [
      "30"
     ],
     "t": 0.095
    },
    {
     "sch": [
      "40",
      "STD"
     ],
     "t": 0.113
    },
    {
     "sch": [
      "80",
      "XS"
     ],
     "t": 0.154
    },
    {
     "sch": [
      "160"
     ],
     "t": 0.219
    },
    {
     "sch": [
      "XXS"
     ],
     "t": 0.308
    }
   ]
  },
  {
   "nps": "1",
   "od": 1.315,
   "walls": [
    {
     "sch": [
      "5"
     ],
     "t": 0.065
    },
    {
     "sch": [
      "10"
     ],
     "t": 0.109
    },
    {
     "sch": [
      "30"
     ],
     "t": 0.114
    },
    {
     "sch": [
      "40",
      "STD"
     ],
     "t": 0.133
    },
    {
     "sch": [
      "80",
      "XS"
     ],
     "t": 0.179
    },
    {
     "sch": [
      "160"
     ],
     "t": 0.25
    },
    {
     "sch": [
      "XXS"
     ],
     "t": 0.358
    }
   ]
  },
  {
   "nps": "1-1/4",
   "od": 1.66,
   "walls": [
    {
     "sch": [
      "5"
     ],
     "t": 0.065
    },
    {
     "sch": [
      "10"
     ],
     "t": 0.109
    },
    {
     "sch": [
      "30"
     ],
     "t": 0.117
    },
    {
     "sch": [
      "40",
      "STD"
     ],
     "t": 0.14
    },
    {
     "sch": [
      "80",
      "XS"
     ],
     "t": 0.191
    },
    {
     "sch": [
      "160"
     ],
     "t": 0.25
    },
    {
     "sch": [
      "XXS"
     ],
     "t": 0.382
    }
   ]
  },
  {
   "nps": "1-1/2",
   "od": 1.9,
   "walls": [
    {
     "sch": [
      "5"
     ],
     "t": 0.065
    },
    {
     "sch": [
      "10"
     ],
     "t": 0.109
    },
    {
     "sch": [
      "30"
     ],
     "t": 0.125
    },
    {
     "sch": [
      "40",
      "STD"
     ],
     "t": 0.145
    },
    {
     "sch": [
      "80",
      "XS"
     ],
     "t": 0.2
    },
    {
     "sch": [
      "160"
     ],
     "t": 0.281
    },
    {
     "sch": [
      "XXS"
     ],
     "t": 0.4
    }
   ]
  },
  {
   "nps": "2",
   "od": 2.375,
   "walls": [
    {
     "sch": [
      "5"
     ],
     "t": 0.065
    },
    {
     "sch": [
      "10"
     ],
     "t": 0.109
    },
    {
     "sch": [
      "30"
     ],
     "t": 0.125
    },
    {
     "sch": [
      "40",
      "STD"
     ],
     "t": 0.154
    },
    {
     "sch": [
      "80",
      "XS"
     ],
     "t": 0.218
    },
    {
     "sch": [
      "160"
     ],
     "t": 0.344
    },
    {
     "sch": [
      "XXS"
     ],
     "t": 0.436
    }
   ]
  },
  {
   "nps": "2-1/2",
   "od": 2.875,
   "walls": [
    {
     "sch": [
      "5"
     ],
     "t": 0.083
    },
    {
     "sch": [
      "10"
     ],
     "t": 0.12
    },
    {
     "sch": [
      "30"
     ],
     "t": 0.188
    },
    {
     "sch": [
      "40",
      "STD"
     ],
     "t": 0.203
    },
    {
     "sch": [
      "80",
      "XS"
     ],
     "t": 0.276
    },
    {
     "sch": [
      "160"
     ],
     "t": 0.375
    },
    {
     "sch": [
      "XXS"
     ],
     "t": 0.552
    }
   ]
  },
  {
   "nps": "3",
   "od": 3.5,
   "walls": [
    {
     "sch": [
      "5"
     ],
     "t": 0.083
    },
    {
     "sch": [
      "10"
     ],
     "t": 0.12
    },
    {
     "sch": [
      "30"
     ],
     "t": 0.188
    },
    {
     "sch": [
      "40",
      "STD"
     ],
     "t": 0.216
    },
    {
     "sch": [
      "80",
      "XS"
     ],
     "t": 0.3
    },
    {
     "sch": [
      "160"
     ],
     "t": 0.438
    },
    {
     "sch": [
      "XXS"
     ],
     "t": 0.6
    }
   ]
  },
  {
   "nps": "3-1/2",
   "od": 4.0,
   "walls": [
    {
     "sch": [
      "5"
     ],
     "t": 0.083
    },
    {
     "sch": [
      "10"
     ],
     "t": 0.12
    },
    {
     "sch": [
      "30"
     ],
     "t": 0.188
    },
    {
     "sch": [
      "40",
      "STD"
     ],
     "t": 0.226
    },
    {
     "sch": [
      "80",
      "XS"
     ],
     "t": 0.318
    },
    {
     "sch": [
      "XXS"
     ],
     "t": 0.636
    }
   ]
  },
  {
   "nps": "4",
   "od": 4.5,
   "walls": [
    {
     "sch": [
      "5"
     ],
     "t": 0.083
    },
    {
     "sch": [
      "10"
     ],
     "t": 0.12
    },
    {
     "sch": [
      "30"
     ],
     "t": 0.188
    },
    {
     "sch": [
      "40",
      "STD"
     ],
     "t": 0.237
    },
    {
     "sch": [
      "80",
      "XS"
     ],
     "t": 0.337
    },
    {
     "sch": [
      "120"
     ],
     "t": 0.438
    },
    {
     "sch": [
      "160"
     ],
     "t": 0.531
    },
    {
     "sch": [
      "XXS"
     ],
     "t": 0.674
    }
   ]
  },
  {
   "nps": "5",
   "od": 5.563,
   "walls": [
    {
     "sch": [
      "5"
     ],
     "t": 0.109
    },
    {
     "sch": [
      "10"
     ],
     "t": 0.134
    },
    {
     "sch": [
      "40",
      "STD"
     ],
     "t": 0.258
    },
    {
     "sch": [
      "80",
      "XS"
     ],
     "t": 0.375
    },
    {
     "sch": [
      "120"
     ],
     "t": 0.5
    },
    {
     "sch": [
      "160"
     ],
     "t": 0.625
    },
    {
     "sch": [
      "XXS"
     ],
     "t": 0.75
    }
   ]
  },
  {
   "nps": "6",
   "od": 6.625,
   "walls": [
    {
     "sch": [
      "5"
     ],
     "t": 0.109
    },
    {
     "sch": [
      "10"
     ],
     "t": 0.134
    },
    {
     "sch": [
      "40",
      "STD"
     ],
     "t": 0.28
    },
    {
     "sch": [
      "80",
      "XS"
     ],
     "t": 0.432
    },
    {
     "sch": [
      "120"
     ],
     "t": 0.562
    },
    {
     "sch": [
      "160"
     ],
     "t": 0.719
    },
    {
     "sch": [
      "XXS"
     ],
     "t": 0.864
    }
   ]
  },
  {
   "nps": "8",
   "od": 8.625,
   "walls": [
    {
     "sch": [
      "5"
     ],
     "t": 0.109
    },
    {
     "sch": [
      "10"
     ],
     "t": 0.148
    },
    {
     "sch": [
      "20"
     ],
     "t": 0.25
    },
    {
     "sch": [
      "30"
     ],
     "t": 0.277
    },
    {
     "sch": [
      "40",
      "STD"
     ],
     "t": 0.322
    },
    {
     "sch": [
      "60"
     ],
     "t": 0.406
    },
    {
     "sch": [
      "80",
      "XS"
     ],
     "t": 0.5
    },
    {
     "sch": [
      "100"
     ],
     "t": 0.594
    },
    {
     "sch": [
      "120"
     ],
     "t": 0.719
    },
    {
     "sch": [
      "140"
     ],
     "t": 0.812
    },
    {
     "sch": [
      "XXS"
     ],
     "t": 0.875
    },
    {
     "sch": [
      "160"
     ],
     "t": 0.906
    }
   ]
  },
  {
   "nps": "10",
   "od": 10.75,
   "walls": [
    {
     "sch": [
      "5"
     ],
     "t": 0.134
    },
    {
     "sch": [
      "10"
     ],
     "t": 0.165
    },
    {
     "sch": [
      "20"
     ],
     "t": 0.25
    },
    {
     "sch": [
      "30"
     ],
     "t": 0.307
    },
    {
     "sch": [
      "40",
      "STD"
     ],
     "t": 0.365
    },
    {
     "sch": [
      "60",
      "XS"
     ],
     "t": 0.5
    },
    {
     "sch": [
      "80"
     ],
     "t": 0.594
    },
    {
     "sch": [
      "100"
     ],
     "t": 0.719
    },
    {
     "sch": [
      "120"
     ],
     "t": 0.844
    },
    {
     "sch": [
      "140",
      "XXS"
     ],
     "t": 1.0
    },
    {
     "sch": [
      "160"
     ],
     "t": 1.125
    }
   ]
  },
  {
   "nps": "12",
   "od": 12.75,
   "walls": [
    {
     "sch": [
      "5"
     ],
     "t": 0.156
    },
    {
     "sch": [
      "10"
     ],
     "t": 0.18
    },
    {
     "sch": [
      "20"
     ],
     "t": 0.25
    },
    {
     "sch": [
      "30"
     ],
     "t": 0.33
    },
    {
     "sch": [
      "STD"
     ],
     "t": 0.375
    },
    {
     "sch": [
      "40"
     ],
     "t": 0.406
    },
    {
     "sch": [
      "XS"
     ],
     "t": 0.5
    },
    {
     "sch": [
      "60"
     ],
     "t": 0.562
    },
    {
     "sch": [
      "80"
     ],
     "t": 0.688
    },
    {
     "sch": [
      "100"
     ],
     "t": 0.844
    },
    {
     "sch": [
      "120",
      "XXS"
     ],
     "t": 1.0
    },
    {
     "sch": [
      "140"
     ],
     "t": 1.125
    },
    {
     "sch": [
      "160"
     ],
     "t": 1.312
    }
   ]
  },
  {
   "nps": "14",
   "od": 14.0,
   "walls": [
    {
     "sch": [
      "5"
     ],
     "t": 0.156
    },
    {
     "sch": [
      "10"
     ],
     "t": 0.25
    },
    {
     "sch": [
      "20"
     ],
     "t": 0.312
    },
    {
     "sch": [
      "30",
      "STD"
     ],
     "t": 0.375
    },
    {
     "sch": [
      "40"
     ],
     "t": 0.438
    },
    {
     "sch": [
      "XS"
     ],
     "t": 0.5
    },
    {
     "sch": [
      "60"
     ],
     "t": 0.594
    },
    {
     "sch": [
      "80"
     ],
     "t": 0.75
    },
    {
     "sch": [
      "100"
     ],
     "t": 0.938
    },
    {
     "sch": [
      "120"
     ],
     "t": 1.094
    },
    {
     "sch": [
      "140"
     ],
     "t": 1.25
    },
    {
     "sch": [
      "160"
     ],
     "t": 1.406
    }
   ]
  },
  {
   "nps": "16",
   "od": 16.0,
   "walls": [
    {
     "sch": [
      "5"
     ],
     "t": 0.165
    },
    {
     "sch": [
      "10"
     ],
     "t": 0.25
    },
    {
     "sch": [
      "20"
     ],
     "t": 0.312
    },
    {
     "sch": [
      "30",
      "STD"
     ],
     "t": 0.375
    },
    {
     "sch": [
      "40",
      "XS"
     ],
     "t": 0.5
    },
    {
     "sch": [
      "60"
     ],
     "t": 0.656
    },
    {
     "sch": [
      "80"
     ],
     "t": 0.844
    },
    {
     "sch": [
      "100"
     ],
     "t": 1.031
    },
    {
     "sch": [
      "120"
     ],
     "t": 1.219
    },
    {
     "sch": [
      "140"
     ],
     "t": 1.438
    },
    {
     "sch": [
      "160"
     ],
     "t": 1.594
    }
   ]
  },
  {
   "nps": "18",
   "od": 18.0,
   "walls": [
    {
     "sch": [
      "5"
     ],
     "t": 0.165
    },
    {
     "sch": [
      "10"
     ],
     "t": 0.25
    },
    {
     "sch": [
      "20"
     ],
     "t": 0.312
    },
    {
     "sch": [
      "STD"
     ],
     "t": 0.375
    },
    {
     "sch": [
      "30"
     ],
     "t": 0.438
    },
    {
     "sch": [
      "XS"
     ],
     "t": 0.5
    },
    {
     "sch": [
      "40"
     ],
     "t": 0.562
    },
    {
     "sch": [
      "60"
     ],
     "t": 0.75
    },
    {
     "sch": [
      "80"
     ],
     "t": 0.938
    },
    {
     "sch": [
      "100"
     ],
     "t": 1.156
    },
    {
     "sch": [
      "120"
     ],
     "t": 1.375
    },
    {
     "sch": [
      "140"
     ],
     "t": 1.562
    },
    {
     "sch": [
      "160"
     ],
     "t": 1.781
    }
   ]
  },
  {
   "nps": "20",
   "od": 20.0,
   "walls": [
    {
     "sch": [
      "5"
     ],
     "t": 0.188
    },
    {
     "sch": [
      "10"
     ],
     "t": 0.25
    },
    {
     "sch": [
      "20",
      "STD"
     ],
     "t": 0.375
    },
    {
     "sch": [
      "30",
      "XS"
     ],
     "t": 0.5
    },
    {
     "sch": [
      "40"
     ],
     "t": 0.594
    },
    {
     "sch": [
      "60"
     ],
     "t": 0.812
    },
    {
     "sch": [
      "80"
     ],
     "t": 1.031
    },
    {
     "sch": [
      "100"
     ],
     "t": 1.281
    },
    {
     "sch": [
      "120"
     ],
     "t": 1.5
    },
    {
     "sch": [
      "140"
     ],
     "t": 1.75
    },
    {
     "sch": [
      "160"
     ],
     "t": 1.969
    }
   ]
  },
  {
   "nps": "24",
   "od": 24.0,
   "walls": [
    {
     "sch": [
      "5"
     ],
     "t": 0.218
    },
    {
     "sch": [
      "10"
     ],
     "t": 0.25
    },
    {
     "sch": [
      "20",
      "STD"
     ],
     "t": 0.375
    },
    {
     "sch": [
      "XS"
     ],
     "t": 0.5
    },
    {
     "sch": [
      "30"
     ],
     "t": 0.562
    },
    {
     "sch": [
      "40"
     ],
     "t": 0.688
    },
    {
     "sch": [
      "60"
     ],
     "t": 0.969
    },
    {
     "sch": [
      "80"
     ],
     "t": 1.219
    },
    {
     "sch": [
      "100"
     ],
     "t": 1.531
    },
    {
     "sch": [
      "120"
     ],
     "t": 1.812
    },
    {
     "sch": [
      "140"
     ],
     "t": 2.062
    },
    {
     "sch": [
      "160"
     ],
     "t": 2.344
    }
   ]
  }
 ]
};
