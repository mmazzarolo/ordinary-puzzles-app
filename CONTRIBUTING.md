# Contributing to Ordinary Puzzles

PRs are welcome. When submitting a PR, please consider the following:

- We require tests and will most likely reject a PR if there are no tests.

- We are using [TypeScript](https://www.typescriptlang.org/index.html) and all development should be done in TypeScript.

- This project uses [Oxlint](https://oxc.rs) for linting and [Oxfmt](https://oxc.rs) for formatting. See more below.

## Running Ordinary Puzzles

1. Install the pinned package manager with Corepack and run `pnpm install`.
2. Keep the private assets project at `../ordinary-puzzles-assets`, or set
   `ORDINARY_PUZZLES_ASSETS_DIR` to its location. Build commands copy the three
   required Averta files into the ignored `assets/fonts` paths.
3. Run `pnpm run ios`, `pnpm run android`, or `pnpm run web`.

For behavioral CI without the licensed font files, set
`ALLOW_FONT_FALLBACK=1`; release builds must not set this flag.

That's it! 🎉

## Testing

Ordinary Puzzles is being tested with [Jest](https://jestjs.io/docs/en/tutorial-react).  
For running the tests, run `pnpm run test:watch` to test as you develop, or `pnpm run test` for a single run.

The browser suite uses [Playwright](https://playwright.dev): run `pnpm run e2e`.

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
