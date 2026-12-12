#!/usr/bin/env node
// Writes public/og.png (the picture a link preview shows, 1200x630) and public/apple-touch-icon.png
// (180x180) in the site's look: the app's dark tokens, Inter, the mark, the headline, and the band
// with its line, drawn from the same waves as the home page (src/lib/band.ts).
// Run it again after the headline in src/lib/content.ts or the band changes: pnpm og
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { bandSvg, FIELD } from "../src/lib/band.ts";
import { HEADLINE } from "../src/lib/content.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const woff2 = (pkg, file) =>
  readFileSync(
    join(root, "node_modules/@fontsource-variable", pkg, "files", file),
  ).toString("base64");
const sans = woff2("inter", "inter-latin-opsz-normal.woff2");
// The mark exactly as drawn (public/favicon.svg): it takes the text colour of a dark page.
const mark = readFileSync(join(root, "public/favicon.svg"), "utf8");
const markSvg = (size) =>
  mark.replace("<svg ", `<svg width="${size}" height="${size}" `);

// The app's dark tokens (src/styles/tokens.css).
const C = {
  bg: "#0a0a0b",
  fg: "#ededef",
  muted: "#a3a3aa",
  subtle: "#93939b",
};
const html = (s = "") => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const { band, edge, line, sheen } = bandSvg();
const stops = (key, colour, scale) =>
  sheen
    .map(
      (s) =>
        `<stop offset="${s.offset}%" stop-color="${colour}" stop-opacity="${(key === "light" ? 0.55 + 0.6 * s.light : s.glint) * scale}"/>`,
    )
    .join("");
const ribbon = `<svg class="ribbon" viewBox="0 0 ${FIELD.width} ${FIELD.height}" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="l" x1="0" x2="1">${stops("light", C.fg, 0.08)}</linearGradient>
    <linearGradient id="g" x1="0" x2="1">${stops("glint", "#fff", 0.07)}</linearGradient>
  </defs>
  <path d="${band}" fill="url(#l)"/>
  <path d="${band}" fill="url(#g)"/>
  <path d="${edge}" fill="none" stroke="#fff" stroke-opacity=".028" vector-effect="non-scaling-stroke"/>
  <path d="${line}" fill="none" stroke="${C.muted}" stroke-opacity=".05" stroke-width="10" vector-effect="non-scaling-stroke"/>
  <path d="${line}" fill="none" stroke="${C.muted}" stroke-width="2" vector-effect="non-scaling-stroke"/>
</svg>`;

const base = `
  @font-face { font-family: Inter; src: url(data:font/woff2;base64,${sans}) format("woff2"); font-weight: 100 900; }
  * { margin: 0; box-sizing: border-box; }
  html, body { width: 100%; height: 100%; background: ${C.bg}; color: ${C.fg};
    font-family: Inter, sans-serif; font-optical-sizing: auto; -webkit-font-smoothing: antialiased; }
  svg { display: block; }
`;

const og = `<!doctype html><html><head><style>${base}
  body { position: relative; overflow: hidden; padding: 64px 72px; }
  .name { display: flex; align-items: center; gap: 14px; font-size: 30px; font-weight: 550; letter-spacing: -0.006em; }
  h1 { margin-top: 56px; font-size: 68px; line-height: 1.04; font-weight: 550; letter-spacing: -0.032em; }
  h1 span { display: block; }
  .ribbon { position: absolute; left: 0; right: 0; bottom: 0; width: 1200px; height: 300px; }
  .where { position: absolute; right: 72px; top: 76px; font-size: 22px; color: ${C.subtle}; }
</style></head><body>
  <div class="name">${markSvg(34)}Kanchi</div>
  <p class="where">kanchi.io</p>
  <h1>${HEADLINE.split(/(?<=\.) /)
    .map((s) => `<span>${html(s)}</span>`)
    .join("")}</h1>
  ${ribbon}
</body></html>`;

// iOS rounds the corners itself: the mark sits on the app's dark background.
const icon = `<!doctype html><html><head><style>${base}
  body { display: grid; place-items: center; }
</style></head><body>${markSvg(124)}</body></html>`;

const browser = await chromium.launch();
try {
  for (const [page_, width, height, file] of [
    [og, 1200, 630, "public/og.png"],
    [icon, 180, 180, "public/apple-touch-icon.png"],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      colorScheme: "dark",
    });
    await page.setContent(page_);
    await page.evaluate(() => document.fonts.ready);
    writeFileSync(join(root, file), await page.screenshot({ type: "png" }));
    await page.close();
    console.log(`Wrote ${file}`);
  }
} finally {
  await browser.close();
}
