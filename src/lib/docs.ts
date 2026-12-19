import { type CollectionEntry, getCollection } from "astro:content";

export type Doc = CollectionEntry<"docs">;

/** The parts of the documentation's navigation, in order. */
export const GROUPS = ["Use", "Run"] as const;

/** Where a page is: the page with the id "index" is the documentation's first page. */
export function docHref(doc: Doc): string {
  return doc.id === "index" ? "/docs/" : `/docs/${doc.id}/`;
}

/** Every page in reading order: part by part, then by `order`. */
export async function allDocs(): Promise<Doc[]> {
  const docs = await getCollection("docs");
  return docs.sort(
    (a, b) =>
      GROUPS.indexOf(a.data.group) - GROUPS.indexOf(b.data.group) ||
      a.data.order - b.data.order ||
      a.id.localeCompare(b.id),
  );
}
