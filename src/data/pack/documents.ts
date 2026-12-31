/** Made by tools/make_samples.py. Do not edit by hand: the text must match the PDFs in public/samples.
 *  Samples only. No document is attached to a real maker. */
import type {Pack} from '../../db/types';

export const documents: Pack['documents'] = [
 {
  "id": "sample-service-manual",
  "title": "Sample screw compressor service manual",
  "type": "service",
  "manufacturer": "sample-maker",
  "equipmentType": "screw-compressor",
  "docNumber": "SAMPLE-SERVICE",
  "models": [
   "sample-model-1"
  ],
  "sample": true,
  "revisions": [
   {
    "id": "sample-service-manual-b",
    "revision": "B",
    "state": "current",
    "asset": "samples/sample-service-manual-rev-b.pdf",
    "pages": 3,
    "text": [
     "SAMPLE — NOT A REAL MANUAL\nExample Compressor Co. (sample)\nSample screw compressor service\nmanual\nCurrent revision\nThis is a made-up manual. It shows how a manual looks once\nyou add one: one page at a time, with buttons to turn the page,\ngo to a page and zoom.\nIt has no pressures, torques, clearances or settings, because\nthere is no real compressor behind it. Get those from the manual\nfor the machine in front of you.",
     "SAMPLE — NOT A REAL MANUAL\nExample Compressor Co. (sample)\nFinding words inside a manual\nCurrent revision\nWhen you add a PDF, the app reads the words on each page.\nSearch for coalescing, slide valve or oil separator and this page\ncomes up.\nA scanned manual is a set of pictures. If it holds no words, you\ncan still find it by its title, maker, model and document number.",
     "SAMPLE — NOT A REAL MANUAL\nExample Compressor Co. (sample)\nKeeping revisions straight\nCurrent revision\nWhen a maker sends out a new revision, open the document and\nchoose Add a revision. The new one becomes current and the\nold one is marked superseded.\nAdd your own manuals from the Files app or your photos. They\nstay on this phone."
    ]
   },
   {
    "id": "sample-service-manual-a",
    "revision": "A",
    "state": "superseded",
    "asset": "samples/sample-service-manual-rev-a.pdf",
    "pages": 2,
    "text": [
     "SAMPLE — NOT A REAL MANUAL\nExample Compressor Co. (sample)\nSample screw compressor service\nmanual\nOld revision\nThis is the old revision of a made-up manual. It is here so you\ncan see the warning the app shows when a newer revision has\nreplaced the one you opened.\nUse the button in the warning to go to the current revision.",
     "SAMPLE — NOT A REAL MANUAL\nExample Compressor Co. (sample)\nWhat changed\nOld revision\nThe warning stays on every page of an old revision, so nobody\nworks from the wrong one by mistake.\nOld revisions are kept because older equipment may have been\nbuilt and serviced to them."
    ]
   }
  ]
 },
 {
  "id": "sample-wiring-diagram",
  "title": "Sample control wiring diagram",
  "type": "wiring",
  "manufacturer": "sample-maker",
  "equipmentType": "reciprocating-compressor",
  "docNumber": "SAMPLE-WIRING",
  "models": [
   "sample-model-2"
  ],
  "sample": true,
  "revisions": [
   {
    "id": "sample-wiring-diagram-a",
    "revision": "A",
    "state": "current",
    "asset": "samples/sample-wiring-diagram.pdf",
    "pages": 1,
    "text": [
     "SAMPLE — NOT A REAL MANUAL\nSample control wiring diagram\nExample Compressor Co. (sample). A made-up layout, not a circuit to build or test from.\nStop\nStart\nCompressor contactor\nHigh pressure cut-out\nOil failure cut-out\nControl relay\nControl relay\nSelector switch\nAlarm light\nZoom in to read small print. The page sharpens after you stop moving."
    ]
   }
  ]
 }
];
