---
title: Workers and orphans
description: How Kanchi shows Celery workers, when it marks a worker offline, how a task becomes orphaned, and what to do with orphaned tasks.
group: Use
order: 6
---

Kanchi shows each worker that sends events. When a worker stops before its tasks finish, Kanchi marks those tasks as orphaned. This page tells you how both work and what to do with an orphaned task.

## The Workers page

**Workers** in the sidebar lists each worker that Kanchi knows:

| Column | Value | Source |
| --- | --- | --- |
| Status | **Online**, **Heartbeat late** or **Offline** | Kanchi |
| Worker | The host name of the worker | Events |
| Queues | The queues that the worker consumes | The worker's answer to Kanchi |
| Active | Tasks that the worker runs now | Heartbeat |
| Tasks/min | Tasks that the worker finished per minute | Events |
| Processed | Tasks that the worker processed since it started | Heartbeat |
| Last heard | The time of the latest event from the worker | Events |
| Load 1/5/15m | The load average of the host | Heartbeat |

Use **All**, **Online** and **Offline** to filter the list. Type in **Filter by name or queue** to find a worker. Click a worker to open its page at `/ui/workers/<host name>`.

**Heartbeat late** means that the worker is online, but Kanchi heard nothing from it for 3 heartbeat intervals, and at least 15 seconds. A Celery worker sends a heartbeat every 2 seconds. Kanchi uses the interval that each worker announces, and sends the limit with each worker, so the browser and the server use the same rule.

For an offline worker, the page says since when it is offline: the time of its `worker-offline` event, or the time when Kanchi marked it offline after its heartbeats stopped. The API gives this time as `offline_since`, next to `timestamp`, the last time Kanchi heard from the worker. `GET /api/workers` also gives `heartbeat_late`, Kanchi's verdict. It is empty while Kanchi itself receives no events.

Kanchi asks each worker for its queues when the worker comes online, and every 5 minutes after that. A worker that does not answer shows **unknown**.

With an [environment](/docs/environments/), the page shows only the workers whose host name matches a worker pattern. Queue patterns do not hide workers.

Kanchi keeps the worker list in memory. After Kanchi restarts, the list is empty. Each running worker appears again with its next heartbeat. Kanchi removes a worker from the list, and its series from the metrics, one hour after it went offline.

## Online and offline

A worker is online after Kanchi receives its `worker-online` event or a heartbeat.

A worker goes offline in two ways:

- The worker stops normally and sends `worker-offline`.
- Kanchi receives no event from the worker for 30 seconds. Kanchi checks every 15 seconds, so this takes 30 to 45 seconds.

In both cases, the **Worker Offline** workflow trigger runs. In the second case, the **Worker Heartbeat Missed** trigger also runs. The Workers page updates while it is open.

Kanchi stores each change from online to offline and back. It does not store heartbeats.

### When Kanchi itself is behind

Kanchi does not mark workers offline while it does not read events from the broker, or while its event queue is full. Then the workers are not silent, Kanchi is. The log shows:

```
Not consuming broker events; worker health checks are paused
```

When Kanchi reads events again, each worker gets 30 seconds to send a heartbeat before Kanchi checks it again.

## How a task becomes orphaned

When a worker goes offline, Kanchi looks at the tasks of that worker. A task is orphaned when its latest event on that worker is `task-received` or `task-started`. These are tasks that the worker took but did not finish. A task whose latest event is `task-sent` belongs to no worker yet, so it is never orphaned.

Kanchi leaves out a started task when a heartbeat of the worker, after the task started, reported no active task. The task ended without an event, and Kanchi shows it as ENDED.

After a `worker-offline` event, Kanchi waits 2 seconds before it marks the tasks. A task that finishes in this time is not orphaned. After 30 seconds without a heartbeat, Kanchi marks the tasks at once.

Kanchi then:

- marks the task as ORPHANED, with the time
- adds the task to the orphaned issue of its task name, on the **Issues** page
- runs the workflows that use the **Task Orphaned** trigger

The state stays after a reload. To find orphaned tasks, use the filter `state:orphaned` on the **Executions** page, or select **Orphaned only** on the **Issues** page.

A task is no longer orphaned when Kanchi receives a final event for it: succeeded, failed, revoked or retried.

## What to do with an orphaned task

An orphaned task can be finished, half done, or not started. Kanchi cannot know.

1. Open the orphaned issue of the task name on the **Issues** page.
2. Click a failure to see the arguments and the worker of the task.
3. Find out if the work of the task is done, for example in your own database or logs.
4. If the work is not done, click **Rerun**. Check the inputs, then rerun. [Fix a failed task](/docs/fix-a-failed-task/) shows the review.
5. Resolve the task, or the issue when you dealt with all its tasks.

If your tasks use `acks_late`, the broker can give an unfinished task to another worker. Then the task runs again without a rerun. Check the task on the **Executions** page before you rerun it.

## False orphans

Some tasks show as orphaned but are not lost:

- A task that finished while Kanchi was stopped stays RUNNING in Kanchi. When its worker goes offline later, Kanchi marks it as orphaned.
- A task that raises Celery's `Ignore` sends no final event. Kanchi leaves it out only when a heartbeat showed that the worker had no active task after the task started. Such a task shows as ENDED.

Be careful with a **Retry Task** workflow on **Task Orphaned**. When the task still runs, the retry runs it a second time.
