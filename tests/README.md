# Testing

Run `npm test` for focused Vitest checks of JSON serialization and validation, rectangle drawing, selection, transformations, cancellation, undo/redo, hit testing, keyboard routing, viewport coordinate conversion, panning, and pointer-centred zoom. Install Chromium with `npx playwright install chromium`, then run `npm run test:browser` for project save/open and real pointer, keyboard, navigation, and history checks. Browser tests substitute deterministic file picker handles; native picker integration should also be checked in a supported browser. Add focused checks when behavior is requested.

To check offline recovery, build the app and run `npx playwright test --config tests/offline-playwright.config.ts`. This exercises a production service worker with the browser network disabled.
