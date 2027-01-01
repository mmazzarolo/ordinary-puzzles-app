import { spawn } from "node:child_process";
import { once } from "node:events";
import waitOn from "wait-on";

const url = "http://127.0.0.1:8099";
const server = spawn(
  process.execPath,
  ["scripts/serve-static.mjs", "dist-web", "8099"],
  { env: { ...process.env, WEB_PUBLIC_PATH: "/play" }, stdio: "inherit" },
);
try {
  await waitOn({ resources: ["tcp:127.0.0.1:8099"], timeout: 15000 });
  if (server.exitCode !== null) throw Error("Unable to start the game server");
  for (const engine of ["chromium", "firefox", "webkit"]) {
    const runner = spawn(process.execPath, ["scripts/test-web-game.mjs", url], {
      stdio: "inherit",
      env: {
        ...process.env,
        PLAYWRIGHT_BROWSERS_PATH:
          process.env.PLAYWRIGHT_BROWSERS_PATH || ".playwright-browsers",
        BROWSER: engine,
        BROWSER_BIN: engine === "chromium" ? process.env.BROWSER_BIN || "" : "",
      },
    });
    const [exit] = await once(runner, "exit");
    if (exit !== 0) throw Error(engine + " game tests failed");
  }
} finally {
  server.kill();
}
