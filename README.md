# Refrigeration — Field Reference System

An offline iPhone reference app for industrial refrigeration mechanics and pipefitters.

**To put it on your iPhone, follow [INSTALL.md](INSTALL.md).** Check results, blanks and what to confirm are in [REPORT.md](REPORT.md). How to draw is in [DRAWING.md](DRAWING.md).

The trade topics that come with it are samples written by AI to show how pages work. Do not work from them.

- Runs as a web app added to the iPhone home screen. No account, no app store.
- All data and search live on the phone (SQLite), so it is built to work in airplane mode.
- Shipped content is never marked Verified. Only the user can do that, with a source, page and date.
- A field reference only. Governing codes, the job spec and manufacturer documents come first.

See `ARCHITECTURE.md` for how it is put together. The first version is kept on the `version-1` branch.

## For whoever works on the code
`npm install`, then `npm run dev` (try it), `npm test`, `npm run build`, `npm run e2e` and `npm run e2e:drawing` (full tests with the server switched off), `npm run report` (rewrites REPORT.md).
`node tests/e2e-upgrade.cjs` checks that saved work survives an update from the published version.
`sh tools/publish.sh` builds the app and puts it on the `gh-pages` branch, which is what the phone installs.
