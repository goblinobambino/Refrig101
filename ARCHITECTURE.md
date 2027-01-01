# Refrigeration — Field Reference System: architecture

Offline-first app for industrial refrigeration mechanics. Installed from Safari to the iPhone home screen, no store, no account.
TypeScript + React + Vite. SQLite (with FTS5 full-text search) runs on the phone in a worker and stores to private app storage.

## Why this shape
- Expo/React Native was the default only "if starting from scratch". A native build needs a paid Apple account or a computer nearby; this app must open in airplane mode after a restart. Web install does that free.
- `src/domain`, `src/data`, `src/db/schema.ts` and the SQL hold no web code, so a later Expo app can reuse them.

## Layers (each may only use the ones above it)
1. `src/domain`  calculation + drawing engines. Pure, tested. No screens, no database.
2. `src/data`    dimension tables (`tables.ts`) and the content pack (`pack/`). Read-only, shipped.
3. `src/db`      schema, worker, client (`all/one/tx/run/files`), pack installer, repositories.
4. `src/ui`      kit, settings, format, router. Look and behaviour live here only.
5. `src/screens` one file per area.

## Rules that must not be broken
- ACCURACY. Shipped or AI-written content is never "verified". Status `verified` exists only as a row in `verification` made by the person with a source title, page/section and date. See schema.ts.
- Never invent a torque, pressure rating, clearance, procedure or specification. Sample text carries NO numbers and is_sample = 1.
- A maker's figure is a `spec_value` tied to one model and one source. Never average or merge makers.
- Claims are typed: fact (needs a source) / explanation (engineering reasoning) / hypothesis (possible cause to test).
- No network requests at run time. No CDN. AI is a separate online screen.
- User data and content are separate tables. Installing a new pack never touches user rows.
- Superseded document revisions are kept and always show a warning with a way to the current one.
- Canadian spelling (centre, metre), plain trade English, no jargon from software. Buttons at least 48 px tall. Works at 320 px wide with no sideways scroll. Green/amber/red/grey only mean verification status.

## Refs and routes
A ref names anything that can be saved, noted or found: `entry:<id>`, `entry:<id>@<nps>` (at a pipe size), `doc:<id>`, `model:<id>`, `maker:<id>`.
Built-in tools and tables are entries too: ids `pipe`, `threads`, `r717`, `calc-<calcId>`, `table-<setId>-<tableId>`, `supports`.
Routes: `#/` `#/search?q=` `#/s/<section>` `#/s/<section>/<category>` `#/e/<entryId>` `#/pipe` `#/fittings/<fam>` `#/fitting/<entryId>` `#/threads` `#/calc` `#/calc/<id>` `#/r717` `#/checks`
`#/makers` `#/maker/<id>` `#/model/<id>` `#/docs` `#/doc/<id>?rev=<revisionId>` `#/drawings` `#/saved` `#/assistant` `#/settings` `#/sources`
Pipe-size pages accept `?size=2`.

## Shared pieces the lead provides (import, do not redefine)
- `src/ui/kit.tsx`, `format.ts`, `settings.ts`, `router.ts`, `app.css`
- `src/screens/shared.tsx`: `<SaveBar refId title/>` (favourite + note buttons and the note), `<TrackView refId/>` (records recently viewed), `<Verify blockId/>` (status, sources, "I checked this" sheet for one claim)

## Pipe drawings (stage 2 and 3)
- `src/domain/iso/types.ts` is the contract. `engine.ts` works out fittings, cut lengths, materials and true positions (pure). `edit.ts` holds the changes a person can make (pure, each returns a new drawing). `render.ts` and `ortho.ts` turn a drawing into `Prim[]`; `output.ts` turns `Prim[]` into SVG, PNG and PDF.
- Takeoffs come only from `domain/calculators.ts`, so a drawing and the cut length calculator can never disagree.
- An isometric is a schematic. Lengths are what the person typed. Missing length, missing valve length or a blank table cell gives no cut length and a plain reason.
- Routes: `#/jobs`, `#/job/<id>`, `#/draw/<drawingId>`, `#/draw/<drawingId>/views`, `#/draw/<drawingId>/materials`. Refs: `job:<id>`, `drawing:<id>`.
