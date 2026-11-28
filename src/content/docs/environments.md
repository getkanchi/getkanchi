---
title: Environments
description: Environments in Kanchi are named sets of queue and worker patterns over one broker. How to make one, how Kanchi matches tasks and workers, and what an environment does not do.
group: Run
order: 7
---

An environment is a named set of patterns. It shows only the tasks of some queues or some workers. All environments read the same broker. To monitor two brokers, run two Kanchi installations.

## Make an environment

1. Click the environment selector at the top of the sidebar.
2. Click **Manage Environments...**.
3. Click **New**.
4. Enter a **Name**, for example `Production`.
5. Add **Queue Patterns**, **Worker Patterns** or both. Press Enter after each pattern.
6. Select **Set as default** if this environment must show when a link names no environment.
7. Click **Save**.

Each environment has a name that no other environment has. A name that is taken gets an error that says so (HTTP 409 in the API).

## How Kanchi matches

Kanchi uses one rule everywhere: in the lists, in the live updates, on the issues and on the workers.

- `*` matches any text, also no text. `?` matches exactly one character.
- Each other character matches only itself, with upper and lower case. `_`, `%`, `[`, `.` and `/` are ordinary characters.
- A pattern matches the whole value. `prod-*` matches `prod-emails`, but not `eu-prod-emails`.
- Kanchi removes spaces around a pattern and ignores an empty pattern.

| Pattern | Matches | Does not match |
| --- | --- | --- |
| `prod-*` | `prod-emails`, `prod-billing` | `Prod-emails`, `eu-prod-emails` |
| `staging-queue-?` | `staging-queue-1` | `staging-queue-10` |
| `worker-*.prod.com` | `worker-1.prod.com` | `worker-1.prod.com.eu` |
| `celery@prod-*` | `celery@prod-a1` | `celery@staging-a1` |

### Tasks

- A queue pattern compares with the queue of the task. When Kanchi does not know the queue, it compares with the routing key.
- A worker pattern compares with the host name of the worker.
- A task belongs to the environment when it matches one of the queue patterns **and** one of the worker patterns.
- An environment without queue patterns does not check the queue. An environment without worker patterns does not check the worker.

Kanchi knows the queue of a task from `task-sent` events. Without them, Kanchi does not know the queue or the routing key of most tasks. It stores them as unknown, and no queue pattern matches them, also not `*`. [Start](/docs/) shows how to turn on `task_send_sent_event`.

Kanchi 2.1 stored the routing key `default` when Celery did not report one, so a pattern such as `default` matched those tasks. The upgrade to 3.0 changes these values to unknown. A routing key `default` that a `task-sent` event reported stays.

### Workers

A worker belongs to the environment when its host name matches one of the worker patterns. Queue patterns do not apply to workers. An environment without worker patterns shows all workers.

### Queues

The **Queues** page shows the queues whose name matches one of the queue patterns. Worker patterns do not hide queues: a queue that no worker of the environment consumes is the one that you need to see.

The **Stuck tasks** page uses the rule for tasks.

The server applies the environment. The API takes it as `?environment=<id>` on the task list, the issues, the workers, the queues and the stuck tasks, and the live updates of each browser are filtered by the environment of that browser.

## Select an environment

Select the environment in the selector. Select **All Environments** to show all tasks again.

The environment belongs to the browser tab. The address of each page contains it as `?environment=<id>`. So two tabs can show two environments, a reload keeps the environment, and a shared link opens the same environment.

When the address names no environment, Kanchi shows the default environment. Without a default, it shows all tasks. A link to an environment that does not exist shows all tasks.

## What an environment filters

An environment filters:

- the **Executions** table and its live updates
- the counts, charts and failures on the **Issues** page and the issue pages
- the **Workers** page
- the **Queues** page and the **Stuck tasks** page
- the tasks that a rerun, resolve or unresolve can find, also the pages of an issue rerun

An environment does not filter:

- workflows: they run for each event
- the metrics at `/metrics`
- the task page that you open with its address
- the issues themselves: resolving an issue resolves it for all environments

An environment is not an access control. Each user can select each environment, or none.

## Upper and lower case

Patterns compare with upper and lower case on SQLite, PostgreSQL and MySQL. In Kanchi 2.1, the live updates in the browser ignored case, and MySQL ignored case in the lists. In Kanchi 2.1, a task with both kinds of patterns also showed when it matched only one kind. Now it must match both. If an environment shows fewer tasks after an upgrade, check its patterns.
