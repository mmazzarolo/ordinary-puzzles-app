import { access, copyFile } from "node:fs/promises";
import { resolve } from "node:path";

// Use the web faces already distributed by the website, never the private
// native OTFs. CI's explicit fallback is resolved by Metro.
if (process.env.ALLOW_FONT_FALLBACK !== "1") {
  for (const weight of ["Bold", "Regular", "Semibold"]) {
    const file = "Averta-" + weight + ".woff2";
    const dest = resolve("assets/fonts", file);
    if (process.env.ORDINARY_PUZZLES_WEB_FONTS)
      await copyFile(
        resolve(process.env.ORDINARY_PUZZLES_WEB_FONTS, file),
        dest,
      );
    try {
      await access(dest);
    } catch {
      throw new Error(
        "Missing " +
          file +
          ". Set ORDINARY_PUZZLES_WEB_FONTS to the website's ordinary-puzzles-app-fonts directory, or ALLOW_FONT_FALLBACK=1 for tests.",
      );
    }
  }
}
