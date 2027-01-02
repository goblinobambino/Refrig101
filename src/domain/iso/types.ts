/**
 * The shared contract for pipe drawings. No screens, no database, no calculations here.
 *
 * WORLD: +x east, +y north, +z up. Drawn positions are whole grid steps, because an isometric is a schematic: what a run
 * measures is what the person TYPED, never what was drawn. An unmeasured run has no length, and nothing may invent one.
 */
export type V3 = [x: number, y: number, z: number];
export type Joint = 'bw' | 'sw' | 'thd';

/** A point where runs meet, a run ends, or something sits in the line. Fittings belong to nodes. */
export type Node = {
  id: string; at: V3;
  /** `auto` lets the shape decide (elbow, 45, tee). Anything else was picked by the person. */
  part: Part;
  /** shown beside the point, for example a tag or a connection name */
  tag?: string;
};
export type Part =
  | {kind: 'auto'; /** table id to use instead of the usual one, such as bw-90sr or thd-90-f3000 */ table?: string}
  | {kind: 'open'} // plain or bevelled end, continues elsewhere
  | {kind: 'cap'; table?: string}
  | {kind: 'joint'; /** coupling to use on threaded or socket weld */ table?: string} // straight joint: one butt weld, a coupling on threaded or socket weld
  | {kind: 'union'; table?: string; /** the union in hand, tightened and measured: end to end on threaded, socket bottom to socket bottom on socket weld */ length?: string}
  | {kind: 'reducer'; shape: 'conc' | 'ecc'; table?: string; /** eccentric only */ flat?: 'top' | 'bottom'}
  | {kind: 'flange'; cls: '150' | '300'; table?: string; /** true for a bolted pair, false for one flange (end of line, or against equipment) */ pair: boolean; /** by run id: gasket face to the end of that run's pipe as measured, for slip-on, threaded and socket weld flanges, which have no takeoff in the tables */ takes?: Record<string, string>; /** the old single figure. Read only where it can belong to one kind of flange. Write `takes` */ take?: string}
  | {kind: 'valve'; valve: ValveType; ends: 'bw' | 'sw' | 'thd' | 'flanged'; cls?: '150' | '300'; /** as typed: end to end, or centre to end on an angle valve, which has no end to end length. `valveLengthLabel` in engine.ts says exactly what to measure. The app has no valve tables, so this starts empty and is never guessed */ length: string;
    /** flanged ends only: the flange on the pipe (weld neck if not picked), and its measured takeoffs as on a flange */ table?: string; takes?: Record<string, string>; take?: string}
  /** a branch welded onto the side of a pipe that runs straight through uncut. `take` is typed, never guessed: `outletTakeLabel` in engine.ts says exactly what to measure */
  | {kind: 'outlet'; style: 'olet' | 'stub'; take: string}
  | {kind: 'equipment'; name: string};
export type ValveType = 'globe' | 'angle' | 'ball' | 'check' | 'gate' | 'butterfly' | 'solenoid' | 'regulator' | 'expansion' | 'relief' | 'strainer' | 'other';

export type Run = {
  id: string; a: string; b: string;
  size: string; /** schedule as named in the pipe table, such as 40 */ sch: string; joint: Joint;
  /** centre to centre exactly as typed, such as 4' 3-1/2 or 1200 mm. Empty until measured */
  length: string;
  /** drawn to another scale, shown with a break mark */
  broken?: boolean;
  weld?: 'shop' | 'field';
  /** fitting to fitting: no pipe between the two, one butt weld. The centre to centre is then worked out, not typed */
  direct?: true;
};
export type Note = {id: string; at: V3; text: string};
export type Iso = {
  v: 1; kind: 'iso'; nodes: Node[]; runs: Run[]; notes: Note[];
  /** which drawn direction is north: 0 = +y, then clockwise quarter turns. Sets the arrow and the view names only */
  north: 0 | 1 | 2 | 3;
  /** root gap and socket gap as typed for this drawing. Empty means not entered, and butt weld cut lengths then ask for it */
  gaps: {bw: string; sw: string; /** thickness of the gaskets, typed. Needed at every bolted joint */ gasket?: string};
  title: TitleBlock;
};
/** A blank grid for the person's own plan, elevation or detail. */
export type Sketch = {v: 1; kind: 'sketch'; view: 'plan' | 'front' | 'side' | 'detail'; lines: {id: string; pts: [number, number][]; style: 'pipe' | 'thin' | 'hidden' | 'centre'}[]; circles: {id: string; at: [number, number]; r: number}[]; dims: {id: string; a: [number, number]; b: [number, number]; text: string}[]; texts: {id: string; at: [number, number]; text: string}[]; title: TitleBlock};
export type TitleBlock = {job: string; drawing: string; line: string; service: string; by: string; date: string; rev: string; notes: string};
export type Drawing = Iso | Sketch;

// ---- answers from the engine
/** What the engine decided is at a node, after looking at the runs that meet there. */
export type Fitted = {node: string; /** plain trade name, such as 4" 90° elbow, long radius */ name: string; /** set when it comes from a table in this app */ setId?: string; tableId?: string; row?: string; problem?: string};
/** One piece of pipe to cut. `cut` is null whenever anything needed is missing, and `why` says what in plain words. */
export type Piece = {run: string; /** every run this one pipe goes through, in order, when it passes branch outlets. `run` is the first drawn of them. `pieceOf` in engine.ts finds the piece for any run */ runs?: string[]; mark: string; size: string; sch: string; centre: number | null; takeA: number | null; takeB: number | null; cut: number | null; why: string; warnings: string[]};
/** Two fittings welded straight to each other. `centre` is both takeoffs and one root gap, or null with the reason in `why`. */
export type Direct = {run: string; size: string; centre: number | null; why: string; warnings: string[]};
export type Item = {kind: 'pipe' | 'fitting' | 'flange' | 'bolts' | 'gasket' | 'valve' | 'weld' | 'other'; name: string; size: string; qty: number; unit: 'each' | 'in'; /** total is short because something is missing */ incomplete?: string; runs?: string[]; nodes?: string[]; setId?: string; tableId?: string};
export type Problem = {level: 'stop' | 'check'; text: string; node?: string; run?: string; /** two runs that cross without being joined. `run` is the second of them */ runs?: [string, string]; /** the place on the drawing when there is no point there. Not always on the grid */ at?: V3};
export type Worked = {fitted: Map<string, Fitted>; /** one for every pipe to cut: a run, or several runs in line through branch outlets. Runs in `direct` are not here */ pieces: Piece[];
  /** by run, fitting to fitting. A run marked `direct` that cannot be made that way stays in `pieces`, with no cut length and the reason */ direct: Map<string, Direct>; items: Item[]; problems: Problem[];
  /** true positions in inches, for nodes reached only through measured runs */ place: Map<string, V3>};

// ---- drawing output. Renderers produce these; SVG, PNG and PDF are all made from the same list, so they cannot differ.
export type Ink = 'ink' | 'pipe' | 'thin' | 'dim' | 'text' | 'select' | 'problem' | 'grid';
export type Prim =
  | {t: 'line'; a: [number, number]; b: [number, number]; ink: Ink; w: number; dash?: number[]; id?: string}
  | {t: 'poly'; pts: [number, number][]; close?: boolean; fill?: Ink | 'paper'; ink?: Ink; w?: number; id?: string}
  | {t: 'circle'; c: [number, number]; r: number; fill?: Ink | 'paper'; ink?: Ink; w?: number; id?: string}
  | {t: 'text'; at: [number, number]; s: string; size: number; ink: Ink; anchor?: 'start' | 'middle' | 'end'; angle?: number; bold?: boolean; /** paper-coloured halo so it reads over lines */ halo?: boolean; id?: string};
export type Scene = {prims: Prim[]; box: {x: number; y: number; w: number; h: number}};
