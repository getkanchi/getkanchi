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
| Colours, type, the buttons, the prose  | `src/styles/global.css`                                                      |
| Title, description, preview, canonical | `src/layouts/Base.astro`                                                     |
| The documentation's pages              | `src/content/docs/*.md` (one file per page, at `/docs/…`)                    |
| Their layout, navigation and search    | `src/layouts/Docs.astro`, `src/lib/docs.ts`, `src/components/Search.astro`   |
| Old documentation addresses            | `astro.config.mjs` (`OLD_DOCS`)                                              |
| The release notes                      | `src/content/changelog/<date>.md` (one file per release)                     |
| Their pages and the feed               | `src/pages/changelog/`, `src/lib/changelog.ts`                               |
| Screenshots as windows                 | `src/components/Shot.astro`, `src/lib/shots.ts`, `src/assets/shots/`         |
| The motion                             | `src/styles/global.css` (bottom), `src/components/Motion.astro`              |
| The logo mark                          | `src/components/Mark.astro`, `public/favicon.svg`                            |
| The link preview image                 | `public/og.png`, drawn by `scripts/og-image.mjs` (`pnpm og`)                 |
| Release notes from Kanchi's commits    | `scripts/kanchi-release.mjs`, see `RELEASE.md`                               |
| Screenshots from the real app          | `scripts/capture-kanchi-screenshots.mjs`, `scripts/kanchi-marketing-seed.py` |

## The look

One colour and its greys, set on `:root` in `global.css`; light and dark follow the visitor's system
setting, and there is no toggle. There is no accent colour, no icons on cards, no badges or
gradients. The only colour on a page is inside the product's screenshots. Type is Geist and Geist
Mono (SIL Open Font License), self-hosted from `@fontsource-variable`.

Motion is CSS with one small script: the headline's words come in from a blur, and each screenshot
comes into focus once when 15% of it is in view. Both are off when the visitor asks for less motion.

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
