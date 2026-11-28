# Kanchi Release Notes

This repo has a local release-notes helper for the recurring Kanchi flow. It
does not push, tag, deploy, or change GitHub workflows.

From `getkanchi`, run:

```bash
pnpm release:kanchi --version 2.1.1
```

The command:

- reads the Kanchi repo from `../kanchi`;
- chooses `v<version>` as the head when that tag already exists, otherwise
  uses `HEAD`;
- chooses the previous reachable Kanchi tag as the base unless `--base` is
  provided;
- asks the local `codex` CLI to inspect the Kanchi changes in read-only mode;
- writes a website changelog entry to `src/content/changelog/<date>.md`
  (plain Markdown, with the same front matter as the other entries);
- writes maintainer analysis and a GitHub-release-ready body to
  `.release-workbench/`.

Useful variants:

```bash
# Prepare context and a prompt, but do not call Codex.
pnpm release:kanchi --version 2.1.1 --no-agent

# Compare a specific Kanchi range.
pnpm release:kanchi --version 2.1.1 --base v2.1.0 --head HEAD

# Document an already-created Kanchi tag.
pnpm release:kanchi --version 2.1.0
```

After the command finishes:

1. Review the generated `src/content/changelog/<date>.md`. Each item is a
   `###` heading and a paragraph; keep it plain Markdown.
2. Run `pnpm build`. The entry gets its own page at `/changelog/<version>/`,
   the top of `/changelog/` and the RSS feed at `/changelog/rss.xml`.
3. Commit and push `getkanchi` to `main` for the normal autodeploy.
4. Use `.release-workbench/kanchi-<version>/github-release.md` when creating the
   GitHub release in the Kanchi repo.

Kanchi links to `https://kanchi.io/changelog#<version>` from its version badge.
The changelog page forwards that address to `/changelog/<version>/`, so keep
`version` in the front matter.
