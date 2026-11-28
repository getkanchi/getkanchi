/** Where the pages point. */
export const LINKS = {
  docs: "/docs/",
  start: "/docs/",
  changelog: "/changelog/",
  repo: "https://github.com/getkanchi/kanchi",
  releases: "https://github.com/getkanchi/kanchi/releases",
  discord: "https://discord.gg/gSp9wsu3k",
  licence: "https://github.com/getkanchi/kanchi/blob/main/LICENSE",
};

/** The GitHub release of one version. */
export function releaseUrl(version: string): string {
  return `${LINKS.releases}/tag/v${version}`;
}
