// Run with a local Playwright Chromium installation. All HTTPS requests
// are intercepted and served from this test's temporary export.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dist = mkdtempSync(join(tmpdir(), "ordinary-share-test-"));
const puzzleId = "91dda0837710";
const read = (path) => readFileSync(path, "utf8");
const { modes } = JSON.parse(
  read(join(root, "src/op-puzzle-pack/puzzle-pack.json")),
);
const { codes, additions } = JSON.parse(
  read(join(root, "src/v2/catalog.json")),
);
function build(preview = "") {
  execFileSync(
    process.execPath,
    [join(root, "scripts/build-share-pages.mjs")],
    {
      env: {
        ...process.env,
        SHARE_OUTPUT_DIR: dist,
        SHARE_PREVIEW_ID: preview,
      },
    },
  );
}
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || undefined,
});
const errors = [];
try {
  build();
  build(puzzleId);
  const favicon = Buffer.from(
    read(join(root, "assets/images/icon.svg")),
  ).toString("base64");
  assert.ok(
    read(join(dist, puzzleId + ".html")).includes(
      "data:image/svg+xml;base64," + favicon,
    ),
  );
  let checked = 0;
  for (const [tier, base] of Object.entries(modes)) {
    for (const { id, name, rows } of [
      ...base,
      ...additions.filter((r) => r.mode === tier),
    ]) {
      const html = read(join(dist, "p", id, "index.html"));
      const meta = JSON.parse(
        html.match(
          /<script id="puzzle" type="application\/json">([^<]+)<\/script>/,
        )[1],
      );
      assert.deepEqual(meta, { id, name, tier, rows });
      assert.ok(html.includes('href="ordinarypuzzles://p/' + id + '/"'));
      assert.ok(
        html.includes('href="https://ordinarypuzzles.com/p/' + id + '/"'),
      );
      checked++;
    }
  }
  assert.equal(checked, 1414);
  console.log("Validated all", checked, "links and their spoiler-free boards.");
  const baseURL = "https://ordinarypuzzles.com/p/";
  for (const [width, height] of [
    [1210, 830],
    [390, 844],
    [320, 568],
    [844, 390],
  ]) {
    const mobile = width < 600;
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: mobile,
      isMobile: mobile,
      colorScheme: width === 320 ? "dark" : "light",
    });
    page.on("pageerror", (err) => errors.push(err.message));
    page.setDefaultTimeout(6000);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", {
        value: (d) => (window.shared = d),
      });
    });
    await page.route("https://**/*", (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname;
      if (path === "/fonts/averta-bold.woff2" && process.env.SHARE_FONT)
        return route.fulfill({ path: process.env.SHARE_FONT });
      if (
        url.origin !== "https://ordinarypuzzles.com" ||
        !/^\/p\/(?:[a-f0-9]{12}\/|game\.css|(?:rules|game)\.js)$/.test(path)
      )
        return route.abort();
      const file = join(dist, path, path.endsWith("/") ? "index.html" : "");
      assert.ok(existsSync(file));
      return route.fulfill({ path: file });
    });
    const cell = (i) => page.locator('[data-index="' + i + '"]');
    async function checkLayout() {
      await cell(0).waitFor();
      await page.evaluate(() => document.fonts.ready);
      const rect = await page.locator("#board").boundingBox();
      assert.ok(
        rect.width > 130 &&
          rect.x >= 0 &&
          rect.y >= 0 &&
          rect.x + rect.width <= width + 1 &&
          rect.y + rect.height <= height + 1,
        JSON.stringify(rect),
      );
      const sizes = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.scrollHeight,
      ]);
      assert.ok(
        sizes[0] <= width + 1 && sizes[1] <= height + 1,
        "Unexpected scrolling " + sizes,
      );
    }
    await page.goto(baseURL + puzzleId + "/");
    await checkLayout();
    if (process.env.SHARE_SCREENSHOTS)
      await page.screenshot({
        path: join(process.env.SHARE_SCREENSHOTS, "browser-" + width + ".png"),
      });
    await page.locator("#share").click();
    assert.deepEqual(await page.evaluate(() => window.shared), {
      url: baseURL + puzzleId + "/",
      text: "calm circle · medium",
    });
    await page.locator("#help").click();
    await page.keyboard.press("Escape");
    const small = modes.small[0],
      start = baseURL + small.id + "/";
    await page.goto(start);
    await checkLayout();
    async function tap(i) {
      if (mobile) await cell(i).tap();
      else await cell(i).click();
    }
    async function coords(i) {
      const r = await cell(i).boundingBox();
      return [r.x + r.width * 0.5, r.y + r.height * 0.5];
    }
    await tap(1);
    await tap(49);
    assert.match(await cell(1).getAttribute("aria-label"), /4 of 4/);
    await page.locator("#undo").click();
    await page.mouse.move(...(await coords(1)));
    await page.mouse.down();
    await page.mouse.move(...(await coords(5)), { steps: 6 });
    await page.mouse.up();
    assert.equal(await page.locator(".line.partial").count(), 1);
    assert.match(await cell(1).getAttribute("aria-label"), /3 of 4/);
    await page.reload();
    await checkLayout();
    assert.match(await cell(1).getAttribute("aria-label"), /3 of 4/);
    await page.locator("#undo").click();
    assert.match(await cell(1).getAttribute("aria-label"), /1 of 4/);
    await cell(1).focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Space");
    assert.match(await cell(1).getAttribute("aria-label"), /2 of 4/);
    await page.keyboard.press("z");
    const raw = small.rows.join(""),
      w = small.rows[0].length;
    let j = 0;
    for (let i = 0; i < raw.length; i++) {
      if (!+raw[i]) continue;
      const k = parseInt(codes[small.id][j++], 16),
        step = k % 2 ? w : 1;
      for (const to of [
        i + ((k >> 1) - Number(raw[i]) + 1) * step,
        i + (k >> 1) * step,
      ])
        if (to !== i) {
          await tap(i);
          await tap(to);
        }
    }
    assert.equal(await page.locator("#hint").textContent(), "solved.");
    await page.locator("#replay").click();
    assert.ok(await page.locator("#undo").isDisabled());
    await page.goto(pathToFileURL(join(dist, puzzleId + ".html")).href);
    await checkLayout();
    assert.equal(
      await page.locator("#share").textContent(),
      "save puzzle file",
    );
    if (width === 1210) {
      await tap(0);
      await tap(1);
      assert.equal(await page.locator(".line.full").count(), 1);
      const downloaded = page.waitForEvent("download");
      await page.locator("#share").click();
      const file = await downloaded;
      assert.equal(file.suggestedFilename(), "medium-calm-circle.html");
      const copy = join(dist, file.suggestedFilename());
      await file.saveAs(copy);
      assert.ok(!read(copy).includes('class="cell'));
      const friend = await browser.newPage();
      await friend.goto(pathToFileURL(copy).href);
      await friend.locator(".cell").first().waitFor({ timeout: 5000 });
      assert.equal(await friend.locator(".line.full").count(), 0);
      assert.equal(await friend.locator("h1").textContent(), "calm circle.");
      await friend.close();
    }
    console.log(
      "Passed",
      width,
      height,
      "drag, tap, keyboard, reload, solve, replay, share and offline preview",
    );
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  rmSync(dist, { recursive: true, force: true });
}
