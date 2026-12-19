---
title: Upgrade
description: "Upgrade Kanchi from 2.1 to 3.0: what to do before and after, for each database, and what changed that can break a setup."
group: Run
order: 11
---

Kanchi 3.0 changes the database schema, the health endpoint, a metric label and some sign-in rules. To go back to 2.1, you must restore a backup.

## Before you upgrade

1. Back up the database.
2. With Google or GitHub sign-in, set `ALLOWED_EMAIL_PATTERNS`. While it is empty, every account with a verified e-mail address can sign in.
3. Behind a proxy on another host, set `FORWARDED_ALLOW_IPS` to the address of the proxy, so that sign-in limits count for each client.
4. Change monitors that read the body of `/api/health`, and dashboards that use `kanchi_task_execution_duration_seconds` by worker. See [What breaks](#what-breaks).
5. Do the step for your database:
   - **SQLite:** Kanchi puts the database in WAL mode, which does not work on NFS or SMB. Keep the file on a local disk, in a writable folder.
   - **PostgreSQL:** five timestamp columns get a time zone. Run `SELECT reset_val FROM pg_settings WHERE name = 'TimeZone';`. If it says `UTC` or `Etc/UTC`, there is nothing to do. With another zone, the migration reads the stored times in that zone and rewrites the tables. To keep the times that 2.1 showed, run `ALTER DATABASE kanchi SET timezone TO 'UTC';` first.
   - **MySQL:** use 8.0.17 or later, with free disk space of about the size of the largest table. The migration copies each table once, about 16 seconds for one million events, and blocks writes to that table meanwhile.

## Upgrade

With Docker Compose:

1. Stop Kanchi: `docker compose stop kanchi`
2. Back up SQLite with `docker compose run --rm kanchi cp /data/kanchi.db /data/kanchi-backup.db`, or PostgreSQL and MySQL with their own tools.
3. Change the image to `getkanchi/kanchi:3.0.0`, and start Kanchi: `docker compose up -d`
4. The log shows three migrations, then `Database migrations completed`.

From the source code: use Python 3.11 or newer, reinstall the dependencies, rebuild the UI and start Kanchi with `python app.py`.

## After the upgrade

1. Check that `/api/health` says `"status": "healthy"`.
2. Open each workflow and click **Save**. Kanchi checks it and tells you what cannot work.
3. If `/metrics` can be reached from outside, set `METRICS_AUTH_TOKEN`.

If something fails, stop Kanchi, restore the backup and start the 2.1 image.

## What breaks

- **`/api/health`** says `degraded` when Kanchi does not read events, on a standby process, and when ingest falls behind. The HTTP status stays 200. `broker_url`, `python_version`, `system`, `platform`, `development_mode` and `log_level` are only on `/api/health/details`, which needs a sign-in when authentication is on.
- **`kanchi_task_execution_duration_seconds`** has no `worker` label.
- **Sign-in:** OAuth needs a verified e-mail address. Sessions end 7 days after sign-in (`SESSION_MAX_LIFETIME_HOURS`). Failed password sign-ins are limited and get HTTP 429. `/docs`, `/redoc` and `/openapi.json` need a sign-in when authentication is on.
- **Frames:** Kanchi sends `X-Frame-Options: DENY`, so another page cannot show it in a frame.
- **Addresses:** the task list is at `/ui/runs`, and old links forward there. Task types are at `/ui/tasks`, settings at `/ui/settings/workspace`.
- **Event times** come from the worker's clock, not from the time Kanchi received the event.
- **Reruns** whose queue Kanchi does not know follow Celery's routing. They no longer go to a queue named `default`.
- **Workflows:** **Worker Heartbeat Missed** runs after 30 seconds without a heartbeat, not on every heartbeat. **Worker Offline** also runs for a worker lost by its heartbeat. **is one of** compares whole items, **equals** compares numbers as numbers, and text comparisons use upper and lower case.
- **RabbitMQ:** Kanchi's event queue is durable and has a fixed name, `celeryev.kanchi-…`. It stays for an hour after Kanchi disconnects. `KANCHI_EVENT_QUEUE_EXPIRES_SECONDS=0` brings back the behaviour of 2.1.
- **PostgreSQL and MySQL:** one process reads events. The others stand by.
- **MySQL:** task names, hosts and queues compare with upper and lower case. `task:is:SendEmail` no longer finds `sendemail`.
- **Settings:** `ENABLE_PICKLE_SERIALIZATION` is removed. It never had an effect. A new browser session starts in the default environment.
- **Source installs** need Python 3.11 or newer, and start with `python app.py`.

## Older versions

- **2.0 to 2.1:** nothing to do.
- **1.x to 2.0:** the backend serves the UI at `/ui` on port 8765. There is no separate UI port and no Node server. Leave `NUXT_PUBLIC_API_URL` empty and `NUXT_PUBLIC_WS_URL` at `/ws`. `NUXT_PUBLIC_URL_PREFIX` is now `KANCHI_ROOT_PATH`.
- **Within 1.x:** 1.2.0 renamed `RABBITMQ_URL` to `CELERY_BROKER_URL`. 1.3.2 moved the health check from `/health` to `/api/health`.
