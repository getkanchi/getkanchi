import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

/** The documentation: one Markdown file per page in src/content/docs. */
const docs = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/docs" }),
  schema: z.object({
    title: z.string(),
    /** One sentence: the page's description for search engines. */
    description: z.string(),
    /** Which part of the navigation it is in. */
    group: z.enum(["Use", "Run"]),
    /** Its place in that part. */
    order: z.number(),
  }),
});

/** The release notes: one Markdown file per release in src/content/changelog, named by its date. */
const changelog = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/changelog" }),
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    /** The release date, YYYY-MM-DD. */
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    version: z.string().optional(),
    tags: z.array(z.string()).optional(),
  }),
});

export const collections = { docs, changelog };
