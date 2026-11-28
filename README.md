# Kanchi website

The home page, the documentation and the changelog of [Kanchi](https://github.com/getkanchi/kanchi),
served at [kanchi.io](https://kanchi.io). Static, built with Astro. No server, no keys, no tracking.

## Run it

You need Node 22.23.4 or newer (what Astro 7 requires) and pnpm 12 (`packageManager` in `package.json`).

```sh
pnpm install
pnpm dev          # http://localhost:4321, hot reload (search needs a build)
pnpm build        # static files in dist/, then the search index in dist/pagefind/
pnpm preview      # serves dist/
pnpm lint         # Biome
pnpm check        # astro check (types)
```

## What is where

| What                                   | File                                                                         |
| -------------------------------------- | ---------------------------------------------------------------------------- |
| The home page                          | `src/pages/index.astro`                                                      |
| Its words                              | `src/lib/content.ts` (each claim is what Kanchi 2.1.0 does)                  |
| Links                                  | `src/lib/links.ts`                                                           |
| Site name, address, description        | `src/lib/site.ts`                                                            |
| Colours, type, panes, buttons, prose   | `src/styles/global.css`                                                      |
| Title, description, preview, canonical | `src/layouts/Base.astro`                                                     |
| The documentation's pages              | `src/content/docs/*.md` (one file per page, at `/docs/…`)                    |
| Their layout, navigation and search    | `src/layouts/Docs.astro`, `src/lib/docs.ts`, `src/components/Search.astro`   |
| Old documentation addresses            | `astro.config.mjs` (`OLD_DOCS`)                                              |
| The release notes                      | `src/content/changelog/<date>.md` (one file per release)                     |
| Their pages and the feed               | `src/pages/changelog/`, `src/lib/changelog.ts`                               |
| Screenshots in their panes             | `src/components/Shot.astro`, `src/lib/shots.ts`, `src/assets/shots/`         |
| The logo mark                          | `src/components/Mark.astro`, `public/favicon.svg`                            |
| The link preview image                 | `public/og.png`, drawn by `scripts/og-image.mjs` (`pnpm og`)                 |
| Release notes from Kanchi's commits    | `scripts/kanchi-release.mjs`, see `RELEASE.md`                               |
| Screenshots from the real app          | `scripts/capture-kanchi-screenshots.mjs`, `scripts/kanchi-marketing-seed.py` |

## Design

Kanchi is what an engineer opens when a queue is stuck, so the site reads like the tools they
already have open: a log, a terminal, the dashboard itself. It shares Moebius's discipline
(restraint, real screenshots, literal copy, almost no script), not its look.

- **The product does the talking.** The first screen is a log of Celery events as Kanchi keeps
  them; every claim below it sits beside a screenshot of the screen that does it.
- **Monospace is the voice.** Headings, task names, times, versions and commands are in Geist Mono;
  prose stays in Geist, at a size and measure for reading.
- **Colour means a state.** Pages are greys: paper in light, graphite in dark, following the system.
  Outside the screenshots, the only colours are the app's state colours (failed, orphaned,
  succeeded), on the word that names the state.
- **The app keeps its own look.** The site's greys and monospace headings are the site's, not the
  app's. Kanchi itself looks as its users know it: dark by default, with its green, red and blue
  status pills. The screenshots show it exactly so, never restyled to match the site.
- **Machine output sits in a near-black pane in both themes:** screenshots, the event log, shell
  sessions. Everything else is flat, square-cornered and ruled with hairlines.
- **Questions, not steps.** The home page follows what someone on call asks: what is failing, what
  happened, can I run it again safely, who dealt with it, is anything stuck, are the queues keeping
  up, what if it happens again. Sections are
  compact, several to a screen.
- **Nothing moves.** No entrance or scroll effects, only colour on hover. The home page ships no script.

It leaves out gradients, glows, animated backgrounds, card grids, pills and badges, an icon per
item, uppercase eyebrows, logos, statistics and testimonials, and Moebius's own signatures: the
sticky step rail, the large sans headline, one-screen steps, blur-in words, the folder box and the
row of three facts.

In the code: the greys, the state colours and the pane are tokens on `:root` in `global.css`, with
`title-1`, `title-2`, `mono` and `btn` as the shared utilities. Geist and Geist Mono (SIL Open Font
License) are self-hosted from `@fontsource-variable`. Code is not coloured. In the docs, `/` moves
to the search box.

## The documentation

Each file in `src/content/docs/` is one page. Its front matter gives the `title`, a one-sentence
`description`, the part of the navigation (`group`: `Use` or `Run`) and its place in it (`order`).
`index.md` is `/docs/`; every other file is `/docs/<file name>/`. The page's title comes from the
front matter, so the Markdown starts with its first paragraph, which is shown as the lead.

Code is not coloured (`markdown.syntaxHighlight: false`). Search is
[Pagefind](https://pagefind.app): `pnpm build` indexes the documentation's text after Astro has
written `dist/`.

## The changelog

Each file in `src/content/changelog/` is one release, named by its date, with `title`,
`description`, `date`, `version` and `tags` in the front matter. `/changelog/` shows the newest in
full and lists the rest; each release has its own page at `/changelog/<version>/`, and
`/changelog/rss.xml` is the feed. `RELEASE.md` describes how a new entry is drafted.

## Screenshots

Screenshots are the app's own, taken at 2× by `pnpm capture:kanchi`, which seeds a database, starts
Kanchi from `../kanchi`, and writes `src/assets/shots/<surface>-dark.png` and `-light.png`. The build
writes them as WebP in up to four widths, and the page shows the one for the visitor's theme. Until a
light file exists, `Shot.astro` shows the dark one in both themes.

## Hosting

`pnpm build` writes a static site to `dist/`, so any static host works. The live site is on Vercel,
which builds each push to `main`. Old documentation addresses forward with small HTML pages that
the build writes, so they work on any host.
