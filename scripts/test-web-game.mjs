import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { createServer } from "node:http";

const game = new URL("../package.json", import.meta.url);
const require = createRequire(game);
const engine = process.env.BROWSER || "chromium";
const { modes } = require("./src/op-puzzle-pack/puzzle-pack.json");
const { codes, additions, archiveOnly } = require("./src/v2/catalog.json");
const records = Object.entries(modes)
  .flatMap(([mode, rows]) => rows.map((row) => ({ ...row, mode })))
  .concat(additions);
const byId = Object.fromEntries(records.map((row) => [row.id, row]));
const first = modes.small[0];
const origin = new URL(process.argv[2] || "http://127.0.0.1:8080/").origin;
const url = origin + "/play/";
const browser = await require("@playwright/test")[engine].launch({
  executablePath: process.env.BROWSER_BIN || undefined,
});
const errors = [];
let disconnect;
// In WebKit, Playwright's offline override blocks navigation *before*
// the worker runs. Disconnect a local mirror of the tested site instead.
async function offlineOrigin() {
  if (engine !== "webkit") return url;
  const server = createServer(async (req, res) => {
    try {
      const remote = new URL(req.url, origin);
      if (remote.origin !== origin) throw Error();
      const result = await fetch(remote);
      const data = Buffer.from(await result.arrayBuffer());
      res
        .writeHead(result.status, {
          "content-type":
            result.headers.get("content-type") || "application/octet-stream",
          "cache-control": "no-store",
        })
        .end(data);
    } catch {
      res.writeHead(502).end();
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  disconnect = () => {
    server.close();
    server.closeAllConnections();
    disconnect = null;
  };
  return "http://127.0.0.1:" + server.address().port + "/play/";
}
const latest = () =>
  ["@ordinary-puzzles/2/a", "@ordinary-puzzles/2/b"]
    .map((key) => JSON.parse(localStorage.getItem(key)))
    .filter(Boolean)
    .sort((a, b) => b.generation - a.generation)[0]?.data;
let page;
async function open(width = 1280, height = 800) {
  const touch = width < 600;
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: touch,
    isMobile: touch && engine !== "firefox",
    colorScheme: "light",
    reducedMotion: "reduce",
  });
  const p = await context.newPage();
  p.setDefaultTimeout(10000);
  p.on("pageerror", (err) => {
    errors.push([p.url(), err.message, err.stack]);
    console.error(errors.at(-1));
  });
  await p.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: (s) => (window.shared = s) },
    });
    window.screenLocks = 0;
    Object.defineProperty(navigator, "wakeLock", {
      value: {
        async request(kind) {
          if (kind !== "screen") throw Error("Unexpected lock type");
          window.screenLocks++;
          return { release: () => window.screenLocks-- };
        },
      },
    });
    window.sounds = [];
    const prototype = window.AudioBufferSourceNode?.prototype;
    if (prototype) {
      const start = prototype.start;
      prototype.start = function (...args) {
        window.sounds.push(this.buffer.duration);
        return start.apply(this, args);
      };
    }
  });
  page = p;
  return p;
}
async function shot(name) {
  if (process.env.SHOTS)
    await page.screenshot({
      path: resolve(process.env.SHOTS, engine + "-" + name + ".png"),
      fullPage: true,
    });
}
async function point(i, touch = false) {
  const box = await page.locator(cell(i)).boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}
const click = (selector) => page.locator(selector).click();
const wait = (selector) => page.waitForSelector(selector);
const cell = (i) => "[data-cell='" + i + "']";
async function drag(i, j, release = true, steps = 5) {
  const center = async (n) => {
    const box = await page.locator(cell(n)).boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  await page.mouse.move(...(await center(i)));
  await page.mouse.down();
  await page.mouse.move(...(await center(j)), { steps });
  if (release) await page.mouse.up();
}
async function fit() {
  const dimensions = await page.evaluate(() => {
    const { width, height, top, bottom, left, right } = document
      .querySelector('[data-testid="board"]')
      .getBoundingClientRect();
    return {
      width,
      height,
      top,
      bottom,
      inside:
        left >= -1 && right <= innerWidth + 1 && bottom <= innerHeight + 1,
      overflow: Math.max(
        document.body.scrollWidth - innerWidth,
        document.body.scrollHeight - innerHeight,
      ),
    };
  });
  assert.ok(
    dimensions.width > 100 &&
      dimensions.height > 60 &&
      dimensions.top >= 0 &&
      dimensions.inside &&
      dimensions.overflow <= 1,
    JSON.stringify(dimensions),
  );
}
// Use the same click event fired by a keyboard or assistive device. Read
// the clues from the rendered board, without mutating React or storage.
async function solve(code) {
  await page.evaluate(async (code) => {
    const board = document.querySelector('[data-testid="board"]');
    const w = [...board.querySelectorAll('[aria-label^="Row 1,"]')].length;
    const buttons = [...board.querySelectorAll("button")];
    const tap = async (i) => {
      buttons[i].click();
      await Promise.resolve();
    };
    let k = 0;
    for (const [i, button] of buttons.entries()) {
      const n = Number(
        button.getAttribute("aria-label").match(/number (\d+)/)?.[1],
      );
      if (!n) continue;
      const key = parseInt(code[k++], 16);
      const step = key % 2 ? w : 1;
      let anchor = i;
      for (const end of [
        i + ((key >> 1) - n + 1) * step,
        i + (key >> 1) * step,
      ]) {
        if (end === i) continue;
        await tap(anchor);
        await tap(end);
        anchor = end;
      }
    }
  }, code);
}

try {
  const p = await open();
  await p.goto(url);
  await wait("[data-testid=learn]");
  await click("[data-testid=learn]");
  // Back from lesson two must step through practice before leaving it.
  await wait("[data-testid=board]");
  await drag(7, 4);
  await click("[data-testid=next]");
  await wait('[data-testid=lesson-title]:has-text("To be valid")');
  await p.goBack();
  await wait('[data-testid=lesson-title]:has-text("Welcome")');
  await p.waitForFunction(() => history.state?.game);
  await p.goBack();
  await click("[data-testid=learn]");
  const tutorial = ["0", "62", "751", "1", "2", "255", "42001"];
  for (const [index, code] of tutorial.entries()) {
    await wait("[data-testid=board]");
    await fit();
    assert.ok(await p.isDisabled("[data-testid=next]"));
    if (index === 0) await drag(7, 4);
    else await solve(code);
    await wait("[data-testid=next]:not([aria-disabled=true])");
    if (index === 6)
      assert.match(
        await p.textContent("[data-testid=lesson-title]"),
        /That’s it/,
      );
    await click("[data-testid=next]");
  }
  await wait("[data-testid=new-small]");
  assert.ok((await p.evaluate(latest)).tutorialComplete);
  assert.equal(await p.locator("[data-testid=learn]").count(), 0);
  await p.waitForFunction(
    () => window.sounds.some((t) => t > 10) && window.sounds.some((t) => t < 5),
  );
  console.log(engine, "seven lessons and Web Audio playback");
  await click("[data-testid=new-small]");
  await wait("[data-testid=board]");
  await p.waitForFunction(() => window.screenLocks === 1);
  assert.equal((await p.evaluate(latest)).draft.id, first.id);
  // Keep dragging past the grid and across the puzzle title. WebKit
  // used to select text here, leaving a highlight after pointer-up.
  await drag(1, 5, false);
  await p.mouse.move(p.viewportSize().width - 3, 3, { steps: 10 });
  await p.mouse.up();
  assert.equal(await p.evaluate(() => window.getSelection().toString()), "");
  assert.deepEqual((await p.evaluate(latest)).draft.paths[1], [1, 2, 3]);
  await point(1);
  assert.deepEqual((await p.evaluate(latest)).draft.paths[1], [1]);
  // A single move, immediately followed by release just one column over.
  // Slow previews and quick flicks must cover the same distance.
  for (const steps of [1, 5]) {
    await drag(1, 20, true, steps);
    await wait("[data-cell='1'][aria-label*='4 of 4']");
    assert.deepEqual((await p.evaluate(latest)).draft.paths[1], [1, 7, 13, 19]);
    await click("[data-testid=undo]");
    assert.deepEqual((await p.evaluate(latest)).draft.paths[1], [1]);
  }
  await drag(1, 49);
  assert.deepEqual((await p.evaluate(latest)).draft.paths[1], [1, 7, 13, 19]);
  await click("[data-testid=undo]");
  await p.locator(cell(1)).focus();
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("Escape");
  await wait("[data-cell='2'][tabindex='0']:focus");
  assert.equal(await p.locator("[data-cell][tabindex='0']").count(), 1);
  await p.keyboard.press("ArrowLeft");
  await p.keyboard.press("Enter");
  await wait('[data-testid=hint][aria-live=polite]:has-text("1 of 4 squares")');
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("Space");
  assert.deepEqual((await p.evaluate(latest)).draft.paths[1], [1, 2]);
  await p.keyboard.press("z");
  assert.deepEqual((await p.evaluate(latest)).draft.paths[1], [1]);
  await point(1);
  await point(3);
  await shot("partial");
  await click("[data-testid=help]");
  await click("[data-testid=share-puzzle]");
  assert.equal(
    await p.evaluate(() => window.shared),
    origin + "/p/" + first.id + "/",
  );
  await click("[data-testid=practice]");
  await wait("[data-testid=close]");
  await click("[data-testid=close]");
  await wait("[data-testid=board]");
  await click("[data-testid=home]");
  await p.waitForFunction(() => window.screenLocks === 0);
  await click("[data-testid=new-large]");
  await wait("[data-testid=keep]");
  await click("[data-testid=keep]");
  await p.reload();
  await click("[data-testid=continue]");
  assert.deepEqual((await p.evaluate(latest)).draft.paths[1], [1, 2, 3]);
  await click("[data-testid=undo]");
  await solve(codes[first.id]);
  await wait("[data-testid=another]:not([aria-disabled=true])");
  assert.deepEqual((await p.evaluate(latest)).ids, [first.id]);
  await shot("result");
  await click("[data-testid=home]");
  await click("[data-testid=progress]");
  await shot("progress");
  await click("[data-testid=library-small]");
  await p.fill("[data-testid=search]", first.name);
  await click("[data-testid^=print-]");
  await click("[data-testid=toggle]");
  assert.equal(await p.getByTestId("toggle").innerText(), "show puzzle");
  await click("[data-testid=back]");
  await wait("[data-testid=search]");
  assert.equal(await p.inputValue("[data-testid=search]"), first.name);
  await p.fill("[data-testid=search]", "nothing like this");
  await wait("text=No puzzles match that name.");
  await click("[data-testid=back]");
  await click("[data-testid=back]");
  await click("[data-testid=settings]");
  await p.getByRole("button", { name: "poppy" }).click();
  await p.getByRole("button", { name: "night" }).click();
  await p.getByRole("switch", { name: "music" }).click();
  await p.getByRole("switch", { name: "reduce motion" }).click();
  await click("[data-testid=about]");
  await wait("[data-testid=app-version]");
  await wait("[role=dialog]");
  assert.ok(
    (await p.getByTestId("app-version").innerText()).includes(
      require("./app.json").expo.version,
    ),
  );
  await p.keyboard.press("Escape");
  await p.getByTestId("dismiss").waitFor({ state: "hidden" });
  await wait("[data-testid=practice]");
  await p.reload();
  await click("[data-testid=settings]");
  assert.equal(await p.getAttribute("html", "data-palette"), "poppy");
  assert.equal(await p.getAttribute("html", "data-mode"), "dark");
  assert.equal(await p.getAttribute("html", "data-reduce"), "true");
  assert.equal((await p.evaluate(latest)).prefs.musicVolume, 0);
  assert.ok(!(await p.evaluate(() => window.sounds.some((t) => t > 10))));
  await p.getByRole("switch", { name: "music" }).click();
  await p.waitForFunction(() => window.sounds.some((t) => t > 10));
  await click("[data-testid=classic]");
  await click("[data-testid=practice]");
  await wait('[data-testid=hint]:has-text("Lift your finger")');
  await click("[data-testid=close]");
  await click("[data-testid=back]");
  console.log(
    engine,
    "collision, limits, erase, undo, keyboard, share, help, resume, solve, progress, replay, preferences",
  );
  for (const tier of Object.keys(modes)) {
    await click("[data-testid=new-" + tier + "]");
    await wait("[data-testid=board]");
    const id = (await p.evaluate(latest)).draft.id;
    const row = byId[id];
    assert.ok(!archiveOnly.includes(id) && !row.retired);
    await fit();
    await solve(row.code || codes[id]);
    await wait("[data-testid=another]:not([aria-disabled=true])");
    await click("[data-testid=home]");
    await wait("[data-testid=settings]");
  }
  assert.equal((await p.evaluate(latest)).ids.length, 5);
  console.log(engine, "solved a new puzzle of every size");
  await p.close();

  if (engine === "chromium") {
    // Keep raw CDP streams, including a forced touchCancel, independent
    // of Playwright's own touchscreen session.
    const dragPage = await open(320, 568);
    await dragPage.goto(url);
    await dragPage.tap("[data-testid=new-small]");
    await wait("[data-testid=board]");
    const session = await dragPage.context().newCDPSession(dragPage);
    async function touch(type, index) {
      const r =
        index == null
          ? null
          : await dragPage.locator(cell(index)).boundingBox();
      const touchPoints = r
        ? [{ x: r.x + r.width / 2, y: r.y + r.height / 2 }]
        : [];
      await session.send("Input.dispatchTouchEvent", { type, touchPoints });
    }
    await touch("touchStart", 1);
    await touch("touchMove", 5);
    await touch("touchCancel");
    assert.equal((await dragPage.evaluate(latest)).draft.moves, 0);
    await touch("touchStart", 1);
    await touch("touchMove", 5);
    await touch("touchEnd");
    await wait("[data-testid=undo]:not([aria-disabled=true])");
    assert.deepEqual(
      (await dragPage.evaluate(latest)).draft.paths[1],
      [1, 2, 3],
    );
    await click("[data-testid=undo]");
    await touch("touchStart", 1);
    await touch("touchMove", 20);
    await touch("touchEnd");
    await wait("[data-testid=undo]:not([aria-disabled=true])");
    assert.deepEqual(
      (await dragPage.evaluate(latest)).draft.paths[1],
      [1, 7, 13, 19],
    );
    await click("[data-testid=undo]");
    // Mouse-up may carry the only sample outside the original square.
    for (const [type, index, buttons] of [
      ["mousePressed", 1, 1],
      ["mouseReleased", 20, 0],
    ]) {
      const r = await dragPage.locator(cell(index)).boundingBox();
      await session.send("Input.dispatchMouseEvent", {
        type,
        x: r.x + r.width / 2,
        y: r.y + r.height / 2,
        button: "left",
        buttons,
        clickCount: 1,
      });
    }
    await wait("[data-testid=undo]:not([aria-disabled=true])");
    assert.deepEqual(
      (await dragPage.evaluate(latest)).draft.paths[1],
      [1, 7, 13, 19],
    );
    await session.detach();
    await dragPage.close();
  }
  const phone = await open(320, 568);
  await phone.goto(url);
  await phone.tap("[data-testid=new-small]");
  await wait("[data-testid=board]");
  await point(1, true);
  await wait('[data-testid=hint]:has-text("1 of 4 squares")');
  await point(3, true);
  await wait("[data-testid=undo]:not([aria-disabled=true])");
  assert.deepEqual((await phone.evaluate(latest)).draft.paths[1], [1, 2, 3]);
  await point(1, true);
  assert.deepEqual((await phone.evaluate(latest)).draft.paths[1], [1]);
  await phone.tap("[data-testid=undo]");
  await wait('[data-testid=hint]:has-text("3 of 4 squares")');
  assert.deepEqual((await phone.evaluate(latest)).draft.paths[1], [1, 2, 3]);
  await phone.tap("[data-testid=undo]");
  await wait("[data-testid=undo][aria-disabled=true]");
  assert.deepEqual((await phone.evaluate(latest)).draft.paths[1], [1]);
  await point(1, true);
  await point(3, true);
  await wait("[data-testid=undo]:not([aria-disabled=true])");
  assert.deepEqual((await phone.evaluate(latest)).draft.paths[1], [1, 2, 3]);
  await phone.tap("[data-testid=home]");
  await phone.tap("[data-testid=new-extraordinary]");
  await phone.tap("[data-testid=replace]");
  await wait("[data-testid=board]");
  await fit();
  await shot("compact");
  await phone.setViewportSize({ width: 667, height: 375 });
  await phone.waitForFunction(() => {
    const b = document
      .querySelector("[data-testid=board]")
      ?.getBoundingClientRect();
    return (
      b && b.top >= 0 && b.bottom <= innerHeight && b.left < innerWidth / 4
    );
  });
  await fit();
  const suspended = (await phone.evaluate(latest)).draft.id;
  const clue = byId[suspended].rows.join("").search(/[1-9]/);
  const key = parseInt((byId[suspended].code || codes[suspended])[0], 16);
  const step = key % 2 ? byId[suspended].rows[0].length : 1;
  await drag(clue, clue + (key >> 1 ? step : -step));
  const before = await phone.evaluate(latest);
  assert.equal(before.draft.history.length, 1);
  if (process.env.WITH_SITE === "1") {
    await phone.goto(origin + "/p/" + first.id + "/");
    // Draw in reverse clue order to catch a handoff that loses chronology.
    await phone.tap("[data-index='4']");
    await phone.tap("[data-index='5']");
    await phone.tap("[data-index='1']");
    await phone.tap("[data-index='3']");
    await click(".full-game");
  } else {
    await phone.goto(url);
    await phone.evaluate(
      (id) =>
        localStorage.setItem(
          "ordinary/shared/1/" + id,
          JSON.stringify({
            paths: {
              1: [1, 2, 3],
              4: [4, 5],
              10: [10],
              21: [21],
              23: [23],
              47: [47],
              51: [51],
            },
            history: [
              { o: 4, before: [4] },
              { o: 1, before: [1] },
            ],
          }),
        ),
      first.id,
    );
    await phone.goto(url + "?p=" + first.id);
  }
  await wait("[data-testid=board]");
  const shared = await phone.evaluate(latest);
  assert.deepEqual(shared.draft.paths[1], [1, 2, 3]);
  assert.deepEqual(shared.draft.paths[4], [4, 5]);
  assert.equal(shared.paused[0].id, suspended);
  await click("[data-testid=undo]");
  const afterUndo = (await phone.evaluate(latest)).draft;
  assert.deepEqual(afterUndo.paths[1], [1]);
  assert.deepEqual(afterUndo.paths[4], [4, 5]);
  await click("[data-testid=home]");
  await click("[data-testid=progress]");
  await click("[data-testid=resume-" + suspended + "]");
  await wait("[data-testid=board]");
  const restored = await phone.evaluate(latest);
  assert.equal(restored.draft.id, suspended);
  assert.deepEqual(restored.draft.paths, before.draft.paths);
  await click("[data-testid=undo]");
  assert.equal((await phone.evaluate(latest)).draft.history.length, 0);
  await phone.close();
  console.log(
    engine,
    "touch, landscape, replacement, importing shared moves, parked boards and undo",
  );

  const legacy = await open();
  await legacy.goto(url);
  await wait("[data-testid=settings]");
  const original = JSON.stringify(
    Object.fromEntries(
      ["small", "medium", "large"].map((t) => [
        t,
        Array.from({ length: 99 }, (_, i) => i),
      ]),
    ),
  );
  await legacy.evaluate(
    (s) => localStorage.setItem("completedPuzzles", s),
    original,
  );
  await legacy.reload();
  await click("[data-testid=progress]");
  await click("[data-testid=score]");
  assert.match(await legacy.textContent("body"), /10,450/);
  await click("[data-testid=dismiss]");
  await click("[data-testid=back]");
  await click("[data-testid=new-small]");
  await wait("[data-testid=board]");
  assert.equal((await legacy.evaluate(latest)).ids.length, 297);
  assert.equal(
    await legacy.evaluate(() => localStorage.getItem("completedPuzzles")),
    original,
  );
  await click("[data-testid=home]");
  await wait("[data-testid=continue]");
  await legacy.evaluate(() => {
    const [key] = Object.entries(localStorage)
      .filter(([k]) => k.startsWith("@ordinary-puzzles/2/"))
      .sort(
        (a, b) => JSON.parse(b[1]).generation - JSON.parse(a[1]).generation,
      )[0];
    localStorage.setItem(key, "{");
  });
  await legacy.reload();
  await wait("[data-testid=continue]");
  const conflict = await legacy.context().newPage();
  await conflict.goto(url);
  await conflict.waitForSelector("[data-testid=continue]");
  await click("[data-testid=new-large]");
  await wait("[data-testid=board]");
  await conflict.click("[data-testid=new-medium]");
  await conflict.waitForSelector("[role=alert]");
  assert.equal(byId[(await legacy.evaluate(latest)).draft.id].mode, "large");
  await conflict.close();
  await legacy.evaluate(() =>
    localStorage.setItem(
      "@ordinary-puzzles/2/a",
      JSON.stringify({ generation: 55, data: { version: 6 } }),
    ),
  );
  await legacy.reload();
  await wait("text=Couldn’t open your puzzles.");
  assert.equal(
    await legacy.evaluate(
      () =>
        JSON.parse(localStorage.getItem("@ordinary-puzzles/2/a")).data.version,
    ),
    6,
  );
  await legacy.close();
  console.log(
    engine,
    "297 legacy solves, damaged save recovery, two tabs and newer saves",
  );

  const restricted = await open();
  await restricted.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Unavailable", "SecurityError");
      },
    }),
  );
  await restricted.goto(url + "?p=unknown");
  await wait("[data-testid=dismiss]");
  await click("[data-testid=dismiss]");
  assert.match(await restricted.textContent("[role=alert]"), /Storage is off/);
  await click("[data-testid=new-small]");
  await wait("[data-testid=board]");
  await solve(codes[first.id]);
  await wait("[data-testid=another]:not([aria-disabled=true])");
  await click("[data-testid=another]");
  await wait("[data-testid=board]");
  await restricted.close();
  console.log(
    engine,
    "invalid links, storage-disabled play and another puzzle",
  );

  const offline = await open();
  await offline.goto(await offlineOrigin());
  await wait("[data-testid=learn]");
  if (await offline.evaluate(() => "serviceWorker" in navigator)) {
    await offline.waitForFunction(
      () => !!navigator.serviceWorker.controller,
      null,
      {
        timeout: 30000,
      },
    );
    const { expect } = require("@playwright/test");
    await expect
      .poll(
        () =>
          offline.evaluate(async () => {
            const keys = await caches.keys();
            const cache = await caches.open(
              keys.find((k) => k.startsWith("ordinary-puzzles-app-")),
            );
            return (await cache.keys()).filter((r) => r.url.endsWith(".mp3"))
              .length;
          }),
        { timeout: 60000 },
      )
      .toBe(5);
    if (disconnect) disconnect();
    else await offline.context().setOffline(true);
    assert.ok((await offline.reload()).fromServiceWorker());
    await click("[data-testid=new-small]");
    await wait("[data-testid=board]");
    await solve(codes[first.id]);
    await wait("[data-testid=another]:not([aria-disabled=true])");
    await offline.waitForFunction(() => window.sounds.some((t) => t > 10));
    const firstSong = await offline.evaluate(() =>
      window.sounds.find((t) => t > 10),
    );
    await offline.reload();
    await click("[data-testid=progress]");
    await wait("[data-testid^=print-]");
    await offline.waitForFunction(
      (t) => window.sounds.some((other) => other > 10 && other !== t),
      firstSong,
    );
    console.log(
      engine,
      "offline reload, all tracks cached, solve and persisted progress",
    );
  }
  await offline.close();
  assert.deepEqual(errors, []);
  console.log(engine, "PASS");
} catch (e) {
  console.error(
    page.url(),
    (
      await page
        .locator("body")
        .innerText()
        .catch(() => "")
    ).slice(0, 480),
    errors.slice(0, 3),
  );
  await shot("failure").catch(() => {});
  throw e;
} finally {
  disconnect?.();
  await browser.close();
}
