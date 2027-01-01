[![Ordinary Puzzles](./.github/ordinary-puzzles.png)](https://ordinarypuzzles.com/)

<p align="center">
  <strong><a href="https://ordinarypuzzles.com/play/">Play on the web</a></strong>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="https://apps.apple.com/us/app/ordinary-puzzles/id1489599807">App Store</a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="https://play.google.com/store/apps/details?id=com.mmazzarolo.ordinarypuzzles">Google Play</a>
</p>

Ordinary Puzzles is a free logic game for iOS, Android and the web. There are no ads or in-app purchases.

Drag a number horizontally or vertically to draw a line. A line through a **4** has to cover four squares, including the 4 itself. It can extend on both sides of the number. Cover every dot without letting any lines overlap. Empty squares can stay empty.

![The 2.0 home screen, a small puzzle called Quire and a larger puzzle called Chiliad in night mode](./.github/gameplay.png)

The screenshots show **2.0** from this repository. The links above open the public releases, which may be on an earlier version.

## Playing

There are 1,200 puzzles across four sizes, from small to extraordinary. Seven practice boards walk you through the rules.

- **Touch or mouse.** Drag from a number, or select it and then choose an endpoint. If you hit another line or reach the number’s limit, the line stops there.
- **Keyboard.** On the web, use Tab to reach the board. Move with the arrow keys, choose with Enter or Space, and undo with Z.
- **Sharing.** Open a puzzle’s help sheet to share a link. Your friend gets the same starting board without seeing your moves. You can also find a puzzle by name in Progress.

Progress is saved on the device or in the current browser. Once the web game has finished caching, you can play offline.

## Running the game

Use Node.js 24 and the [pnpm version pinned in package.json](./package.json). To try the web game without the licensed fonts, run these commands from a checkout.

```sh
pnpm install --frozen-lockfile
ALLOW_FONT_FALLBACK=1 pnpm web
```

The fallback uses Inter. For Averta, mobile builds, static hosting and test commands, see [Contributing](./CONTRIBUTING.md).

## Inside the app

[Expo](https://expo.dev/) loads the same [React Native app](./src/v2/App.js) and [board](./src/v2/Board.js) on all three platforms. [React Native Web](https://necolas.github.io/react-native-web/) renders the browser version. Platform files handle input, storage, sharing and audio.

- [Game rules](./src/v2/rules.js) decide where a line can go and when a puzzle is solved.
- [Game state](./src/v2/game.js) handles moves, Undo, paused puzzles and upgrades from earlier versions.
- [Puzzle catalog](./src/v2/catalog.js) gives each board a stable identity so old saves and shared links keep working.

## Background

I discovered [Juho Snellman](https://www.snellman.net/)’s [Linjat](https://linjat.snellman.net/#fp) on Hacker News. I liked the idea of its Picross-like puzzles, so after a quick chat with Juho I decided to bring it to mobile.

The typeface is [Averta](https://www.myfonts.com/fonts/intelligent-foundry/averta/) by [Kostas Bartsokas](http://www.kostasbartsokas.com/). The licensed font files are supplied separately.

[Report an issue](https://github.com/mmazzarolo/ordinary-puzzles-app/issues) · [Contributing](./CONTRIBUTING.md) · [MIT license](./LICENSE.md)
