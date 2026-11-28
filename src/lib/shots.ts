import { getImage } from "astro:assets";
import type { ImageMetadata } from "astro";

const FILES = import.meta.glob<{ default: ImageMetadata }>(
  "../assets/shots/*.png",
  { eager: true },
);
const WIDTHS = [960, 1440, 1920, 2880];

export interface ShotSources {
  /** srcset of the dark screenshot, and of the light one when there is one. */
  dark: string;
  light?: string;
  /** A mid-size image for `src`: light when there is one. */
  src: string;
  /** The screenshot's size in CSS pixels (it is taken at 2×). */
  width: number;
  height: number;
}

function file(
  name: string,
  theme: "dark" | "light",
): ImageMetadata | undefined {
  return FILES[`../assets/shots/${name}-${theme}.png`]?.default;
}

/** WebP in four widths, never wider than the screenshot itself. */
async function srcset(image: ImageMetadata): Promise<string[]> {
  const widths = WIDTHS.filter((w) => w <= image.width);
  const images = await Promise.all(
    widths.map((width) =>
      getImage({ src: image, width, format: "webp", quality: 86 }),
    ),
  );
  return images.map((img, i) => `${img.src} ${widths[i]}w`);
}

/**
 * A screenshot of the app in the visitor's theme. Every screenshot has a dark file
 * (`<name>-dark.png`); the light one (`<name>-light.png`) is used when it exists.
 */
export async function shotSources(name: string): Promise<ShotSources> {
  const dark = file(name, "dark");
  if (!dark)
    throw new Error(`No screenshot ${name}-dark.png in src/assets/shots`);
  const light = file(name, "light");
  const darkSet = await srcset(dark);
  const lightSet = light ? await srcset(light) : undefined;
  const fallback = lightSet ?? darkSet;
  return {
    dark: darkSet.join(", "),
    light: lightSet?.join(", "),
    src: fallback[Math.min(1, fallback.length - 1)].split(" ")[0],
    width: Math.round(dark.width / 2),
    height: Math.round(dark.height / 2),
  };
}
