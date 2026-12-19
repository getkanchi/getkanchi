---
title: Environments
description: Environments in Kanchi are named sets of queue and worker patterns over one broker. How to make one in Settings, how Kanchi matches tasks and workers, and what an environment does not do.
group: Run
order: 7
---

An environment is a named set of patterns. It shows only the tasks of some queues or some workers, for example production apart from staging on one broker. All environments read the same broker. To monitor two brokers, run two Kanchi installations.

## Make an environment

Environments are in **Settings**, under **Environments**, at `/ui/settings/workspace#environments`. You can also open the environment selector at the top of the sidebar and click **Manage environments**, or **Set up environments** when there is none.

1. Click **New environment**.
2. Enter a **Name**, for example `Production`, and a description if you like. The description shows under the name in the environment selector.
3. Add **Queues** patterns, **Workers** patterns or both. Press Enter or type a comma after each pattern.
4. Turn on **Default environment** if a new browser session must start in this environment.
5. Click **Add environment**.

Under each field, a line says what the patterns match among the queues and workers that Kanchi has seen, for example "Matches billing and emails: 2 of the 7 queues Kanchi has seen."

Each environment is a row in the list. The row shows its patterns, **Default** for the default environment, and **Shown now** for the one that you see. A row says so when its patterns match no queue or worker that Kanchi has seen.

- To change an environment, click **Edit** in its row, change it in place, and click **Save environment**.
- To delete one, click **Delete**. The row asks first: the tasks stay, and browsers that show the environment go back to all environments. Click **Delete environment**, or **Keep it**.

Each environment has a name that no other environment has. A name that is taken gets an error that says so (HTTP 409 in the API).

## How Kanchi matches

- `*` matches any text, also no text. `?` matches exactly one character.
- A pattern matches the whole value. `prod-*` matches `prod-emails`, but not `eu-prod-emails`.
- Kanchi removes spaces around a pattern and ignores an empty pattern.

| Pattern | Matches | Does not match |
| --- | --- | --- |
| `prod-*` | `prod-emails`, `prod-billing` | `eu-prod-emails` |
| `staging-queue-?` | `staging-queue-1` | `staging-queue-10` |
| `worker-*.prod.com` | `worker-1.prod.com` | `worker-1.prod.com.eu` |
| `celery@prod-*` | `celery@prod-a1` | `celery@staging-a1` |

### Tasks

- A queue pattern compares with the queue of the task.
- A worker pattern compares with the host name of the worker.
- With only queue patterns, a task shows when its queue matches. With only worker patterns, when its worker matches. With both, a task shows when its queue **or** its worker matches.
- An environment without patterns shows everything.

Kanchi knows the queue of a task from `task-sent` events. Without them, Kanchi does not know the queue of most tasks, and queue patterns do not find them in the lists. [Start](/docs/) shows how to turn on `task_send_sent_event`.

### Workers

A worker belongs to the environment when its host name matches one of the worker patterns. Queue patterns do not apply to workers. An environment without worker patterns shows all workers.

### Queues

The **Queues** page shows the queues whose name matches one of the queue patterns. Worker patterns do not hide queues: a queue that no worker of the environment consumes is the one that you need to see.

### Upper and lower case

The live updates, the **Queues** page and the lines under the fields ignore upper and lower case. The task list and the **Dashboard** are filtered by the database: SQLite ignores case, PostgreSQL and MySQL do not. In these lists, `_` and `%` in a pattern also match any character and any text. Write patterns in the case that your queues and workers use.

## Select an environment

Select the environment in the selector at the top of the sidebar. Select **All environments** to show all tasks again.

Kanchi keeps the environment for your browser session, on the server. All tabs of one browser show the same environment, and a reload keeps it. The task list puts it in its address as `?environment=<id>`, and a link with it switches your session to that environment.

A new browser session starts in the default environment. Without a default, it shows all tasks. When you select **All environments** later, Kanchi keeps that choice.

## What an environment filters

An environment filters:

- the task list and its live updates
- the **Dashboard**
- the statistics of the task types
- the **Workers** page
- the **Queues** page

An environment does not filter:

- workflows: they run for each event
- the metrics at `/metrics`
- the task page that you open with its address

An environment is not an access control. Each user can select each environment, or none.
