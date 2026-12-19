import { getImage } from "astro:assets";
import type { ImageMetadata } from "astro";

/**
 * The home page's pictures: screenshots of Kanchi at 2x in
 * src/assets/shots/<name>-dark.png and -light.png, taken by `pnpm capture:kanchi`
 * (scripts/capture-kanchi-screenshots.mjs).
 */
const FILES = import.meta.glob<{ default: ImageMetadata }>(
  "../assets/shots/*.png",
  { eager: true },
);
const WIDTHS = [480, 800, 1120, 1600, 2240];

export interface ShotSources {
  dark: string;
  light: string;
  /** A mid-size image for `src`. */
  src: string;
  /** The picture's size in CSS pixels (it is taken at 2x). */
  width: number;
  height: number;
}

function file(name: string, theme: "dark" | "light"): ImageMetadata {
  const image = FILES[`../assets/shots/${name}-${theme}.png`]?.default;
  if (!image)
    throw new Error(
      `No picture ${name}-${theme}.png in src/assets/shots (pnpm capture:kanchi takes them)`,
    );
  return image;
}

/** WebP in up to five widths, never wider than the picture itself. */
async function srcset(image: ImageMetadata): Promise<string[]> {
  const widths = WIDTHS.filter((w) => w < image.width);
  widths.push(image.width);
  const images = await Promise.all(
    widths.map((width) =>
      getImage({ src: image, width, format: "webp", quality: 82 }),
    ),
  );
  return images.map((img, i) => `${img.src} ${widths[i]}w`);
}

/** A picture in both themes; the page shows the one for the visitor's. */
export async function shotSources(name: string): Promise<ShotSources> {
  const dark = file(name, "dark");
  const light = file(name, "light");
  const [darkSet, lightSet] = await Promise.all([srcset(dark), srcset(light)]);
  return {
    dark: darkSet.join(", "),
    light: lightSet.join(", "),
    src: darkSet[Math.min(1, darkSet.length - 1)].split(" ")[0],
    width: Math.round(dark.width / 2),
    height: Math.round(dark.height / 2),
  };
}
