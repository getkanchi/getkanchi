#!/usr/bin/env node
/**
 * The home page's pictures, taken from a real Kanchi: `pnpm capture:kanchi`.
 *
 * One run starts everything on ports nobody uses (a Redis in Docker, Kanchi's backend serving its
 * built UI, eight Celery workers of the demo shop in scripts/kanchi-demo, a stand-in for Slack),
 * seeds a week of history through Kanchi's own ingest, plays the story the pictures tell, and
 * writes src/assets/shots/<name>-dark.png and -light.png at device scale 2. It stops exactly what
 * it started (by recorded pid and container id), also when a step fails.
 *
 * The story, in order:
 *   1. A calm week and a calm morning: seven workers online, the usual failures. `dashboard`.
 *   2. payments.internal slows down: charge_subscription fails with GatewayTimeout (about a
 *      hundred times in the last hour, back-dated through the ingest, then live), and sync-3 is
 *      stopped while it runs a push_order_updates batch. `failing`, `task`, `rerun`.
 *   3. One failed charge is sent again through "Edit and rerun" with a longer timeout, and works.
 *      `record`. Then the four workflows with the runs they made on the way. `workflows`.
 *
 * Environment and flags:
 *   KANCHI_DIR    the Kanchi checkout (default ../kanchi), with agent/.venv and frontend/node_modules
 *   --work-dir    scratch directory for the database, logs and the pid record
 *                 (default .capture-workbench)
 *   --skip-build  use the UI already built into $KANCHI_DIR/agent/ui
 *   --only a,b    capture only these pictures (the story still runs)
 *   --headed      show the browser
 *   --keep-open   leave everything running at the end (or after a failure) until Ctrl-C
 *
 * Needs Docker, the Kanchi checkout's Python environment and Playwright's Chromium
 * (`pnpm exec playwright install chromium`).
 */

import { execFile, spawn } from "node:child_process";
import { openSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createServer as createNetServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { chromium } from "playwright";

const run = promisify(execFile);
const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "..");
const args = parseArgs(process.argv.slice(2));

const kanchiDir = resolve(repoRoot, process.env.KANCHI_DIR ?? "../kanchi");
const workDir = resolve(repoRoot, args["work-dir"] ?? ".capture-workbench");
const outDir = join(repoRoot, "src", "assets", "shots");
const demoDir = join(scriptDir, "kanchi-demo");
const seedScript = join(scriptDir, "kanchi-marketing-seed.py");
const python = join(kanchiDir, "agent", ".venv", "bin", "python");
const only = args.only ? new Set(String(args.only).split(",")) : null;
const THEMES = ["dark", "light"];
const CHARGE = "billing.tasks.charge_subscription";
// Runs whose arguments Celery cut off. Two, so the selection bar's sentence is about a plural:
// Kanchi f959b2cf writes "1 have cut-off arguments and is left out of a rerun" for one.
const CUT_OFF_RUNS = 2;

// Ports a developer's sandbox and the site's previews use; never taken, even when free.
const RESERVED_PORTS = new Set([
  3000, 4343, 4344, 4345, 8765, 13000, 16379, 18765, 18766,
]);

// The eight workers: name, queues, pool and concurrency. sync-3 joins after the calm pictures
// and is stopped with a task running (prefork, so a cold shutdown ends the task with it).
const WORKERS = [
  ["billing-1", "billing", "threads", 8],
  ["billing-2", "billing", "threads", 8],
  ["jobs-1", "mailer,cleanup,reports", "threads", 4],
  ["media-1", "media", "threads", 4],
  ["search-1", "search", "threads", 2],
  ["sync-1", "sync", "threads", 2],
  ["sync-2", "sync", "threads", 2],
];
const SYNC_3 = ["sync-3", "sync", "prefork", 2];

/** Everything this run started, in start order; written to <work>/started.json as it grows. */
const started = [];
let stopping = null;

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    console.error(`\n${signal}: stopping what the capture started…`);
    stopAll().finally(() => process.exit(130));
  });
}

async function main() {
  await checkKanchi();
  await rm(workDir, { recursive: true, force: true });
  await mkdir(join(workDir, "logs"), { recursive: true });
  await mkdir(join(workDir, "host"), { recursive: true });
  await mkdir(outDir, { recursive: true });
  // Kanchi names the process that sends a rerun after the machine (`gen<pid>@<hostname>`); in a
  // container that would be the container's name. Here it is "kanchi", so no picture can show
  // the name of the computer that took it.
  await writeFile(
    join(workDir, "host", "sitecustomize.py"),
    'import socket\nsocket.gethostname = lambda: "kanchi"\n',
  );

  if (!args["skip-build"]) {
    step("Building Kanchi's UI into agent/ui");
    await run("make", ["build-ui"], { cwd: kanchiDir, maxBuffer: 64 << 20 });
  }

  step("Starting Redis in Docker");
  const redisPort = await startRedis();
  const brokerUrl = `redis://127.0.0.1:${redisPort}/0`;
  const databaseUrl = `sqlite:///${join(workDir, "kanchi.db")}`;

  step("Writing eight days of history through Kanchi's ingest");
  const history = await seed([
    "history",
    "--kanchi-dir",
    kanchiDir,
    "--database-url",
    databaseUrl,
  ]);
  console.log(`  ${history.events.toLocaleString("en-US")} events`);

  const slack = await startSlack();
  const apiPort = await freePort();
  const api = `http://127.0.0.1:${apiPort}`;

  step(`Starting Kanchi on ${api}`);
  startProcess("kanchi", python, ["app.py"], {
    cwd: join(kanchiDir, "agent"),
    env: {
      ...process.env,
      PYTHONPATH: join(workDir, "host"),
      WS_HOST: "127.0.0.1",
      WS_PORT: String(apiPort),
      DATABASE_URL: databaseUrl,
      CELERY_BROKER_URL: brokerUrl,
      AUTH_ENABLED: "false",
      DEVELOPMENT_MODE: "false",
      LOG_LEVEL: "WARNING",
      KANCHI_PUBLIC_URL: api,
      WEBHOOK_ALLOW_HTTP: "true",
      WEBHOOK_ALLOW_PRIVATE_NETWORKS: "true",
    },
  });
  await waitFor(
    "Kanchi to answer",
    async () => (await fetch(`${api}/api/health`)).ok,
    60,
  );

  step("Starting seven workers");
  for (const worker of WORKERS) startWorker(worker, brokerUrl);
  await waitForWorkers(
    api,
    WORKERS.map(([name]) => name),
  );

  step("Sending live work, and making the workflows");
  startProcess(
    "traffic",
    python,
    [seedScript, "traffic", "--broker-url", brokerUrl],
    {
      cwd: scriptDir,
    },
  );
  await seed(["workflows", "--api-url", api, "--slack-url", slack.url]);
  await seed(["send", "--broker-url", brokerUrl, "exports", "--count", "3"]);
  await waitFor(
    "the export check to run",
    async () => (await workflowRuns(api))["Nightly export check"] >= 3,
    90,
  );
  await seed([
    "workflows",
    "--api-url",
    api,
    "--switch-off",
    "Nightly export check",
  ]);
  // A minute of live work, so the dashboard's latest minutes are as busy as the history's.
  await sleep(45_000);

  const browser = await chromium.launch({ headless: !args.headed });
  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30_000);
    // No HTTP cache. Kanchi f959b2cf answers a revalidated /ui/ (304 Not Modified) with the API's
    // Content-Security-Policy, and Chrome applies it to the cached page, so a reload a few minutes
    // in blocks every script and leaves "Connecting to Kanchi…" on the screen.
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    const app = new App(page, api);
    await app.open("/ui/");

    step("Calm: the dashboard");
    await capture(app, "dashboard", { width: 1280, height: 800 }, () =>
      app.openUntil("/ui/", [
        "Everything is running as usual",
        /All 7 workers are online/,
      ]),
    );

    step("payments.internal slows down; sync-3 joins and is stopped mid-task");
    // The CRM rate-limits a few pages; the workflow retries them 30 s later.
    await seed([
      "send",
      "--broker-url",
      brokerUrl,
      "rate-limits",
      "--count",
      "4",
      "--hold",
      "3",
    ]);
    await seed(["flag", "--broker-url", brokerUrl, "gateway_slow", "on"]);
    await seed([
      "spike",
      "--kanchi-dir",
      kanchiDir,
      "--database-url",
      databaseUrl,
    ]);
    const orphan = await strandBatchOnSync3(api, brokerUrl);
    await seed([
      "send",
      "--broker-url",
      brokerUrl,
      "charges",
      "--count",
      "4",
      "--gap",
      "1",
    ]);
    const cut = (
      await seed([
        "send",
        "--broker-url",
        brokerUrl,
        "cut-off-charge",
        "--count",
        String(CUT_OFF_RUNS),
      ])
    ).ids;
    await waitFor(
      "the live charges to fail three times",
      async () => {
        const ends = await Promise.all(cut.map((id) => latest(api, id)));
        return ends.every((event) => event?.event_type === "task-failed");
      },
      120,
    );
    const failures = await liveFailures(api, cut);
    console.log(`  orphaned ${orphan}; live failures ${failures.length}`);

    await capture(
      app,
      "failing",
      { width: 1024, height: 900 },
      () =>
        app.openUntil("/ui/", [
          /charge_subscription is failing/,
          /Its worker went offline while it ran/,
        ]),
      // Down to the end of the "Also failing" list.
      () => app.mainClip({ fit: page.getByTestId("failing-tasks") }),
    );

    const panel = page.getByTestId("task-run-panel");
    const rows = page.locator("tbody tr[data-row]");
    await capture(
      app,
      "task",
      { width: 1340, height: 1000 },
      async () => {
        await app.open(`/ui/runs?task=${failures[0]}`);
        await panel.getByText("Attempts").waitFor();
      },
      // Down to the folded traceback under the arguments and the attempts, ending where a row
      // of the list beside it ends if one ends in the gap before the next heading (22 px).
      () =>
        app.mainClip({
          fit: panel.getByRole("button", { name: /^Traceback/ }),
          margin: 20,
          snap: rows,
        }),
    );

    await capture(
      app,
      "rerun",
      { width: 1024, height: 900 },
      async () => {
        await app.open(
          `/ui/runs?filters=${encodeURIComponent(`state:FAILED;task:${CHARGE}`)}`,
        );
        await rows.first().waitFor();
        const ids = await rows.evaluateAll((trs) =>
          trs.map((tr) => tr.dataset.row),
        );
        // The newest runs down to the last cut-off one, and at least six.
        const last = Math.max(...cut.map((id) => ids.indexOf(id)));
        if (last < 0 || cut.some((id) => !ids.includes(id)))
          throw new Error("The cut-off runs are not in the list");
        const picked = ids.slice(0, Math.max(6, last + 1));
        for (const id of picked) {
          await page
            .getByRole("checkbox", { name: `Select task ${id}` })
            .click();
        }
        await page
          .getByTestId("selection-bar")
          .getByText(/have cut-off arguments/)
          .waitFor();
      },
      () =>
        // Nine rows: down to the line under the ninth.
        app.mainClip({ fit: rows.nth(8), margin: 0 }),
    );

    step("Edit and rerun one failed charge with a longer timeout");
    await page.setViewportSize({ width: 1340, height: 1000 });
    await app.theme("dark");
    await app.open(`/ui/runs?task=${failures[1]}`);
    await editAndRerun(page);
    // Who reran it and what changed are known only to the tab that sent the rerun (a reload
    // shows "Rerun at …, worked."), so the picture is taken in this tab, without opening it again.
    if (!only || only.has("record")) {
      // The header, the rerun line, and the arguments it changed.
      await shoot(app, "record", () =>
        app.panelClip({
          width: 452,
          fit: panel.getByText("timeout=", { exact: true }),
        }),
      );
    }

    step("The workflows and their runs");
    await capture(
      app,
      "workflows",
      { width: 1024, height: 900 },
      async () => {
        await app.open("/ui/workflows");
        await page.getByTestId("workflow-row").first().waitFor();
      },
      () => app.mainClip({ fit: page.locator('[aria-label="Workflows"]') }),
    );
    await context.close();
  } finally {
    await browser.close().catch(() => {});
  }
  console.log(`Slack received ${slack.received()} messages.`);
  step(`Pictures in ${relative(outDir)}`);
}

/* ------------------------------------------------------------------ the story */

async function strandBatchOnSync3(api, brokerUrl) {
  startWorker(SYNC_3, brokerUrl);
  await waitForWorkers(api, ["sync-3"]);
  // Only sync-3 takes from the sync queue while the ERP hangs, and nothing else is sent to it.
  await seed(["flag", "--broker-url", brokerUrl, "pause_sync", "on"]);
  await seed(["consumers", "--broker-url", brokerUrl, "stop"]);
  await sleep(1500);
  await seed(["flag", "--broker-url", brokerUrl, "erp_slow", "on"]);
  const batch = (
    await seed(["send", "--broker-url", brokerUrl, "stranded-batch"])
  ).ids[0];
  await waitFor(
    "sync-3 to start the batch",
    async () => (await latest(api, batch))?.event_type === "task-started",
    30,
  );
  await seed(["flag", "--broker-url", brokerUrl, "erp_slow", "off"]);
  await sleep(4000);
  // A cold shutdown: sync-3 says it goes offline and ends the batch it was running.
  const sync3 = started.find((p) => p.name === "worker sync-3");
  process.kill(sync3.pid, "SIGQUIT");
  await waitFor("sync-3 to exit", async () => !alive(sync3.pid), 20).catch(() =>
    killGroup(sync3, "SIGKILL"),
  );
  await waitFor(
    "Kanchi to mark the batch orphaned",
    async () => (await latest(api, batch))?.is_orphan === true,
    30,
  );
  await seed(["consumers", "--broker-url", brokerUrl, "start"]);
  await seed(["flag", "--broker-url", brokerUrl, "pause_sync", "off"]);
  return batch;
}

/** Live charges that failed after three attempts with arguments Kanchi holds whole, newest first. */
async function liveFailures(api, cut) {
  const query = new URLSearchParams({
    limit: "50",
    filters: `state:FAILED;task:${CHARGE}`,
    sort_by: "timestamp",
    sort_order: "desc",
  });
  const list = await getJson(`${api}/api/events/recent?${query}`);
  const ids = [];
  for (const task of list.data ?? list.events ?? []) {
    if (cut.includes(task.task_id) || ids.length >= 4) continue;
    const events = await getJson(`${api}/api/events/${task.task_id}`);
    const starts = events.filter((e) => e.event_type === "task-started").length;
    const live = events.some((e) => e.event_type === "task-sent");
    if (starts === 3 && live) ids.push(task.task_id);
  }
  if (ids.length < 2)
    throw new Error(`Only ${ids.length} live failures with three attempts`);
  return ids;
}

async function editAndRerun(page) {
  const panel = page.getByTestId("task-run-panel");
  await panel.getByRole("button", { name: "Edit and rerun" }).click();
  const field = await findTimeoutField(panel);
  await field.fill("30");
  await field.press("Tab");
  await panel
    .getByRole("button", { name: /^Rerun/ })
    .last()
    .click();
  // The run's history line follows the rerun live: running, then worked.
  await panel
    .getByTestId("rerun-line")
    .getByText(/worked/)
    .waitFor({ timeout: 90_000 });
}

/** The editor's input for the charge's `timeout` keyword (10.0, which the rerun raises to 30). */
async function findTimeoutField(panel) {
  // The editor labels a keyword argument's input with its name and "=", as the panel shows it.
  const field = panel.locator(
    'input[aria-label="timeout="], input[aria-label="timeout"]',
  );
  await field.first().waitFor();
  if ((await field.count()) !== 1)
    throw new Error("No single timeout field in the rerun editor");
  return field;
}

/* ------------------------------------------------------------------ the browser */

class App {
  constructor(page, api) {
    this.page = page;
    this.api = api;
  }

  /** The theme the app starts in on its next load. */
  async theme(theme) {
    await this.page.emulateMedia({ colorScheme: theme });
    await this.page.evaluate(
      (t) => localStorage.setItem("kanchi-theme", t),
      theme,
    );
  }

  /** Switches the open page's theme with the app's own button in the sidebar, without a reload. */
  async switchTheme(theme) {
    const { page } = this;
    const current = await page.evaluate(() =>
      document.documentElement.classList.contains("light") ? "light" : "dark",
    );
    if (current !== theme) {
      await page
        .getByRole("button", { name: `Switch to ${theme} theme` })
        .click();
    }
    await page.waitForFunction(
      (t) => document.documentElement.classList.contains(t),
      theme,
    );
    await page.emulateMedia({ colorScheme: theme });
  }

  async open(path) {
    await this.page.goto(`${this.api}${path}`, { waitUntil: "networkidle" });
  }

  /** Opens `path` again every 15 s until it shows every one of `texts`, for up to 2 minutes. */
  async openUntil(path, texts) {
    const deadline = Date.now() + 120_000;
    for (;;) {
      await this.open(path);
      const shown = await Promise.all(
        texts.map((text) =>
          this.page
            .getByText(text)
            .first()
            .waitFor({ timeout: 15_000 })
            .then(
              () => true,
              () => false,
            ),
        ),
      );
      if (shown.every(Boolean)) return;
      if (Date.now() > deadline) {
        const missing = texts.filter((_, i) => !shown[i]).join(", ");
        // biome-ignore lint/performance/useDomNodeTextContent: Playwright's text as shown
        const main = await this.page.locator("main").innerText();
        throw new Error(
          `${path} never showed ${missing}. It showed:\n${main.slice(0, 600)}`,
        );
      }
    }
  }

  /**
   * Nothing loading, no toast or tooltip, fonts in, the pointer out of the way. A toast or an
   * error that stays is a failed capture, not a picture.
   */
  async settle() {
    const { page } = this;
    await page.mouse.move(1, 1);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(
      () =>
        // biome-ignore lint/performance/useDomNodeTextContent: only text on screen counts here
        !document.body.innerText.match(/Loading|Could not|Reconnecting/) &&
        !document.querySelector('[data-testid="notifications"] > *') &&
        !document.querySelector("nuxt-error-overlay, vite-error-overlay"),
      null,
      { timeout: 20_000 },
    );
    await page.waitForTimeout(1200);
  }

  /**
   * The page's panel, from its top: `height` tall, or down to `fit` (a locator) and `margin`
   * (by default as wide as the panel's own padding).
   */
  async mainClip(options) {
    return this.clip(this.page.locator("main"), options);
  }

  /** The run panel beside the list, from its top, at most `width` wide. */
  async panelClip({ width, ...options }) {
    const clip = await this.clip(
      this.page.getByTestId("task-run-panel"),
      options,
    );
    return { ...clip, width: Math.min(width, clip.width) };
  }

  async clip(area, { height, fit, margin = 24, snap }) {
    const box = await area.boundingBox();
    let bottom = box.y + (height ?? box.height);
    if (fit) {
      const target = await fit.first().boundingBox();
      const under = target.y + target.height;
      bottom = under + margin;
      if (snap) {
        // End where one of `snap` (rows of a list beside it) ends, if one ends in the space
        // under `fit`, rather than through the middle of a row.
        const edges = await snap.evaluateAll((els) =>
          els.map((el) => el.getBoundingClientRect().bottom),
        );
        bottom =
          edges.find((y) => y >= under + 6 && y <= under + margin) ?? bottom;
      }
    }
    const h = Math.ceil(bottom - box.y);
    if (h > box.height)
      throw new Error(
        `The crop (${h} px) is taller than its area (${box.height} px)`,
      );
    return { x: box.x, y: box.y, width: box.width, height: h };
  }
}

/**
 * One picture in both themes: `open` brings the view to its state, in the dark theme, and `clip`
 * says what to keep (null: the whole window).
 */
async function capture(app, name, viewport, open, clip = async () => null) {
  if (only && !only.has(name)) return;
  await app.page.setViewportSize(viewport);
  await app.theme("dark");
  await open();
  await shoot(app, name, clip);
}

/**
 * The open view in each theme. The theme changes in place, so both pictures show the same
 * moment of a live page (opening it twice, the counts and the newest rows would differ).
 */
async function shoot(app, name, clip) {
  for (const theme of THEMES) {
    await app.switchTheme(theme);
    await app.settle();
    const box = await clip();
    const path = join(outDir, `${name}-${theme}.png`);
    await app.page.screenshot({ path, ...(box ? { clip: box } : {}) });
    console.log(`  ${relative(path)}`);
  }
}

/* ------------------------------------------------------------------ processes */

async function checkKanchi() {
  try {
    await readFile(join(kanchiDir, "agent", "app.py"));
    await readFile(python);
  } catch {
    throw new Error(
      `KANCHI_DIR=${kanchiDir} must be a Kanchi checkout with agent/.venv (see its AGENTS.md).`,
    );
  }
}

function startProcess(name, command, commandArgs, options) {
  const log = openSync(
    join(workDir, "logs", `${name.replace(/\s+/g, "-")}.log`),
    "a",
  );
  // Its own process group, so stopping it stops the processes it started (a worker's pool).
  const child = spawn(command, commandArgs, {
    ...options,
    detached: true,
    stdio: ["ignore", log, log],
  });
  const entry = { kind: "process", name, pid: child.pid };
  started.push(entry);
  child.on("exit", () => {
    entry.exited = true;
  });
  void record();
  return entry;
}

function startWorker([name, queues, pool, concurrency], brokerUrl) {
  return startProcess(
    `worker ${name}`,
    python,
    [
      "-m",
      "celery",
      "-A",
      "demo_celery",
      "worker",
      "-n",
      `${name}@pod`,
      "-Q",
      queues,
      "-E",
      "--pool",
      pool,
      "-c",
      String(concurrency),
      "--without-mingle",
      "--without-gossip",
      "-l",
      "WARNING",
    ],
    { cwd: demoDir, env: { ...process.env, CELERY_BROKER_URL: brokerUrl } },
  );
}

async function startRedis() {
  const { stdout } = await run("docker", [
    "run",
    "--detach",
    "--rm",
    "--publish",
    "127.0.0.1::6379",
    "redis:7-alpine",
    "redis-server",
    "--save",
    "",
    "--appendonly",
    "no",
  ]);
  const entry = { kind: "container", name: "redis", id: stdout.trim() };
  started.push(entry);
  await record();
  const { stdout: port } = await run("docker", ["port", entry.id, "6379/tcp"]);
  await waitFor(
    "Redis",
    async () =>
      (
        await run("docker", ["exec", entry.id, "redis-cli", "ping"])
      ).stdout.includes("PONG"),
    30,
  );
  const value = Number(port.trim().split("\n")[0].split(":").pop());
  if (RESERVED_PORTS.has(value))
    throw new Error(`Docker gave Redis a reserved port: ${value}`);
  return value;
}

/** A stand-in for Slack's incoming webhooks: answers "ok" and counts what it was sent. */
async function startSlack() {
  let received = 0;
  const server = createServer((request, response) => {
    request.resume();
    request.on("end", () => {
      received += 1;
      response.writeHead(200, { "Content-Type": "text/plain" });
      response.end("ok");
    });
  });
  const port = await freePort();
  await new Promise((done) => server.listen(port, "127.0.0.1", done));
  started.push({ kind: "server", name: "slack", port, server });
  await record();
  return { url: `http://127.0.0.1:${port}/hooks`, received: () => received };
}

async function freePort() {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const port = await new Promise((done, fail) => {
      const probe = createNetServer();
      probe.once("error", fail);
      probe.listen(0, "127.0.0.1", () => {
        const { port: p } = probe.address();
        probe.close(() => done(p));
      });
    });
    if (!RESERVED_PORTS.has(port)) return port;
  }
  throw new Error("No free port");
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function killGroup(entry, signal) {
  try {
    process.kill(-entry.pid, signal);
  } catch {
    // Gone already.
  }
}

async function record() {
  const rows = started.map(({ kind, name, pid, id, port }) => ({
    kind,
    name,
    pid,
    id,
    port,
  }));
  await writeFile(
    join(workDir, "started.json"),
    `${JSON.stringify(rows, null, 2)}\n`,
  ).catch(() => {});
}

/** Stops what this run started, newest first: processes by recorded pid, Redis by its id. */
async function stopAll() {
  if (stopping) return stopping;
  stopping = (async () => {
    for (const entry of [...started].reverse()) {
      if (entry.kind === "process") {
        if (alive(entry.pid)) killGroup(entry, "SIGTERM");
      } else if (entry.kind === "server") {
        entry.server.closeAllConnections?.();
        await new Promise((done) => entry.server.close(() => done()));
        entry.stopped = true;
      }
    }
    const processes = started.filter((e) => e.kind === "process");
    const deadline = Date.now() + 10_000;
    while (processes.some((e) => alive(e.pid)) && Date.now() < deadline)
      await sleep(250);
    for (const entry of processes) {
      // The group too: a worker's pool processes outlive a parent killed at once.
      killGroup(entry, "SIGKILL");
    }
    for (const entry of started.filter((e) => e.kind === "container")) {
      await run("docker", ["rm", "--force", entry.id]).catch((error) =>
        console.error(
          `Could not remove container ${entry.id}: ${error.message}`,
        ),
      );
    }
    const left = processes.filter((e) => alive(e.pid));
    if (left.length)
      console.error(
        `Still running: ${left.map((e) => `${e.name} (${e.pid})`)}`,
      );
    else if (started.length)
      console.log(
        `Stopped everything the capture started (${started.length}).`,
      );
  })();
  return stopping;
}

/* ------------------------------------------------------------------ helpers */

async function seed(stepArgs) {
  const { stdout } = await run(python, [seedScript, ...stepArgs], {
    cwd: scriptDir,
    maxBuffer: 64 << 20,
  });
  const line = stdout.trim().split("\n").at(-1);
  return JSON.parse(line);
}

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}

async function latest(api, taskId) {
  const events = await getJson(`${api}/api/events/${taskId}`).catch(() => []);
  return events.at(-1) ?? null;
}

async function workflowRuns(api) {
  const list = await getJson(`${api}/api/workflows`);
  return Object.fromEntries(
    list.map((w) => [w.name, (w.recent_runs ?? []).length]),
  );
}

async function waitForWorkers(api, names) {
  await waitFor(
    `${names.join(", ")} online`,
    async () => {
      const workers = await getJson(`${api}/api/workers`);
      const online = new Set(
        workers
          .filter((w) => w.status === "online")
          .map((w) => w.hostname.split("@")[0]),
      );
      return names.every((name) => online.has(name));
    },
    60,
  );
}

async function waitFor(what, test, seconds) {
  const until = Date.now() + seconds * 1000;
  let last = null;
  while (Date.now() < until) {
    try {
      if (await test()) return;
    } catch (error) {
      last = error;
    }
    await sleep(500);
  }
  throw new Error(
    `Timed out waiting for ${what}${last ? `: ${last.message}` : ""}`,
  );
}

function step(text) {
  console.log(`• ${text}`);
}

function relative(path) {
  return path.replace(`${repoRoot}/`, "");
}

function sleep(ms) {
  return new Promise((done) => setTimeout(done, ms));
}

function parseArgs(argv) {
  const parsed = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;
    const [key, inline] = token.slice(2).split("=");
    if (inline !== undefined) parsed[key] = inline;
    else if (argv[i + 1] && !argv[i + 1].startsWith("--"))
      parsed[key] = argv[++i];
    else parsed[key] = true;
  }
  return parsed;
}

try {
  await main();
} catch (error) {
  console.error(`capture-kanchi-screenshots: ${error.stack ?? error.message}`);
  process.exitCode = 1;
} finally {
  if (args["keep-open"]) {
    console.log(
      "Kept running for a look (--keep-open); Ctrl-C stops everything it started.",
    );
    await new Promise(() => {});
  }
  await stopAll();
}
