---
title: Workers and orphans
description: How Kanchi shows Celery workers, when it marks a worker offline, how a task becomes orphaned, and what to do with orphaned tasks.
group: Use
order: 6
---

Kanchi shows each worker that sends events. When a worker stops before its tasks finish, Kanchi marks those tasks as orphaned. This page tells you how both work and what to do with an orphaned task.

## The Workers page

**Workers** in the sidebar lists the workers that Kanchi knows. A sentence at the top says whether all workers are online, and names what needs a look.

Use **Online** and **Offline** to switch between the workers that are online now and those that went offline in the last hour. Each shows how many there are. Type in **Filter by name or queue** to find a worker.

| Column | Online | Offline |
| --- | --- | --- |
| Worker | The host name. **heartbeat late** when the heartbeat is late. | The host name |
| Queues | The queues that the worker consumes, or **not known** | The same |
| Running / Went offline | Tasks that the worker runs now, by its last heartbeat | When and how it went offline |
| Per minute / Orphaned | Tasks that the worker finished per minute, over the last 5 minutes | Tasks that it left orphaned |

On a narrow screen, the page hides some columns.

Click a worker to open it next to the list. The address then ends in `?worker=<host name>`. The worker shows:

- its state: **Online**, **Heartbeat late** or **Offline**, and since when
- for an offline worker that left orphaned tasks, how many, with **Show the run** or **Show the runs**
- the tasks that it runs now
- the queues that it consumes, with how many messages wait in each
- **This worker**: tasks per minute, the tasks that it processed, the load of its host, its Celery version and its heartbeat interval. For an offline worker, when Kanchi last heard from it, and **How it went**: it sent `worker-offline`, or its heartbeats stopped.

**Heartbeat late** means that the worker is online, but Kanchi heard nothing from it for 3 heartbeat intervals, and at least 15 seconds. A Celery worker sends a heartbeat every 2 seconds. Kanchi uses the interval that each worker announces.

`GET /api/workers` gives, for each worker, `offline_since` and `offline_reason` (`shut_down` or `silent`) next to `timestamp`, the last time Kanchi heard from the worker. It also gives `heartbeat_late`, Kanchi's verdict, which is empty while Kanchi itself receives no events.

Kanchi asks each worker for its queues when the worker comes online, and every 5 minutes after that. A worker that does not answer shows **not known**. [Queues](/docs/queues/) tells you more.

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

When a worker goes offline, Kanchi looks at the tasks of that worker. A task is orphaned when its latest event came from that worker and is `task-sent`, `task-received` or `task-started`. These are tasks that the worker took, or sent, and did not see finish.

After a `worker-offline` event, Kanchi waits 2 seconds before it marks the tasks. A task that finishes in this time is not orphaned. After 30 seconds without a heartbeat, Kanchi marks the tasks at once.

Kanchi then:

- marks the task as Orphaned, with the time
- lists it on the **Dashboard** with the tasks that fail
- runs the workflows that use the **Task Orphaned** trigger

The state stays after a reload. To find orphaned tasks, click **Failed** on the **Tasks** page, which shows failed and orphaned tasks, or use the filter `state:orphaned`.

A task is no longer orphaned when Kanchi receives a final event for it: succeeded, failed, revoked or retried.

## What to do with an orphaned task

An orphaned task can be finished, half done, or not started. Kanchi cannot know.

1. Open the orphaned task: from the worker on the **Workers** page, with **Show the run**, or from the **Tasks** page.
2. Read its arguments and its worker.
3. Find out if the work of the task is done, for example in your own database or logs.
4. If the work is not done, click **Rerun**, or **Edit and rerun** to change the arguments first. [Fix a failed task](/docs/fix-a-failed-task/) tells you more.
5. Click **Resolve** when you dealt with it.

If your tasks use `acks_late`, the broker can give an unfinished task to another worker. Then the task runs again without a rerun. Check the task on the **Tasks** page before you rerun it.

## False orphans

Some tasks show as orphaned but are not lost:

- A task that finished while Kanchi was stopped stays Running in Kanchi. When its worker goes offline later, Kanchi marks it as orphaned.
- A task that raises Celery's `Ignore` sends no final event. It stays Running, and Kanchi marks it as orphaned when its worker goes offline.

Be careful with a **Retry Task** workflow on **Task Orphaned**. When the task still runs, the retry runs it a second time.
