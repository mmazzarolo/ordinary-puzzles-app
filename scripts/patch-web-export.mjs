import { createHash } from "node:crypto";
import { copyFile, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const outputDir = path.resolve(process.env.WEB_OUTPUT_DIR || "dist-web");
const publicPath = normalizePublicPath(process.env.WEB_PUBLIC_PATH);

function normalizePublicPath(value) {
  if (!value || value === "/") return "";
  if (value === ".") return ".";
  const prefixed = value.startsWith("/") ? value : `/${value}`;
  return prefixed.endsWith("/") ? prefixed.slice(0, -1) : prefixed;
}

function prefixRootAssetReferences(html) {
  if (!publicPath) return html;
  return html
    .replaceAll('href="/', `href="${publicPath}/`)
    .replaceAll('src="/', `src="${publicPath}/`);
}

function prefixBundleAssetReferences(source) {
  if (!publicPath) return source;
  return source
    .replaceAll('"/assets/', `"${publicPath}/assets/`)
    .replaceAll("'/assets/", `'${publicPath}/assets/`);
}

async function findFiles(directory, extension) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => {
      const entryPath = path.join(directory, entry.name);
      if (entry.isDirectory()) return findFiles(entryPath, extension);
      return entry.name.endsWith(extension) ? [entryPath] : [];
    }),
  );
  return files.flat();
}

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => {
      const entryPath = path.join(directory, entry.name);
      return entry.isDirectory() ? listFiles(entryPath) : [entryPath];
    }),
  );
  return files.flat();
}

const indexPath = path.join(outputDir, "index.html");
const indexHtml = await readFile(indexPath, "utf8");
await writeFile(indexPath, prefixRootAssetReferences(indexHtml));

const jsFiles = await findFiles(path.join(outputDir, "_expo"), ".js");
await Promise.all(
  jsFiles.map(async (filePath) => {
    const source = await readFile(filePath, "utf8");
    await writeFile(filePath, prefixBundleAssetReferences(source));
  }),
);

// Metro exports only the @3x image when the source has no other scale.
// React Native Web also requests the unsuffixed URL on standard displays.
for (const image of await findFiles(outputDir, ".png")) {
  if (/duck-rabbit\.[0-9a-f]+@3x\.png$/.test(image))
    await copyFile(image, image.replace("@3x.png", ".png"));
}

const serviceWorkerPath = path.join(outputDir, "service-worker.js");
const serviceWorkerSource = await readFile(serviceWorkerPath, "utf8");
const precachePaths = (await listFiles(outputDir))
  .filter(
    (filePath) =>
      filePath !== serviceWorkerPath &&
      filePath !== indexPath &&
      !filePath.endsWith("electron.js"),
  )
  .map(
    (filePath) =>
      `./${path.relative(outputDir, filePath).split(path.sep).join("/")}`,
  )
  .sort();
precachePaths.unshift("./");

const cacheVersionHash = createHash("sha256");
// A worker-only release must stage its own cache while old tabs remain open.
cacheVersionHash.update(serviceWorkerSource);
for (const filePath of (await listFiles(outputDir))
  .filter((filePath) => filePath !== serviceWorkerPath)
  .sort()) {
  cacheVersionHash.update(path.relative(outputDir, filePath));
  cacheVersionHash.update(await readFile(filePath));
}
const cacheVersion = cacheVersionHash.digest("hex").slice(0, 16);

const versionedServiceWorker = serviceWorkerSource.replace(
  '/* __CACHE_VERSION__ */ "development"',
  JSON.stringify(cacheVersion),
);
if (versionedServiceWorker === serviceWorkerSource) {
  throw new Error("Unable to inject the service-worker cache version");
}
const patchedServiceWorker = versionedServiceWorker.replace(
  "/* __PRECACHE_MANIFEST__ */ []",
  JSON.stringify(
    precachePaths.filter((path) => !path.endsWith(".mp3")),
    null,
    2,
  ),
);
if (patchedServiceWorker === versionedServiceWorker) {
  throw new Error("Unable to inject the service-worker precache manifest");
}
const withMusic = patchedServiceWorker.replace(
  "/* __MUSIC__ */ []",
  JSON.stringify(precachePaths.filter((path) => path.endsWith(".mp3"))),
);
if (withMusic === patchedServiceWorker) {
  throw new Error("Unable to inject the service-worker music manifest");
}
await writeFile(serviceWorkerPath, withMusic);
