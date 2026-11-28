import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { allReleases, releaseHref } from "../../lib/changelog";

/** The releases as an RSS feed, newest first, each with its full notes. */
export async function GET(context: APIContext) {
  const releases = await allReleases();
  return rss({
    title: "Kanchi releases",
    description: "What changed in each Kanchi release.",
    site: context.site ?? "https://kanchi.io",
    items: releases.map((release) => ({
      title: release.data.version
        ? `${release.data.version}: ${release.data.title}`
        : release.data.title,
      description: release.data.description,
      pubDate: new Date(`${release.data.date}T00:00:00Z`),
      link: releaseHref(release),
      content: release.rendered?.html,
    })),
  });
}
