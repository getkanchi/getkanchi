#!/usr/bin/env node
// Writes public/og.png (the picture a link preview shows, 1200x630) and public/apple-touch-icon.png
// (180x180) in the site's look: graphite, Geist Mono, the mark, the headline, and the events from
// the home page with each state in the app's colour.
// Run it again after the headline or the events in src/lib/content.ts change: pnpm og
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { EVENTS, HEADLINE } from "../src/lib/content.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const woff2 = (pkg, file) =>
  readFileSync(
    join(root, "node_modules/@fontsource-variable", pkg, "files", file),
  ).toString("base64");
const sans = woff2("geist", "geist-latin-wght-normal.woff2");
const mono = woff2("geist-mono", "geist-mono-latin-wght-normal.woff2");
const mark = readFileSync(join(root, "public/favicon.svg"), "utf8");

// The same greys and state colours as src/styles/global.css (dark).
const C = {
  bg: "#0f100f",
  pane: "#070707",
  fg: "#ecece7",
  muted: "#a2a29b",
  faint: "#6f6f69",
  line: "rgb(236 236 231 / 14%)",
  failed: "hsl(347 77% 64%)",
  orphaned: "hsl(45 85% 62%)",
  succeeded: "hsl(158 64% 52%)",
};
const colour = {
  failed: C.failed,
  orphaned: C.orphaned,
  succeeded: C.succeeded,
  action: C.fg,
  plain: C.muted,
};
const html = (s = "") => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

// The events that tell the story: it failed, a task was lost, it ran again.
const rows = EVENTS.filter((e) => e.state !== "plain")
  .map(
    (e) => `<tr>
      <td class="t">${html(e.time.slice(0, 8))}</td>
      <td style="color:${colour[e.state]}">${e.state === "action" ? "› " : ""}${html(e.event)}</td>
      <td class="s">${html(e.subject)}</td>
    </tr>`,
  )
  .join("");

const base = `
  @font-face { font-family: Geist; src: url(data:font/woff2;base64,${sans}) format("woff2"); font-weight: 100 900; }
  @font-face { font-family: GeistMono; src: url(data:font/woff2;base64,${mono}) format("woff2"); font-weight: 100 900; }
  * { margin: 0; box-sizing: border-box; }
  html, body { width: 100%; height: 100%; background: ${C.bg}; color: ${C.fg};
    font-family: GeistMono, monospace; font-variant-ligatures: none; -webkit-font-smoothing: antialiased; }
  svg { display: block; }
  svg g { color: ${C.fg} !important; }
`;

const og = `<!doctype html><html><head><style>${base}
  body { padding: 64px 72px 60px; display: flex; flex-direction: column; }
  .name { display: flex; align-items: center; gap: 12px; font-size: 26px; font-weight: 500; letter-spacing: -0.03em; }
  .name svg { width: 30px; height: 30px; }
  h1 { margin-top: 52px; font-size: 62px; line-height: 1.08; font-weight: 500; letter-spacing: -0.055em; word-spacing: -0.18em; }
  h1 span { display: block; }
  .pane { margin-top: auto; background: ${C.pane}; border-radius: 6px; box-shadow: 0 0 0 1px ${C.line}; padding: 10px 0; }
  table { width: 100%; border-collapse: collapse; font-size: 21px; }
  td { padding: 9px 26px 9px 0; white-space: nowrap; }
  td:first-child { padding-left: 26px; }
  tr + tr { border-top: 1px solid rgb(255 255 255 / 7%); }
  .t { color: ${C.faint}; }
  .s { width: 100%; color: ${C.fg}; }
</style></head><body>
  <div class="name">${mark}Kanchi</div>
  <h1>${HEADLINE.split(/(?<=\.) /)
    .map((s) => `<span>${html(s)}</span>`)
    .join("")}</h1>
  <div class="pane"><table>${rows}</table></div>
</body></html>`;

const icon = `<!doctype html><html><head><style>${base}
  body { display: grid; place-items: center; }
  svg { width: 108px; height: 108px; }
</style></head><body>${mark}</body></html>`;

const browser = await chromium.launch();
try {
  for (const [html, width, height, file] of [
    [og, 1200, 630, "public/og.png"],
    [icon, 180, 180, "public/apple-touch-icon.png"],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      colorScheme: "dark",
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
