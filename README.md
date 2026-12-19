# Kanchi website

The home page, the documentation and the changelog of [Kanchi](https://github.com/getkanchi/kanchi),
served at [kanchi.io](https://kanchi.io). Static, built with Astro. No server, no keys, no tracking.

## Run it

You need Node 22.23.4 or newer (what Astro 7 requires) and pnpm 12 (`packageManager` in `package.json`).

```sh
pnpm install
pnpm dev          # http://localhost:4321, hot reload (search needs a build)
pnpm build        # static files in dist/, then the search index in dist/pagefind/
pnpm preview      # serves dist/ on http://localhost:4321
pnpm lint         # Biome
pnpm check        # astro check (types)
pnpm og           # redraws public/og.png and public/apple-touch-icon.png
```

## What is where

| What                                         | File                                                                            |
| -------------------------------------------- | ------------------------------------------------------------------------------- |
| The home page                                | `src/pages/index.astro`                                                         |
| Its words and where each section leads       | `src/lib/content.ts` (each claim is what Kanchi 3.0 does)                       |
| Links                                        | `src/lib/links.ts`                                                              |
| Site name, address, description              | `src/lib/site.ts`                                                               |
| Colours, type sizes, radii, shadows (tokens) | `src/styles/tokens.css`, copied from the app prototype's `.k` and `.k.light`    |
| Utilities, buttons, prose, scroll effects    | `src/styles/global.css`                                                         |
| The band's shape, shared by SVG and WebGL    | `src/lib/band.ts`                                                               |
| The hero ribbon                              | `src/components/Ribbon.astro` (static SVG), `src/scripts/ribbon.ts` (WebGL2)    |
| Copy buttons on commands and code            | `src/scripts/copy.ts`                                                           |
| Title, description, preview, canonical       | `src/layouts/Base.astro`                                                        |
| Header and footer                            | `src/components/Nav.astro`, `src/components/Footer.astro`                       |
| The documentation's pages                    | `src/content/docs/*.md` (one file per page, at `/docs/…`)                       |
| Their layout, navigation and search          | `src/layouts/Docs.astro`, `src/lib/docs.ts`, `src/components/Search.astro`      |
| Old documentation addresses                  | `astro.config.mjs` (`OLD_DOCS`)                                                 |
| The release notes                            | `src/content/changelog/<date>.md` (one file per release)                        |
| Their pages and the feed                     | `src/pages/changelog/`, `src/layouts/Changelog.astro`, `src/lib/changelog.ts`   |
| Pictures of the app                          | `src/components/Shot.astro`, `src/lib/shots.ts`, `src/assets/prototype/`        |
| The logo mark                                | `src/lib/mark.ts`, `src/components/Mark.astro`, `public/favicon.svg`            |
| Link preview and home-screen icon            | `public/og.png`, `public/apple-touch-icon.png`, drawn by `scripts/og-image.mjs` |
| Release notes from Kanchi's commits          | `scripts/kanchi-release.mjs`, see `RELEASE.md`                                  |
| Screenshots from the real app                | `scripts/capture-kanchi-screenshots.mjs`, `scripts/kanchi-marketing-seed.py`    |

## Design

The site looks like the app it describes: the same neutral surfaces, the same Inter and JetBrains
Mono, the same status colours, radii and panels as Kanchi's next design. Someone who reads the docs
and then opens Kanchi should feel they never left. Kanchi is opened when something may be wrong, so
the site's job is the app's job: say plainly what is going on and what you can do about it, without
pulling at the eye.

**The band as a material.** In Kanchi a faint band marks where a measurement usually is, and the
line is what it is now. The hero turns that one idea into a surface: a soft ribbon of light (the
usual range), faint threads of earlier days woven through it, and Kanchi's line passing calmly
inside it. Nothing is out of range, so nothing is red. The band appears only where it means
something: the hero, the link preview, and the 404 page, where the line leaves the band. Text pages
do not carry it.

**The mark** is Kanchi's cube whose top face is an eye: one even-odd path in `src/lib/mark.ts`, filled
with the text colour; `public/favicon.svg` draws the same path. It is the favicon, the home-screen
icon, and sits beside the name in the header and footer.

**Questions with an answer and a next step.** Below the hero the page follows what someone asks when
a task fails: what is failing, what happened, can I run it again safely, who already dealt with it,
what if it happens again. Each answer sits beside the screen that shows it and ends in a link to the
page of the docs that goes further; the setup section ends in the Start page, the specs in the
settings.

**Docs are quieter.** The sidebar, search field and selected page look like the app's own
navigation; the page is one panel with the text at a reading measure, a table of contents beside it,
and copy buttons on code. No WebGL, no scroll effects behind text people read.

### Motion

- **One place moves on its own: the hero ribbon.** Every wave in it takes 11 to 61 seconds to
  repeat; the line never leaves the band; contrast is low and nothing flashes. It eases in over four
  seconds after load, and fades back as you scroll past.
- **Everything else moves only when you do:** sections rise into place as they enter (CSS
  scroll-driven animations, no script), and pages cross-fade between home, docs and changelog (View
  Transitions). Nothing moves in the periphery while you read.
- **Light on the machine.** One full-screen triangle, one draw call per frame, at most 30 frames a
  second, device pixel ratio capped at 1.5. Rendering stops when the hero is off-screen or the tab
  is hidden, and the clock only advances while it draws. The renderer is about 3 KB gzipped.
- **Fallbacks look finished.** The same band, threads and line are drawn as static SVG at build
  time from the same numbers (`src/lib/band.ts`); the WebGL canvas fades in over it only once it has
  drawn. Without WebGL2, with `prefers-reduced-motion`, or before the script loads, you see the
  SVG. With reduced motion nothing on the site moves: no ribbon, no scroll effects, no transitions.
  Browsers without scroll-driven animations (Firefox today) show sections in place.

In the code: tokens live in `tokens.css`, dark by default and light under
`prefers-color-scheme: light`; `title-1`, `title-2`, `btn`, `panel` and `prose` are the shared
utilities in `global.css`. Inter and JetBrains Mono (SIL Open Font License) are self-hosted from
`@fontsource-variable`. Code is not coloured. In the docs, `/` moves to the search box.

## The documentation

The pages describe Kanchi 3.0.0, with the app's own labels. Features that exist only on the app's
`overhaul` branch are not described until a release has them.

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

## Pictures of the app

The home page's pictures are **screens of the design prototype**, not of the released app: they show
Kanchi's next look, which is not released yet, and the page says so under the first picture. Replace
them with captures of the real app once it has the new look.

They were captured at 2× from the design prototype, which is not part of this repository, as
`src/assets/prototype/<name>-dark.png` and `-light.png`. The build writes them as WebP in up to six
widths, and the page shows the one for the visitor's theme.

`pnpm capture:kanchi` still captures the real app: it seeds a database, starts Kanchi from
`../kanchi`, and writes `src/assets/shots/<surface>-<theme>.png`. When the app has the new look,
capture the same views, and point `src/lib/shots.ts` and the names in `src/lib/content.ts` at them.

## Hosting

`pnpm build` writes a static site to `dist/`, so any static host works. The live site is on Vercel,
which builds each push to `main`. Old documentation addresses forward with small HTML pages that
the build writes, so they work on any host.
