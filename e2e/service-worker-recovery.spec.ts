import { expect, test, waitForHome } from "./fixtures";

test("keeps an invitation under the game scope and repairs an evicted shell", async ({
  page,
}) => {
  await page.goto("/play?p=91dda0837710");
  await waitForHome(page);
  expect(new URL(page.url()).pathname).toBe("/play/");
  expect(new URL(page.url()).search).toBe("?p=91dda0837710");

  const scope = await page.evaluate(async () => {
    const worker = await navigator.serviceWorker.ready;
    return worker.scope;
  });
  expect(scope).toBe(new URL("/play/", page.url()).href);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);

  // Browsers can drop cached data without removing the registration.
  const removed = await page.evaluate(async () => {
    const name = (await caches.keys()).find((k) =>
      k.startsWith("ordinary-puzzles-app-"),
    );
    return name && caches.delete(name);
  });
  expect(removed).toBe(true);
  await page.reload();
  await waitForHome(page);
  expect(
    await page.evaluate(async () => [
      Boolean(await caches.match("/play/")),
      Boolean(await caches.match(location.href)),
    ]),
  ).toEqual([true, false]);
});

test("leaves unlisted same-origin resources out of the offline cache", async ({
  page,
}) => {
  await page.goto("/play/");
  await waitForHome(page);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const result = await page.evaluate(async () => {
    const url = "/play/index.css?unlisted=1";
    const response = await fetch(url);
    await response.text();
    return [response.status, Boolean(await caches.match(url))];
  });
  expect(result).toEqual([200, false]);
});
