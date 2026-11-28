#!/usr/bin/env node
// Writes public/og.png (the picture a link preview shows, 1200x630) and public/apple-touch-icon.png
// (180x180) in the site's look: the page's colours, Geist, the mark, the headline.
// Run it again after the headline in src/lib/content.ts changes: pnpm og
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const font = readFileSync(
  join(
    root,
    "node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2",
  ),
).toString("base64");
const mark = readFileSync(join(root, "public/favicon.svg"), "utf8");
const headline = readFileSync(join(root, "src/lib/content.ts"), "utf8").match(
  /export const HEADLINE = "([^"]+)"/,
)?.[1];
if (!headline) throw new Error("No HEADLINE in src/lib/content.ts");

const base = `
  @font-face { font-family: Geist; src: url(data:font/woff2;base64,${font}) format("woff2"); font-weight: 100 900; }
  * { margin: 0; box-sizing: border-box; }
  html, body { width: 100%; height: 100%; background: #ffffff; color: #18181b;
    font-family: Geist, sans-serif; font-feature-settings: "ss01", "cv11"; -webkit-font-smoothing: antialiased; }
  svg { display: block; }
`;

const og = `<!doctype html><html><head><style>${base}
  body { padding: 76px 84px; display: flex; flex-direction: column; justify-content: space-between; }
  .name { display: flex; align-items: center; gap: 14px; font-size: 30px; font-weight: 500; letter-spacing: -0.02em; }
  .name svg { width: 38px; height: 38px; }
  h1 { font-size: 76px; line-height: 1.02; font-weight: 600; letter-spacing: -0.045em; }
  h1 span { display: block; }
  p { font-size: 26px; color: #71717a; letter-spacing: -0.005em; }
</style></head><body>
  <div class="name">${mark}Kanchi</div>
  <h1>${headline
    .split(/(?<=\.) /)
    .map((s) => `<span>${s}</span>`)
    .join("")}</h1>
  <p>A self-hosted dashboard for Celery. Open source, MIT.</p>
</body></html>`;

const icon = `<!doctype html><html><head><style>${base}
  body { display: grid; place-items: center; }
  svg { width: 112px; height: 112px; }
</style></head><body>${mark}</body></html>`;

const browser = await chromium.launch();
try {
  for (const [html, width, height, file] of [
    [og, 1200, 630, "public/og.png"],
    [icon, 180, 180, "public/apple-touch-icon.png"],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      colorScheme: "light",
    });
    await page.setContent(html);
    await page.evaluate(() => document.fonts.ready);
    writeFileSync(join(root, file), await page.screenshot({ type: "png" }));
    await page.close();
    console.log(`Wrote ${file}`);
  }
} finally {
  await browser.close();
}
