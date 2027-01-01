# Contributing to Ordinary Puzzles

Pull requests are welcome. Include tests with behavior changes, use
[TypeScript](https://www.typescriptlang.org/) for new development and run
the checks below.

## Running Ordinary Puzzles

Use Node.js 24 and the version of pnpm pinned in `package.json`.
Run `pnpm install --frozen-lockfile` from the repository root.

### Web

Run `ALLOW_FONT_FALLBACK=1 pnpm web` to start Expo with the bundled Inter
font. To use the production faces, set `ORDINARY_PUZZLES_WEB_FONTS` to the
website's `ordinary-puzzles-app-fonts` directory and run `pnpm web`.

The browser entry point is [src/entry.web.js](./src/entry.web.js).
`pnpm run export:web:play` builds the static game in `dist-web/` for the
website's `/play/` path. Serve the folder over HTTPS or localhost. The
website also hosts the individual invitations at `/p/<id>/`. Existing
tabs keep their current game until they close and the service worker can
activate an update. Saves stay on the same origin.

### iOS and Android

Set `ORDINARY_PUZZLES_ASSETS_DIR` to the private assets project, or keep it
at `../ordinary-puzzles-assets`. Build commands copy the three Averta OTFs
into the ignored `assets/fonts` directory. Run `pnpm ios` or `pnpm android`
with a native development build installed.

You can set `ALLOW_FONT_FALLBACK=1` for local checks without Averta.
Leave it unset for release builds. Never commit the licensed fonts.

## Testing

Run `pnpm test` for a single [Jest](https://jestjs.io/) run or
`pnpm run test:watch` while developing.

### Browser tests

Install the [Playwright](https://playwright.dev/) engines with
`pnpm run e2e:install-browsers`. These commands work without private assets.

```sh
ALLOW_FONT_FALLBACK=1 pnpm run e2e:game
ALLOW_FONT_FALLBACK=1 pnpm run e2e
```

The first command tests the production web export in Chromium, Firefox and
WebKit. The second runs the same checks plus the classic game fixtures for
upgrade compatibility. Use either command according to the scope of the change.

To check a built site, run the following against its origin. Set
`WITH_SITE=1` only when the host includes the individual puzzle pages.
Choose `chromium`, `firefox` or `webkit` for `BROWSER`.

```sh
PLAYWRIGHT_BROWSERS_PATH=.playwright-browsers WITH_SITE=1 BROWSER=chromium \
  node scripts/test-web-game.mjs https://preview-host.example/
```

### Native tests

The 2.0 [Maestro](https://maestro.dev) suite lives in `.maestro/review`.
**Use a disposable simulator or emulator. These flows clear the app’s saved data.**
Start just that device, install the Maestro CLI and run the matching pair of commands.
For a build with a custom bundle ID, supply that ID instead.

```sh
pnpm run e2e:native:build:ios
ORDINARY_TEST_ID=com.mmazzarolo.ordinarypuzzles pnpm run e2e:native:ios

pnpm run e2e:native:build:android
ORDINARY_TEST_ID=com.mmazzarolo.ordinarypuzzles pnpm run e2e:native:android
```

The scripts exclude the other platform’s flows. The smoke tests cover restart,
settings and navigation. The shared flows use real input, including a swipe on
the first puzzle. Use a portrait phone with a tall screen such as a Pixel 7 or
iPhone 17 Pro for the gesture coordinates. The older auto-solving flows in
`.maestro/flows` are retained for the previous app and excluded from this suite.

Run `node scripts/verify-v2.mjs` to verify the catalog. After installing the
Playwright browsers with `pnpm run e2e:install-browsers`, run
`PLAYWRIGHT_BROWSERS_PATH=.playwright-browsers pnpm run test:shared` for puzzle links.

## Linting

This project uses [Oxlint](https://oxc.rs) for linting and
[Oxfmt](https://oxc.rs) for formatting. Linting and formatting are separate: the
linter reports defects, and the formatter owns the layout.

Linting is type-aware, which is how it catches unhandled promises and misused
types. That needs the `oxlint-tsgolint` package, which `pnpm install` provides.
Suppress a rule with `// oxlint-disable-next-line <rule>`, and keep the reason
next to it.

```
pnpm run lint            # report problems
pnpm run lint:fix        # repair what can be repaired
pnpm run format          # format the repository
pnpm run format:check    # report files that need formatting
```

CI runs `format:check`, so unformatted code fails the build. Enable format on
save in your editor to avoid that.

Oxfmt uses the settings in `.oxfmtrc.json`. It skips `src/op-core/puzzles.json`,
because `scripts/inject-puzzle-ids.mjs` generates that file: a formatter and a
generator that disagree about the same file would fight on every run.
