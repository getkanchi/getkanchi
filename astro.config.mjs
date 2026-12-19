import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

/**
 * The old documentation's addresses (docs/content/ in the Next.js site) and where each one is now.
 * A static build writes each as a small page that forwards at once, so it works on any host.
 */
const OLD_DOCS = {
  "/docs/getting-started": "/docs/",
  "/docs/getting-started/introduction": "/docs/",
  "/docs/getting-started/quickstart": "/docs/",
  "/docs/getting-started/installation": "/docs/",
  "/docs/core": "/docs/",
  "/docs/core/architecture": "/docs/",
  "/docs/core/search-filtering": "/docs/find-a-task/",
  "/docs/core/task-progress": "/docs/report-progress/",
  "/docs/core/orphan-detection": "/docs/workers-and-orphans/",
  "/docs/core/worker-health": "/docs/workers-and-orphans/",
  "/docs/core/prometheus-metrics": "/docs/metrics/",
  "/docs/core/workflow-automation": "/docs/automate/",
  "/docs/configuration/authentication": "/docs/access/",
  "/docs/configuration/celery-integration": "/docs/configuration/",
};

export default defineConfig({
  site: "https://kanchi.io",
  integrations: [
    sitemap({
      // The forwarding pages above are not pages of their own.
      filter: (page) =>
        !Object.keys(OLD_DOCS).some(
          (from) => page === `https://kanchi.io${from}/`,
        ),
    }),
  ],
  redirects: OLD_DOCS,
  vite: { plugins: [tailwindcss()] },
  devToolbar: { enabled: false },
  // The site has one colour: code is set in the mono face, not coloured.
  markdown: { syntaxHighlight: false },
});
