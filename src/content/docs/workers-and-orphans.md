---
title: Workers and orphans
description: How Kanchi shows Celery workers, when it marks a worker offline, how a task becomes orphaned, and what to do with orphaned tasks.
group: Use
order: 5
---

Kanchi shows each worker that sends events. When a worker stops before its tasks finish, Kanchi marks those tasks as orphaned. This page tells you how both work and what to do with an orphaned task.

## The workers section

The first section of the dashboard is a bar with the number of workers online and the number of active tasks. Click the bar to see a card for each worker.

- **Active Workers** lists the workers that are online.
- **Offline Workers** lists the workers that went offline. Click **Show offline** to see them.

A worker card shows:

| Section | Values | Source |
| --- | --- | --- |
| Active tasks | Tasks that the worker runs now | Heartbeat |
| Performance | Total Processed, Load Avg, Frequency | Heartbeat |
| System info | Software, Version, System | The `worker-online` event |

In 2.1.0, **Queue Depth**, **Tasks/Min** and the error count always show 0. Kanchi does not measure them. Kanchi does not read queue lengths from the broker.

Kanchi keeps the worker list in memory. After Kanchi restarts, the list is empty. Each running worker appears again with its next heartbeat. Workers that went offline before the restart do not appear.

## Online and offline

A worker is online after Kanchi receives its `worker-online` event or a heartbeat. A Celery worker sends a heartbeat every 2 seconds.

A worker goes offline in two ways:

- The worker stops normally and sends `worker-offline`.
- Kanchi receives no event from the worker for 30 seconds. Kanchi checks every 15 seconds. So this takes 30 to 45 seconds.

The **Worker Offline** workflow trigger runs only in the first case.

In 2.1.0, the workers section does not update fully while the page is open:

- A worker that goes offline shows as offline only after you reload the page.
- A worker that starts after you opened the page shows only after you reload the page.

Kanchi measures the 30 seconds with the time when it receives events. If Kanchi itself stops for more than 30 seconds, for example because its database is slow, it can mark healthy workers offline.

## How a task becomes orphaned

When a worker goes offline, Kanchi looks at the tasks of that worker. A task is orphaned when its latest event on that worker is `task-sent`, `task-received` or `task-started`. These are tasks that the worker took but did not finish.

Kanchi then:

- marks the task as ORPHANED, with the time
- shows it in the **Orphaned tasks** card on the dashboard
- runs the workflows that use the **Task Orphaned** trigger

After a `worker-offline` event, Kanchi waits 2 seconds before it marks the tasks. A task that finishes in this time is not orphaned.

## The Orphaned tasks card

The card shows only when there are orphaned tasks. It shows the number of orphans, the number in the last hour, and the time of the last one. Each task shows when Kanchi detected it, and the text `Waiting for worker "<name>" to acknowledge this task.`

A task leaves the card when:

- Kanchi receives a final event for it: succeeded, failed, revoked or retried
- a workflow retries it
- you resolve it

A rerun from Kanchi does not remove the task from the card. Resolve the task after the rerun.

In 2.1.0, the task table does not keep the ORPHANED state after a reload, and the `state:orphaned` filter finds nothing. Use the card to find orphaned tasks.

## What to do with an orphaned task

An orphaned task can be finished, half done, or not started. Kanchi cannot know.

1. Click the task in the card to see its arguments and its worker.
2. Find out if the work of the task is done, for example in your own database or logs.
3. If the work is not done, click **Rerun**. Check the inputs, then rerun. [Fix a failed task](/docs/fix-a-failed-task/) shows the review.
4. Click **Resolve** to remove the task from the card.

If your tasks use `acks_late`, the broker can give an unfinished task to another worker. Then the task runs again without a rerun. Check the task in the task table before you rerun it.

## False orphans

Some tasks show as orphaned but are not lost:

- A task that raises Celery's `Ignore` sends no final event. When its worker goes offline later, Kanchi marks it as orphaned.
- A task that finished while Kanchi was stopped stays RUNNING in Kanchi. When its worker goes offline later, Kanchi marks it as orphaned.
- When Kanchi stops for more than 30 seconds, it can mark healthy workers offline and their running tasks as orphaned.

Be careful with a **Retry Task** workflow on **Task Orphaned**. When the task still runs, the retry runs it a second time.
