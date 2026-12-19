---
title: Start
description: Run Kanchi with Docker Compose, turn on Celery events, and see your first task.
group: Use
order: 1
---

Kanchi is a monitor for Celery. It reads the events that your workers send to the broker, keeps them in a database, and shows each task, worker and queue. This page takes you from nothing to a running Kanchi that shows your first task.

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

With this setting, the app sends a `task-sent` event for each task. Kanchi learns the queue of a task from this event. Without it, Kanchi shows no task as Pending, cannot find tasks that no worker received, and often cannot tell where a rerun goes.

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
       image: getkanchi/kanchi:2.2.0
       ports:
         - "127.0.0.1:8765:8765"
       environment:
         CELERY_BROKER_URL: ${CELERY_BROKER_URL:?Set CELERY_BROKER_URL in .env}
         DATABASE_URL: sqlite:////data/kanchi.db
         ALLOWED_HOSTS: localhost,127.0.0.1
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

- Kanchi serves the UI, the API and the WebSocket on port 8765. The file publishes this port on `127.0.0.1` only, so other computers cannot connect.
- Kanchi keeps its data in a SQLite file in the volume `kanchi-data`. The data stays when you remove the container.
- `ALLOWED_HOSTS` makes Kanchi answer only requests for these host names. It refuses other names with `400`. Without `ALLOWED_HOSTS`, Kanchi answers every host name. Add the name people use when you put Kanchi behind a proxy.
- The health check uses Python, because the image has no `curl`.

Inside the container, `localhost` is the container itself. If the broker runs on the same computer as Docker, use the name `host.docker.internal`. The `extra_hosts` line makes this name work on Linux. The broker must accept connections from the Docker network. A Redis server that listens only on `127.0.0.1` does not.

Use the same RabbitMQ virtual host or the same Redis database number as your workers. Kanchi does not see events on a different one.

The Kanchi repository also has a `docker-compose.yaml`. It builds the image from the source code and lists every common setting. It publishes the port on every network interface of the computer, so other computers can connect. Turn on sign-in before you use it on a shared network.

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

The log also shows a warning that starts with `Authentication is OFF and Kanchi listens on every network interface (0.0.0.0:8765)`. The image listens on all addresses of the container, and Kanchi cannot see how the port is published, so it always gives this warning when sign-in is off. The compose file above publishes the port on `127.0.0.1` only. [Access](/docs/access/) tells you how to turn on sign-in.

Press Ctrl+C to stop the log. The container continues to run.

If Kanchi cannot connect to the broker, the log shows `Error in event monitoring, reconnecting in 1s:` and the reason. Kanchi tries again. The wait doubles each time, up to 60 seconds.

After about 30 seconds, `docker compose ps` shows the container as `healthy`.

## 4. Open Kanchi

Open `http://localhost:8765/ui`.

The first page is the **Dashboard**. Before Kanchi records a task, the page shows **Waiting for the first Celery task** with three checks:

- **Kanchi reaches the broker**
- **Events are arriving**
- **Workers are seen**

Kanchi knows a worker after its first heartbeat. A Celery worker sends a heartbeat every 2 seconds. When a check stays open, the page tells you what to do.

The bottom of the sidebar shows a connection line only when something needs a look. **No events yet** means that everything is connected but no event has arrived since Kanchi started. **Broker unreachable**, **Not consuming events** and **Live updates down** mean that new events do not reach the page. Click the line to see the details. **Settings** shows the same details under **Connection** at any time.

If Kanchi runs on a server, connect through SSH. Then open the same address on your computer.

```
ssh -L 8765:localhost:8765 user@your-server
```

## 5. See a task

Send a task from your app. For example:

```
celery -A proj call proj.tasks.add --args='[2, 2]'
```

Click **Tasks** in the sidebar. The list follows new events, and the new task appears at the top. Its state changes from **Received** to **Running**, then to **Success** or **Failed**. Click the row to see its arguments and, when it returned a value, its result. The address then ends in `?task=<task ID>`, so you can share it. The same run has a page of its own at `/ui/tasks/<task ID>`.

The **Dashboard** then counts the failed tasks, the run time and the processed tasks, and lists the tasks that fail.

## If you see no tasks

- **The check "Events are arriving" stays open.** Kanchi receives no events. Make sure that the workers run with `-E`. Make sure that Kanchi uses the same broker URL, virtual host and database number as the workers.
- **The log shows reconnect errors.** The broker URL is wrong, or the container cannot reach the broker.
- **Older tasks are missing.** Kanchi shows only the events that it receives while it runs. It does not load older tasks.
- **Tasks from a time when Kanchi was stopped are missing.** On Redis, events that the broker sends while Kanchi is stopped are lost. On RabbitMQ, Kanchi's event queue keeps events for 5 minutes, and only after Kanchi connected once. [Ingest and health](/docs/ingest/) tells you more.

## Before you open Kanchi to a network

Authentication is off by default. A person who can reach the port can read every task argument, result and traceback that Kanchi stores. That person can also rerun any task with other arguments, change workflows and delete data.

Kanchi stores task arguments, results and tracebacks as Celery sends them. Kanchi does not hide secrets in them.

Read [Access](/docs/access/) before you publish the port on another address.

## Next

- [Find a task](/docs/find-a-task/) shows the task list, the search and the task page.
- [Fix a failed task](/docs/fix-a-failed-task/) shows how to rerun and resolve tasks.
- [Configuration](/docs/configuration/) lists every setting.
