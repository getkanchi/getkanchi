---
title: Upgrade
description: "Upgrade Kanchi from 2.1 to 3.0: what to do before, during and after, for SQLite, PostgreSQL and MySQL, and each change that a 2.1 user will notice."
group: Run
order: 11
---

Kanchi 3.0 has a new look: each screen is drawn again, and the navigation is a sidebar. It also changes how events are stored, what the health endpoint reports, some rules for sign-in, and the database schema. This page tells you what to do before, during and after the upgrade from 2.1, and lists each change that you will notice. Read the list before you upgrade.

## Before you upgrade

1. Read [the changes in behaviour](#changes-in-behaviour) below. Find the ones that apply to you.
2. Make a backup of the database. Kanchi 2.1 does not know the migrations of 3.0. To go back to 2.1, you must restore the backup.
3. Do the steps for your database below.
4. Check these settings:
   - `ALLOWED_EMAIL_PATTERNS`: with Google or GitHub sign-in, set it. An empty list still lets every Google or GitHub account with a verified e-mail address sign in. Kanchi now writes a warning at start while it is empty.
   - `FORWARDED_ALLOW_IPS`: behind a proxy on another host or in another container, set it to the address or network of the proxy, so that sign-in limits count for each client.
   - `ALLOWED_HOSTS` and `ALLOWED_ORIGINS` did not change. Without them, Kanchi still answers every host name and allows every origin. [Access](/docs/access/) tells you what to set.
5. Change each monitor that reads the body of `/api/health`, and each dashboard that uses `kanchi_task_execution_duration_seconds` by worker. See the list below.
6. For an install from the source code, use Python 3.11 or newer, and start Kanchi with `python app.py`.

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
   Database migrations completed
   ```

The images are on Docker Hub as `getkanchi/kanchi` and on GitHub as `ghcr.io/getkanchi/kanchi`. Each release has the tags `3.0.0`, `3.0`, `3` and `latest`. The images are for `linux/amd64` and `linux/arm64`.

Each migration runs on each database. A migration that does not apply to the database, for example the MySQL migration on PostgreSQL, changes nothing.

Migrations now run under a lock. A second process that starts at the same time waits. Still stop the old version first: an old process that runs next to the new one can wait on the MySQL table copy, and stores events twice on SQLite.

## After the upgrade

1. Open `/ui/`. The first page is the **Dashboard**. The task list is under **Tasks** in the sidebar.
2. Check `/api/health`. `status` must be `healthy`.
3. Open each workflow and click **Save**. Kanchi then checks its trigger, conditions and actions. A workflow that cannot work gets an error that tells you why.
4. Check the workflows that use **Worker Heartbeat Missed**. See the list below.
5. Set `METRICS_AUTH_TOKEN` if `/metrics` can be reached from outside.
6. Turn on [retention](/docs/retention/) if it is off.

If something fails, stop Kanchi, restore the backup, and start the 2.1 image.

## Changes in behaviour

The changes are in order of how likely they are to affect you.

### The UI

- **A new look.** Each screen is drawn again, in a dark and a light theme. Long task names, queues and host names no longer get cut off or push pages sideways.
- **The navigation is a sidebar**, not tabs at the top. It has **Search**, **Dashboard**, **Tasks**, **Queues**, **Workflows**, **Workers** and **Settings**. At the top, you select the environment.
- **The first page is the Dashboard.** It shows failures, the runtime p95 and the processed tasks for a time range that you select, the tasks that fail most, and the recent tasks. Before the first task arrives, it shows what Kanchi still waits for. The cards **Failed tasks** and **Orphaned tasks** are gone. The workers section is now the **Workers** page.
- **The live task list moved to Tasks**, at `/ui/runs`. Old links to `/ui/` with a search, filters, a sort, a page or a time range open the task list with the same view.
- **Task Registry is now Task types**, under **Tasks**, at `/ui/tasks`. Switch between **Runs** and **Task types** at the top.
- **Queues and Workers are new pages.** **Queues** shows what waits on the broker. The sidebar counts the queues that have messages and no consumer. [Queues](/docs/queues/) and [Workers and orphans](/docs/workers-and-orphans/) tell you more.
- **A run opens beside the list.** Click a row to see the run next to the task list. On a narrow screen, it opens over the list. To open the task page, click the task's name, or go to `/ui/tasks/<task ID>`.
- **Reruns have no review screen.** **Rerun** reruns a task with its arguments at once. **Edit and rerun** changes the arguments on the run. A selection of many tasks offers **Resolve N** and **Rerun N**. Tasks with cut-off arguments are left out of a bulk rerun. [Fix a failed task](/docs/fix-a-failed-task/) tells you more.
- **No activity screen.** The run shows its own history: "Rerun at … Changes · Open", and "Resolved by … at …" with **Undo**. There is no bulk **Unresolve**.
- **Workspace settings is now Settings** in the sidebar, at `/ui/settings/workspace`. It has the sections **Environments**, **History** (the old **Data retention**), **Slack**, **Connection** and **Appearance**.
- **Environments are made in Settings.** **Manage environments** in the environment menu opens that section.
- **A new browser session starts in the default environment.** In 2.1, it started with all environments.
- **The connection line shows only when something is wrong**, for example **Broker unreachable** or **Live updates down**. While Kanchi is live, the sidebar shows nothing.

### Access and security

- **OAuth needs a verified e-mail address.** A GitHub account without a verified primary address cannot sign in.
- **Kanchi warns when OAuth admits everyone.** While Google or GitHub sign-in is on and `ALLOWED_EMAIL_PATTERNS` is empty, every account with a verified e-mail address can sign in, as in 2.1. Kanchi now writes a warning at each start.
- **`ALLOWED_EMAIL_PATTERNS` applies to Google and GitHub accounts only**, not to the basic sign-in user.
- **Sessions end 7 days after sign-in**, also for active users. Set `SESSION_MAX_LIFETIME_HOURS` to change this.
- **`/docs`, `/redoc` and `/openapi.json` need a sign-in** when authentication is on.
- **Failed password sign-ins are limited**: in 5 minutes, 5 for one user name from one address, 50 for one user name from any address, and 20 for one address. Then Kanchi answers HTTP 429. Behind a proxy, set `FORWARDED_ALLOW_IPS`. [Access](/docs/access/) tells you more.
- **The UI sends the WebSocket token as its first message**, not as `?token=` in the address. Kanchi still accepts `?token=` from older clients. Kanchi closes the live connections of a session with code 4401 when the user signs out or the session ends.
- **Kanchi sends `X-Frame-Options: DENY` and a content security policy.** You cannot show Kanchi in a frame on another page, for example in a dashboard tool.
- **Kanchi writes a warning at start** when authentication is off and it listens on an address that is not a loopback address. The Docker image always does. Kanchi still starts.
- **`/metrics` can need a token.** Set `METRICS_AUTH_TOKEN`. It is still public by default.
- **The API never returns a stored Slack webhook URL.** It says only whether one is stored.

### Health and monitoring

- **`/api/health` can say `degraded`.** In 2.1, it always said `healthy`. Now it says `degraded` while Kanchi does not read events from the broker, on a standby process, and when ingest falls behind. The HTTP status stays 200. [Ingest and health](/docs/ingest/) tells you more.
- **`/api/health` has fewer fields.** `broker_url`, `python_version`, `system`, `platform`, `development_mode` and `log_level` moved to `/api/health/details`, which needs a sign-in when authentication is on. It has new fields: `broker_connected`, `last_event_at` and `workers_online`.
- **No readiness endpoint fails when Kanchi is degraded.** It would take the UI away when you need it. Alert on `kanchi_broker_connected`, `kanchi_ingest_oldest_wait_seconds` and `kanchi_ingest_leader`. [Ingest and health](/docs/ingest/) lists the alerts.
- **`kanchi_task_execution_duration_seconds` has no `worker` label.** Queries and dashboards that use it by worker stop working.
- **`kanchi_worker_status` is 0 for a worker lost by its heartbeat**, and the series of a worker go away one hour after it went offline. **`kanchi_worker_prefetch_count`** now counts correctly.
- **Many new metrics**, for ingest, queues and the WebSocket. [Metrics](/docs/metrics/) lists them.

### Times and order

- **Event times come from the worker's clock.** In 2.1, Kanchi used the time when it received an event. After a backlog, the history of a task now shows when each event happened, and lists sorted by time can differ from 2.1. A clock more than 5 minutes ahead or one day behind gets Kanchi's time.
- **The state of a task follows Celery's order of states.** A late `task-started` does not make a finished task RUNNING again.

### Reruns and retries

- **A rerun no longer goes to a queue named `default`.** When Kanchi does not know the queue, it now sends the rerun without a queue, and Celery's routing decides, usually the queue `celery`. [Fix a failed task](/docs/fix-a-failed-task/#where-a-rerun-goes) tells you how Kanchi finds the queue.
- **`datetime`, `date`, `time`, `UUID`, `Decimal` and `bytes` arguments come back exactly.** In 2.1, such a value made all arguments show as empty. Values that Kanchi cannot read now ask for input instead of showing as empty.
- **A rerun keeps the `root_id` and `parent_id` of the original task**, and adds the headers `kanchi_rerun_of`, `kanchi_rerun_kind` and `kanchi_action_id`.
- **`POST /api/tasks/<task ID>/retry` is deprecated.** It still works.

### Workflows

- **Worker Heartbeat Missed runs when a heartbeat is missed.** In 2.1, it ran on each heartbeat, every 2 seconds. A workflow on this trigger now runs only when Kanchi hears nothing from a worker for 30 seconds.
- **Worker Offline also runs for a worker lost by its heartbeat**, not only for a worker that sends `worker-offline`.
- **Conditions do what their labels say.** **is one of** compares with each item of the list, not as a part of the text. **equals** compares numbers as numbers. Text comparisons use upper and lower case.
- **Kanchi checks a workflow when you save it.** It refuses fields that the trigger does not give, operators that do not fit the field, and regular expressions that can take a very long time. Workflows saved in 2.1 run as before until you edit them.
- **Skips do not count toward limits.** The hourly limit and the circuit breaker count only runs that ran.
- **Retry Task has a setting for the most retries per task chain.** The default is 10.
- **Workflows run on one background thread**, after the events are written. When 1,000 events wait for workflows, Kanchi drops more and writes a warning.

### Ingest and the broker

- **Kanchi writes events in batches.** It falls behind in a controlled way: it waits, then drops and counts events. [Ingest and health](/docs/ingest/) tells you more.
- **On RabbitMQ, Kanchi's event queue is durable and has a fixed name**, for example `celeryev.kanchi-1f3a...`, made from an installation ID that the first start stores in the database. It stays for one hour after Kanchi disconnects and keeps events for 5 minutes. Your broker operators will see this new queue. Set `KANCHI_EVENT_QUEUE_EXPIRES_SECONDS=0` for the behaviour of 2.1, or `KANCHI_EVENT_QUEUE_NAME` to name it yourself.
- **On PostgreSQL and MySQL, only one process reads events.** In 2.1, two processes stored each event twice. Now the second process is a standby. Scheduled retention cleanups also run only on the process that reads events.
- **Kanchi stops cleanly.** On SIGTERM, it writes the events that it holds before it stops.

### Data

- **Workers are not marked offline, and tasks not orphaned, while Kanchi itself does not read events.**
- **Offline workers say since when.** The API gives `offline_since` and Kanchi's verdict on a late heartbeat.
- **Retention deletes in steps of 5,000 rows**, so ingest continues during a large cleanup.
- **On MySQL, identifier filters compare exactly.** `task:is:SendEmail` no longer finds `sendemail`. `contains` and `starts` still ignore case.
- **A database password with `%` works.** In 2.1, Kanchi did not start with a percent-encoded password.

### Settings

- **New settings** for ingest, the RabbitMQ event queue, queue depth, the WebSocket, sessions and metrics. [Configuration](/docs/configuration/) lists them.
- **`MAX_WS_CLIENTS` now works.** Kanchi closes connections beyond 100 with code 1013.
- **`ENABLE_PICKLE_SERIALIZATION` is removed.** It never had an effect. Kanchi writes a warning when it is set.
- **`LOG_LEVEL` accepts lower case.** In 2.1, `debug` stopped Kanchi at start.
- **A `DATABASE_URL` with a missing or asynchronous driver stops the start with one line** that names the forms to use.
- **The settings API hides Kanchi's own `system.*` keys**, and a name that is taken (a Slack webhook or an environment) gets `409`, not `500`.

### Source installs

- **Python 3.11 or newer is required.** 2.1.0 needed 3.10; 2.1.1 already needs 3.11.
- **Start Kanchi with `python app.py`.**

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
