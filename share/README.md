# Shared puzzles

The EAS `beta` profile uses `ordinarypuzzles://p/<id>/` and includes search instructions for active puzzles. This lets testers with the updated app exchange puzzles before the site goes live. Some messaging apps display the link as plain text. This profile omits the domain associations. Include `app.config.js` when staging a build from a Git archive.

The app sends a puzzle name, size and `https://ordinarypuzzles.com/p/<id>/`. The ID is derived from the starting cells. A board keeps its identity through renames and changes to generation. Keep previously published IDs available, including older puzzles excluded from normal play.

The app accepts that HTTPS path and the explicit `ordinarypuzzles://p/<id>/` app button. Opening a different board from a link or a search parks the player's previous moves in the same journal as their progress. Players can switch boards from Progress. A solve restores the most recently paused one. Choosing a new size from Home keeps its existing replacement confirmation.

## Browser build

- `pnpm run export:shared` builds the static site subtree at `dist-share/p/`. The builder only needs Node. Set `SHARE_OUTPUT_DIR` to change the site root.
- `SHARE_PREVIEW_ID=91dda0837710 pnpm run export:shared` writes one standalone file. Open that file in a browser to play offline. Save puzzle file creates a fresh copy. The hosted version shares a URL.
- `pnpm run test:shared` checks each exported page and exercises the browser controls with Playwright Chromium. Set `CHROME_BIN` to use an installed Chrome. The test intercepts the requests locally.
- The landing page repository's `make shared` assembles these pages, its web font and both domain association files. Use the same game revision for the static pages and native catalog. Deploy and verify the site before distributing a build that sends these URLs.

The page uses the game's own gesture rules. It receives only the ID, size, name and starting rows. Browser progress stays local and is keyed by puzzle ID. The player can open the same puzzle in the app, where the game resumes any local moves.

## Native checks

The sharing tests exercise duplicate titles, unsupported links, saved drafts, undo, clocks and the old journal format. Run `pnpm test` and `node scripts/verify-v2.mjs`.

The Maestro flow `.maestro/review/share-2.yaml` clears app data. Use a disposable portrait simulator or emulator and set `ORDINARY_TEST_ID` to the installed test package. The swipe starts at the 4 on the first small board. The flow verifies a blocked drag, two distinct boards named calm circle, and a restart with an interrupted game.

For signed builds also open a real HTTPS link from another app with Ordinary Puzzles closed and again while playing. Check the browser fallback on a device without the game.

## iOS signing

The production profile uses Universal Links. If the distribution profile
does not include Associated Domains, use the `ios-web-handoff` profile for
iOS. It still shares HTTPS links. The recipient can play on the website
or use **Open in app** to launch the same puzzle via the registered scheme.
Android App Links are unchanged. Rebuild with `production` and an updated
provisioning profile to open links directly on iOS.
