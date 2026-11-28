---
title: Upgrade
description: "Upgrade Kanchi to 3.0: what to do before, during and after, for SQLite, PostgreSQL and MySQL, and every change in behaviour that a 2.1 user will notice."
group: Run
order: 11
---

Kanchi 3.0 changes a lot: the UI, the defaults for access, how events are stored, and the database schema. This page tells you what to do before, during and after the upgrade from 2.1, and lists each change that you will notice. Read the list before you upgrade.

## Before you upgrade

1. Read [the changes in behaviour](#changes-in-behaviour) below. Find the ones that apply to you.
2. Make a backup of the database. Kanchi cannot undo the migrations of 3.0. To go back to 2.1, you must restore the backup.
3. Do the steps for your database below.
4. Check these settings, because their defaults changed:
   - `ALLOWED_ORIGINS`: add each origin other than Kanchi's own that calls the API or opens the WebSocket.
   - `ALLOWED_EMAIL_PATTERNS`: with Google or GitHub sign-in, set it, or set `OAUTH_ALLOW_ANY_EMAIL=true`.
   - Slack webhooks: each URL must start with `https://hooks.slack.com/`.
5. Change each monitor that reads the body of `/api/health`. See the list below.
6. For an install from the source code, use Python 3.11 or newer.

### SQLite

- The migrations drop indexes that duplicate other indexes. This is fast.
- Kanchi then puts the database in WAL mode. The files `kanchi.db-wal` and `kanchi.db-shm` appear next to the database. Kanchi also makes `kanchi.db.migration-lock`.
- WAL mode does not work on a network file system. If the database is on NFS or SMB, move it to a local disk or a block volume first.
- Make sure that the folder of the database is writable, not only the file.

### PostgreSQL

The migration `2f2c708b40e6` gives five columns a time zone: `task_events.timestamp`, `task_events.orphaned_at`, `worker_events.timestamp`, `retry_relationships.created_at` and `retry_relationships.updated_at`.

1. Find the default time zone of the database:

   ```
   SELECT reset_val FROM pg_settings WHERE name = 'TimeZone';
   ```

2. If it is `UTC` or `Etc/UTC`, do nothing. PostgreSQL 12 and later change the type without a rewrite of the table, and only build the indexes on these columns again. On a laptop, this took 1.4 seconds for 300,000 events.
3. If it is another zone, decide:
   - Do nothing. The migration reads each stored value in that zone. Times that 2.1 showed shifted by the zone's offset now show correctly. PostgreSQL rewrites each row of the tables, which takes longer.
   - Or keep the times as 2.1 showed them. Before the upgrade, set the zone of the database to UTC: `ALTER DATABASE kanchi SET timezone TO 'UTC';`

During the change, PostgreSQL locks each table for reads and writes. Rows from versions older than 2.0, and times in the hour that daylight saving time repeats, can move by the offset or by one hour.

From 3.0, Kanchi sets the time zone of each of its sessions to UTC. The zone of the server no longer changes what Kanchi stores.

### MySQL

1. Make sure that the server is MySQL 8.0.17 or later. The migration uses the collation `utf8mb4_0900_bin`, which MySQL added in 8.0.17. Kanchi was not tested on MariaDB.
2. Make sure that the disk has free space of about the size of the largest table and its indexes, usually `task_events`.
3. Plan the time. The migration `dfbf8a47aa12` copies each table once. On a laptop SSD, this took about 16 seconds for one million events.

The migration does these things:

- Timestamps become `DATETIME(6)`. MySQL kept only whole seconds before, so events in one second had no order. Values already stored keep their rounded seconds.
- Run times become `DOUBLE`. Values already stored keep their single precision.
- Long text becomes `MEDIUMTEXT` (16 MB). A traceback over 64 KB no longer makes an event fail to save.
- Identifier columns get a binary collation: task IDs and names, host names, queues, states and keys. They then compare with upper and lower case, as on SQLite and PostgreSQL.

While MySQL copies a table, it blocks writes to that table, not reads. Kanchi runs the migrations before it reads events, so only an old Kanchi process that still runs would wait.

Rows that the old collation merged stay as they are. For example, the events of `SendEmail` and `sendemail` keep their own names and now count apart.

From 3.0, Kanchi sets the time zone of each of its sessions to UTC.

## Upgrade with Docker Compose

1. Stop Kanchi.

   ```
   docker compose stop kanchi
   ```

2. Copy the SQLite file. With PostgreSQL or MySQL, use the backup tools of the database.

   ```
   docker compose run --rm kanchi cp /data/kanchi.db /data/kanchi-backup.db
   ```

3. Change the image tag in `compose.yaml` to `getkanchi/kanchi:3.0.0`.
4. Start Kanchi.

   ```
   docker compose up -d
   ```

5. Look for these lines in the log:

   ```
   docker compose logs kanchi
   ```

   ```
   Running upgrade c8a4e7d9b123 -> 7e3b9c1d4f20, Drop indexes that duplicate another index or are a left prefix of one.
   Running upgrade 7e3b9c1d4f20 -> dfbf8a47aa12, MySQL: keep what SQLite and PostgreSQL keep, and compare identifiers exactly.
   Running upgrade dfbf8a47aa12 -> 2f2c708b40e6, Give the five PostgreSQL timestamp columns without a time zone one (timestamptz).
   Running upgrade 2f2c708b40e6 -> 5b1d0c9e7f42, Add issues: failures grouped by cause.
   Database migrations completed
   ```

The images are on Docker Hub as `getkanchi/kanchi` and on GitHub as `ghcr.io/getkanchi/kanchi`. Each release has the tags `3.0.0`, `3.0`, `3` and `latest`. The images are for `linux/amd64` and `linux/arm64`.

Each migration runs on each database. A migration that does not apply to the database, for example the MySQL migration on PostgreSQL, changes nothing.

Migrations now run under a lock. A second process that starts at the same time waits. Still stop the old version first: an old process that runs next to the new one can wait on the MySQL table copy, and stores events twice on SQLite.

## After the upgrade

1. Open `/ui/`. The first page is now **Issues**.
2. Watch the log for the grouping of old failures into issues. It runs in the background:

   ```
   Issue backfill finished: 326 chunks in 18s
   ```

   On one million events, this took about 18 seconds. Ingest and the API work during this time. [Issues](/docs/issues/) tells you more.
3. Check `/api/health`. `status` must be `healthy`.
4. Open each workflow and click **Save**. Kanchi then checks its trigger, conditions and actions. A workflow that cannot work gets an error that tells you why.
5. Check the workflows that use **Worker Heartbeat Missed**. See the list below.
6. Set `METRICS_AUTH_TOKEN` if `/metrics` can be reached from outside.
7. Turn on [retention](/docs/retention/) if it is off.

If something fails, stop Kanchi, restore the backup, and start the 2.1 image. Kanchi 2.1 cannot start on a database that 3.0 has migrated.

## Changes in behaviour

The changes are in order of how likely they are to affect you.

### The UI

- **The first page is Issues.** It groups failures by cause. The live task table is now **Executions** at `/ui/executions`. Links to the old dashboard with a search, filters or a page open **Executions** with the same view.
- **The dashboard cards are gone.** **Failed tasks** is now **Issues**. **Orphaned tasks** are issues with the kind **Orphaned**. The workers section is now the **Workers** page. The setting for the window of the **Failed tasks** card has no effect.
- **The navigation is a sidebar** with **Issues**, **Executions**, **Stuck tasks**, **Workers**, **Queues**, **Task types**, **Workflows** and **Settings**. **Settings** replaces **Workspace settings** in the user menu, which still works.
- **The environment belongs to the browser tab.** It is in the address of each page. The server no longer keeps it for your session. A default environment now applies when a link names none.
- **The task page is new.** It starts with the failure, folds the traceback, and has one **History** for events, retries and reruns. It has **Copy for AI**.

### Access and security

- **An empty `ALLOWED_ORIGINS` means same origin only.** In 2.1, it allowed each origin, with credentials. A UI or a client on another origin stops working until you list its origin.
- **The WebSocket checks the `Origin` of browsers.** It accepts the same host, or an origin in `ALLOWED_ORIGINS`. A proxy that does not pass the `Host` header makes Kanchi refuse the WebSocket. [Behind a proxy](/docs/behind-a-proxy/) tells you more.
- **Google and GitHub sign-in refuse everyone without `ALLOWED_EMAIL_PATTERNS`.** In 2.1, an empty list allowed each account. Set patterns, or set `OAUTH_ALLOW_ANY_EMAIL=true`.
- **OAuth needs a verified e-mail address.** A GitHub account without a verified primary address cannot sign in.
- **Sessions end 7 days after sign-in**, also for active users. Set `SESSION_MAX_LIFETIME_HOURS` to change this.
- **`/docs`, `/redoc` and `/openapi.json` need a sign-in** when authentication is on.
- **Failed password sign-ins are limited**: 5 for one user name and 20 for one address in 5 minutes. Then Kanchi answers HTTP 429.
- **Kanchi sends `X-Frame-Options: DENY` and a content security policy.** You cannot show Kanchi in a frame on another page, for example in a dashboard tool.
- **Kanchi writes a warning at start** when authentication is off and it listens on an address that is not a loopback address. The Docker image always does. Kanchi still starts.
- **The repository's compose file publishes on `127.0.0.1` only.** To reach Kanchi from other computers, set `KANCHI_BIND_ADDRESS=0.0.0.0`, and turn on authentication.
- **`/metrics` can need a token.** Set `METRICS_AUTH_TOKEN`. It is still public by default.

### Health and monitoring

- **`/api/health` can say `degraded`.** In 2.1, it always said `healthy`. Now it says `degraded` while Kanchi does not read events from the broker, on a standby process, and when ingest falls behind. The HTTP status stays 200. [Ingest and health](/docs/ingest/) tells you more.
- **`/api/health` has fewer fields.** `broker_url`, `python_version`, `system`, `platform`, `development_mode` and `log_level` moved to `/api/health/details`, which needs a sign-in when authentication is on. It has new fields: `broker_connected`, `last_event_at` and `workers_online`.
- **`kanchi_task_execution_duration_seconds` has no `worker` label.** Queries and dashboards that use it by worker stop working.
- **`kanchi_worker_status` is 0 for a worker lost by its heartbeat**, and the series of a worker go away one hour after it went offline. **`kanchi_worker_prefetch_count`** now counts correctly.
- **Many new metrics.** [Metrics](/docs/metrics/) lists them.

### Times and order

- **Event times come from the worker's clock.** In 2.1, Kanchi used the time when it received an event. After a backlog, the history of a task now shows when each event happened, and lists sorted by time can differ from 2.1. A clock more than 5 minutes ahead or one day behind gets Kanchi's time.
- **The state of a task follows Celery's order of states.** A late `task-started` does not make a finished task RUNNING again.

### Reruns and retries

- **A rerun no longer goes to a queue named `default`.** When Kanchi does not know the queue, it now sends the rerun without a queue, and Celery's routing decides, usually the queue `celery`. Kanchi also finds the queue from earlier reruns and from the worker. The review tells you where each rerun goes.
- **`datetime`, `date`, `time`, `UUID`, `Decimal` and `bytes` arguments come back exactly.** In 2.1, such a value made all arguments show as empty. Values that Kanchi cannot read now ask for input instead of showing as empty.
- **A rerun keeps the `root_id` and `parent_id` of the original task**, and adds the headers `kanchi_rerun_of`, `kanchi_rerun_kind` and `kanchi_action_id`.
- **`POST /api/tasks/<task ID>/retry` is deprecated.** It still works.

### Workflows

- **Worker Heartbeat Missed runs when a heartbeat is missed.** In 2.1, it ran on each heartbeat, every 2 seconds. A workflow on this trigger now runs only when Kanchi hears nothing from a worker for 30 seconds.
- **Worker Offline also runs for a worker lost by its heartbeat**, not only for a worker that sends `worker-offline`.
- **Conditions do what their labels say.** **is one of** compares with each item of the list, not as a part of the text. **equals** compares numbers as numbers. Conditions on **State** and **Worker Name**, which never matched in 2.1, now match. Text comparisons use upper and lower case.
- **Kanchi checks a workflow when you save it.** It refuses fields that the trigger does not give, operators that do not fit the field, and regular expressions that can take a very long time. Workflows saved in 2.1 run as before until you edit them.
- **The cooldown works on SQLite.** In 2.1, a workflow with a cooldown on SQLite ran only once.
- **Skips do not count toward limits.** The hourly limit and the circuit breaker count only runs that started.
- **Slack URLs must start with `https://hooks.slack.com/`.** Slack actions with other URLs, for example Mattermost or Discord, now fail. Use the **Webhook** action for them. The API no longer shows the full URL.
- **New triggers and a new action.** **Task Stuck**, **Queue Backlog**, **Queue Backlog Cleared**, **New Issue**, **Issue Came Back**, and the **Webhook** action.
- **Retry Task has a setting for the most retries per task chain.** The default is still 10.
- **Workflows run on one background thread**, after the events are written. When 1,000 events wait for workflows, Kanchi drops more and writes a warning.

### Environments

- **Patterns compare with upper and lower case** everywhere. In 2.1, the live updates ignored case, and so did the lists on MySQL.
- **Queue and worker patterns combine with AND.** In 2.1, a task with both kinds of patterns showed when it matched one kind.
- **Workers are filtered by worker patterns only.** An environment with only queue patterns now shows all workers.
- **`_` and `%` in a pattern are ordinary characters.**

### Ingest and the broker

- **Kanchi writes events in batches.** It falls behind in a controlled way: it waits, then drops and counts events. [Ingest and health](/docs/ingest/) tells you more.
- **On RabbitMQ, Kanchi's event queue is durable and has a fixed name**, for example `celeryev.kanchi-1f3a...`. It stays for one hour after Kanchi disconnects and keeps events for 5 minutes. Your broker operators will see this new queue. Set `KANCHI_EVENT_QUEUE_EXPIRES_SECONDS=0` for the behaviour of 2.1. This was not tested against a real RabbitMQ.
- **On PostgreSQL and MySQL, only one process reads events.** In 2.1, two processes stored each event twice. Now the second process is a standby.
- **Kanchi stops cleanly.** On SIGTERM, it writes the events that it holds before it stops.

### Data

- **Orphaned tasks keep their state.** The filter `state:orphaned` finds them.
- **Workers are not marked offline, and tasks not orphaned, while Kanchi itself does not read events.**
- **A task that raises `Ignore`** is no longer orphaned when a later heartbeat shows that it ended. It still shows as RUNNING.
- **Retention deletes in steps of 5,000 rows** and also deletes issues without stored failures.
- **On MySQL, identifier filters compare exactly.** `task:is:SendEmail` no longer finds `sendemail`. `contains` and `starts` still ignore case.
- **A database password with `%` works.** In 2.1, Kanchi did not start with a percent-encoded password.

### Settings

- **New settings** for ingest, queues, stuck tasks, webhooks, the WebSocket, sessions, metrics and links. [Configuration](/docs/configuration/) lists them.
- **`MAX_WS_CLIENTS` now works.** Kanchi closes connections beyond 100 with code 1013.
- **`ENABLE_PICKLE_SERIALIZATION` is removed.** It never had an effect. Kanchi writes a warning when it is set.

### Source installs

- **Python 3.11 or newer is required.** 2.1 needed 3.10.

## Older upgrades

### From 2.0 to 2.1

No change is necessary. 2.1 has no new migrations and no new settings.

### From 1.x to 2.0

2.0 serves the UI from the backend. The backend, the API, the WebSocket and the UI use one port.

| Before 2.0 | From 2.0 |
| --- | --- |
| A separate UI port, often 3000 | The UI is at `/ui` on port 8765, for example `http://localhost:8765/ui` |
| A Node server in the container | No Node server. The backend serves built files. |
| `NUXT_PUBLIC_API_URL` and `NUXT_PUBLIC_WS_URL` point to the backend port | Leave them empty and `/ws`. The UI then uses its own address. |
| `NUXT_PUBLIC_URL_PREFIX` for a path prefix | `KANCHI_ROOT_PATH`. The old name still works. |

Change the port mappings, the proxy rules and the Ingress to port 8765. Change bookmarks to `/ui`. Use `/api/health` on port 8765 for health checks.

### Older 1.x versions

| Version | Change |
| --- | --- |
| 1.2.0 | `RABBITMQ_URL` became `CELERY_BROKER_URL`. Rename the variable. |
| 1.3.0 | Authentication arrived. It is off by default. |
| 1.3.2 | The health check moved from `/health` to `/api/health`. Change your probes. |
| 1.4.0 | Retention arrived. Automatic cleanup is off until you turn it on. |
| 1.5.0 | Reruns go through a review before Kanchi sends them. |
