---
title: Start
description: Run Kanchi with Docker Compose and see your first Celery task on its dashboard.
group: Use
order: 1
---

Kanchi is a dashboard for Celery. It reads the events that your workers send to the broker, keeps them in a database, and shows each task and each worker. This page takes you from nothing to a dashboard that shows your first task.

## What you need

- Docker with the Compose plugin.
- A Celery app that uses RabbitMQ or Redis as its broker.
- The broker URL of that app.

Kanchi connects to the same broker as your workers. It does not need your Celery code or your result backend.

## 1. Turn on Celery events

Celery does not send events by default. Without events, Kanchi shows nothing. This is the step that people miss.

Start each worker with the `-E` option. Replace `proj` with the name of your Celery app.

```
celery -A proj worker -E
```

You can also set this in the Celery configuration of the workers:

```
worker_send_task_events = True
```

Then set this in the Celery configuration of each app that sends tasks:

```
task_send_sent_event = True
```

With this setting, the app sends a `task-sent` event for each task. Kanchi learns the queue of a task only from this event. Without it, no task shows as PENDING, and a rerun goes to a queue named `default`.

To turn on events for workers that run now, use this command. The setting stays until the worker restarts.

```
celery -A proj control enable_events
```

## 2. Write the compose file

1. Make an empty folder.
2. In the folder, make a file named `.env` with the broker URL.

   ```
   CELERY_BROKER_URL=redis://host.docker.internal:6379/0
   ```

   For RabbitMQ, the URL has the form `amqp://user:password@host.docker.internal:5672//`.

3. In the same folder, make a file named `compose.yaml`.

   ```yaml
   services:
     kanchi:
       image: getkanchi/kanchi:2.1.0
       ports:
         - "127.0.0.1:8765:8765"
       environment:
         CELERY_BROKER_URL: ${CELERY_BROKER_URL:?Set CELERY_BROKER_URL in .env}
         DATABASE_URL: sqlite:////data/kanchi.db
         ALLOWED_HOSTS: localhost,127.0.0.1
         ALLOWED_ORIGINS: http://localhost:8765,http://127.0.0.1:8765
       extra_hosts:
         - "host.docker.internal:host-gateway"
       volumes:
         - kanchi-data:/data
       restart: unless-stopped
       healthcheck:
         test:
           [
             "CMD",
             "python",
             "-c",
             "import urllib.request; urllib.request.urlopen('http://localhost:8765/api/health').read()",
           ]
         interval: 30s
         timeout: 10s
         retries: 5

   volumes:
     kanchi-data:
   ```

What the file does:

- Kanchi serves the dashboard, the API and the WebSocket on port 8765. The file publishes this port on `127.0.0.1` only, so other computers cannot connect.
- Kanchi keeps its data in a SQLite file in the volume `kanchi-data`. The data stays when you remove the container.
- `ALLOWED_HOSTS` and `ALLOWED_ORIGINS` stop other web sites from reading Kanchi through your browser. [Access](/docs/access/) tells you more.
- The health check uses Python, because the image has no `curl`.

Inside the container, `localhost` is the container itself. If the broker runs on the same computer as Docker, use the name `host.docker.internal`. The `extra_hosts` line makes this name work on Linux. The broker must accept connections from the Docker network. A Redis server that listens only on `127.0.0.1` does not.

Use the same RabbitMQ virtual host or the same Redis database number as your workers. Kanchi does not see events on a different one.

## 3. Start Kanchi

```
docker compose up -d
docker compose logs -f kanchi
```

Look for these messages in the log:

```
Database migrations completed
Starting Celery event monitor - Broker: redis://host.docker.internal:6379/0
Monitoring Celery events...
```

Press Ctrl+C to stop the log. The container continues to run.

If Kanchi cannot connect to the broker, the log shows `Error in event monitoring, reconnecting in 1s:` and the reason. Kanchi tries again. The wait doubles each time, up to 60 seconds.

After about 30 seconds, `docker compose ps` shows the container as `healthy`.

## 4. Open the dashboard

Open `http://localhost:8765/ui`.

The top bar shows **Connected** when the browser receives live updates from Kanchi. The first section of the dashboard shows your workers. Kanchi knows a worker after its first heartbeat. A Celery worker sends a heartbeat every 2 seconds. If the section is empty, wait a few seconds and reload the page.

If Kanchi runs on a server, connect through SSH. Then open the same address on your computer.

```
ssh -L 8765:localhost:8765 user@your-server
```

## 5. See a task

Send a task from your app. For example:

```
celery -A proj call proj.tasks.add --args='[2, 2]'
```

The task table at the bottom of the dashboard is in live mode. The new task appears at the top. Its state changes from RECEIVED to RUNNING, then to SUCCESS or FAILED. Click the row to see the arguments and the result. Click **Open** to see the task page.

## If you see no tasks

- **No workers on the dashboard.** Kanchi receives no events. Make sure that the workers run with `-E`. Make sure that Kanchi uses the same broker URL, virtual host and database number as the workers.
- **The log shows reconnect errors.** The broker URL is wrong, or the container cannot reach the broker.
- **Older tasks are missing.** Kanchi shows only the events that it receives while it runs. It does not load older tasks. Events that the broker sends while Kanchi is stopped are lost.

## Before you open Kanchi to a network

Authentication is off by default. A person who can reach the port can read every task argument, result and traceback that Kanchi stores. That person can also rerun any task with other arguments, change workflows and delete data.

Kanchi stores task arguments, results and tracebacks as Celery sends them. Kanchi does not hide secrets in them.

Read [Access](/docs/access/) before you publish the port on another address.

## Next

- [Find a task](/docs/find-a-task/) shows the task table, the search and the task page.
- [Fix a failed task](/docs/fix-a-failed-task/) shows how to resolve and rerun failures.
- [Configuration](/docs/configuration/) lists every setting.
