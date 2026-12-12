import { type CollectionEntry, getCollection } from "astro:content";
import { SITE } from "./site";

export type Release = CollectionEntry<"changelog">;

/** Newest first. */
export async function allReleases(): Promise<Release[]> {
  const releases = await getCollection("changelog");
  return releases.sort(
    (a, b) =>
      b.data.date.localeCompare(a.data.date) || b.id.localeCompare(a.id),
  );
}

/** The newest release's version: what the nav, the footer and the home page call the latest. */
export async function latestVersion(): Promise<string> {
  const [latest] = await allReleases();
  return latest?.data.version ?? SITE.version;
}

/** A release's own address: its version, or its file name when it has none. */
export function releaseSlug(release: Release): string {
  return release.data.version ?? release.id;
}

export function releaseHref(release: Release): string {
  return `/changelog/${releaseSlug(release)}/`;
}

/** "21 October 2026". */
export function releaseDate(release: Release): string {
  return new Date(`${release.data.date}T00:00:00Z`).toLocaleDateString(
    "en-GB",
    {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    },
  );
}
