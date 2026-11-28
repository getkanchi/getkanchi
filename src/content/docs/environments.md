---
title: Environments
description: Environments in Kanchi are saved filters on queue and worker names over one broker. How to make one, select one, and what it does not do.
group: Run
order: 6
---

An environment is a saved filter. It shows only the tasks of some queues or some workers. All environments read the same broker. To monitor two brokers, run two Kanchi instances.

## Make an environment

1. Click the environment selector in the top bar.
2. Click **Manage Environments...**.
3. Click **New**.
4. Enter a **Name**, for example `Production`.
5. Add **Queue Patterns**, **Worker Patterns** or both. Press Enter after each pattern.
6. Click **Save**.

A pattern can contain `*` for any text and `?` for one character.

| Pattern | Matches |
| --- | --- |
| `prod-*` | `prod-emails`, `prod-billing` |
| `staging-queue-?` | `staging-queue-1`, but not `staging-queue-10` |
| `worker-*.prod.com` | `worker-1.prod.com` |
| `celery@prod-*` | `celery@prod-a1` |

## Which tasks an environment shows

- A queue pattern compares with the queue of the task.
- A worker pattern compares with the host name of the worker.
- With both kinds of patterns, a task shows when it matches a queue pattern or a worker pattern.
- With one kind only, the task must match a pattern of that kind.

Kanchi knows the queue of a task only from `task-sent` events. Without them, queue patterns match no tasks. [Start](/docs/) shows how to turn on `task_send_sent_event`.

## Select an environment

Select the environment in the selector. Select **All Environments** to show all tasks again.

Kanchi keeps the selection for your browser. The address of the dashboard also contains it, so a shared link opens the same environment.

**Set as default** puts the environment first in the list. In 2.1.0, it does not select the environment for new sessions.

## What an environment filters

An environment filters:

- the task table
- the **Failed tasks** card and the **Orphaned tasks** card
- the live updates of the workers section
- the tasks that a rerun, resolve or unresolve can find

An environment does not filter:

- workflows: they run for each event
- the metrics at `/metrics`
- the task page that you open with its address

An environment is not an access control. Each user can select each environment, or none.
