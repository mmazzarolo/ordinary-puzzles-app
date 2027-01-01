<p align="center">
  <br>
  <a href="https://ordinarypuzzles.com"><img src="./.github/logo.png" width="300" alt="Ordinary Puzzles"></a>
  <br>
<h3 align="center">Ordinary Puzzles: A minimalistic puzzle game built with React-Native.</h3>
</p>
<p align="center">
  <a href="https://ordinarypuzzles.com/play">
    <img
      class="web-app-badge"
      src="./.github/web-app-badge.png"
      alt="Launch now as web app"
      height="40"
    />
  </a>
  <a href="https://apps.apple.com/us/app/ordinary-puzzles/id1489599807">
    <img
      class="app-store-badge"
      src="./.github/app-store-badge.png"
      alt="Download on the app store"
      height="40"
    />
  </a>
  <a href="https://play.google.com/store/apps/details?id=com.mmazzarolo.ordinarypuzzles">
    <img
      class="google-play-badge"
      src="./.github/play-store-badge.png"
      alt="Download on the play store"
      height="40"
    />
  </a>
</p>

<p align="center" margin-bottom="0">
  <a href="https://www.producthunt.com/posts/ordinary-puzzles?utm_source=badge-featured&utm_medium=badge&utm_souce=badge-ordinary-puzzles" target="_blank"><img src="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=290608&theme=dark" alt="Ordinary Puzzles - A minimalistic puzzle game inspired by Picross and Sudoku. | Product Hunt" style="width: 250px; height: 54px;" width="250" height="40" /></a>
</p>

<p align="center" margin-bottom="0">
  <a href="https://ordinarypuzzles.com">
    <img alt="Ordinary Puzzles" width="320" height="auto" src="./.github/iphone-screenshot-light.png">
  </a>
  <a href="https://ordinarypuzzles.com">
    <img alt="Ordinary Puzzles" width="320" height="auto" src="./.github/iphone-screenshot-dark.png">
  </a>
</p>

## Overview

Ordinary Puzzles is a minimalistic puzzle game build with [React Native](https://facebook.github.io/react-native/), [React Native for Web](https://github.com/necolas/react-native-web), [TypeScript](https://www.typescriptlang.org/) and [MobX](https://mobx.js.org/README.html).  
Ordinary Puzzles is free, has no ads, and no in-app purchases.  
You can download it on the [Google Play Store](https://play.google.com/store/apps/details?id=com.mmazzarolo.ordinarypuzzles), on the [Apple App Store](https://apps.apple.com/us/app/ordinary-puzzles/id1489599807), or play it directly [on the web](https://ordinarypuzzles.com/play) as a Progressive Web App.

## Some Background

Ordinary Puzzles is a game inspired by [Juho Snellman](https://www.snellman.net/)'s [Linjat](https://linjat.snellman.net/#fp).  
I discovered Linjat a while ago on Hacker News. I liked the concept of its Picross-like puzzles, so after a quick chat with Juho I decided to port it to a mobile game.

The font used across the entire app is [Averta](https://www.myfonts.com/fonts/intelligent-foundry/averta/), by [Kostas Bartsokas](http://www.kostasbartsokas.com/).

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).  
Pull requests are welcome. File an issue for ideas, conversation or feedback.

## Web game

Expo resolves `src/entry.web.js` to the same 2.0 app and board used on iOS
and Android. Platform files under `src/v2` handle browser input, audio,
sharing, navigation and storage. The website hosts the export at `/play/`.

Install the locked dependencies with `pnpm install --frozen-lockfile`. Set
`ORDINARY_PUZZLES_WEB_FONTS` to the website's `ordinary-puzzles-app-fonts`
directory. For behavioral tests only, set `ALLOW_FONT_FALLBACK=1` instead.

- `pnpm web` starts the development server.
- `pnpm run export:web:play` produces the static game in `dist-web/`.
- `pnpm run e2e:install-browsers` installs the browser engines.
- `pnpm run e2e:game` tests the real web export in Chromium, Firefox and WebKit.
- `pnpm run e2e` also exercises the original classic player fixtures to protect upgrade compatibility.

Use `node scripts/test-web-game.mjs https://preview-host.example/` for a
hosted build. Set `WITH_SITE=1` for the integrated shared puzzle pages and
`BROWSER` to select a browser. The service worker stages updates until all
old tabs close. Saves stay on the browser origin.
