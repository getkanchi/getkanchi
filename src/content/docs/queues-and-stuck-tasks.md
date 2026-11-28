---
title: Queues and stuck tasks
description: How Kanchi reads queue depth from Redis and RabbitMQ, what "waiting" means on each, and how it finds tasks that run too long, wait on a worker, or are never received.
group: Use
order: 5
---

Kanchi reads how many messages wait in each Celery queue from the broker. It also looks for tasks that do not move on. This page tells you what the **Queues** and **Stuck tasks** pages show, what Kanchi cannot know, and which settings change the rules.

## Which process reads the broker

Only the Kanchi process that ingests events reads queue depth and looks for stuck tasks. With PostgreSQL or MySQL, you can run more than one process, and only one of them ingests. The other processes show queue depth and stuck tasks as not known. [Ingest and health](/docs/ingest/) tells you more.

Kanchi keeps queue depth and stuck tasks in memory. After a restart, the history of queue depth starts again.

## Which queues Kanchi knows

Kanchi finds queues in these places:

- The queues that each worker consumes. Kanchi asks each worker when it comes online, and again every 5 minutes.
- The queues named in `task-sent` events.
- On Redis, the queues that the broker has bindings for. Kanchi reads them every 5 minutes.
- The queues in `KANCHI_QUEUES`, a comma-separated list. Use it for a queue that no worker consumes and that gets no messages yet.

Kanchi ignores Celery's own queues for events and remote control. It tracks at most 200 queues. Set `KANCHI_QUEUE_MAX` to change this. The queues in `KANCHI_QUEUES` always count.

## What "waiting" means

Kanchi reads each queue every 10 seconds. What the broker can tell depends on the broker.

### Redis

- **Waiting** is the number of messages in the queue's Redis lists that no worker has fetched yet. A queue with priorities has one list for each priority. Kanchi adds them up. It reads the lists of both naming conventions, Kombu's default and the one in Celery's documentation.
- **Unacked** is the number of messages that a worker fetched and did not acknowledge yet. These are tasks that a worker prefetched, tasks that wait for their ETA or countdown, and, with `acks_late`, tasks that run. Kanchi counts them for each queue only while the broker holds at most 1,000 such messages in total.
- **Oldest** is how long the oldest waiting message has waited. Redis keeps no time with a message. Kanchi takes the time from the `task-sent` event of that task. Without `task-sent` events, the age is not known.
- **Consumers** is the number of online workers that consume the queue. Redis does not know its consumers.

### RabbitMQ

- **Waiting** is the number of ready messages: messages that RabbitMQ has not delivered to a worker. A message that a worker prefetched does not count. A priority queue is one queue, so the number includes every priority.
- **Consumers** is RabbitMQ's own count.
- **Unacked** and **Oldest** are not known. RabbitMQ gives them only through its management API, which Kanchi does not use.
- A queue that RabbitMQ does not have shows **Not on broker**.

The RabbitMQ side of queue depth has not run against a real RabbitMQ yet. Only its tests with a simulated broker pass.

### Other brokers

Kanchi does not read queue depth from other brokers. The **Queues** page then shows the depth as not known. Kanchi never shows an unknown number as 0.

## The Queues page

The page lists each known queue:

| Column | Value |
| --- | --- |
| Status | What needs attention, see below |
| Queue | The name of the queue |
| Waiting | Messages that wait |
| 5 min | The change of **Waiting** in the last 5 minutes |
| Consumers | Workers that consume the queue |
| Oldest | How long the oldest message has waited |
| Unacked | Messages that workers hold and have not acknowledged |
| Sent | `task-sent` events for this queue per minute, over the last 5 minutes |
| Done | Tasks of this queue that finished, per minute, over the last 5 minutes |

The status of a queue:

| Status | Meaning |
| --- | --- |
| No consumers | Messages wait and no worker consumes the queue. Nothing will drain it. |
| Growing | Messages wait and the queue grew in the last 5 minutes |
| Old messages | The oldest message has waited more than 5 minutes |
| Not on broker | The broker has no queue of this name |
| Unknown | Kanchi cannot read the depth |
| Waiting, Draining | Messages wait, and nothing above applies |
| Empty | Nothing waits |

The first four need attention. Kanchi decides this on the server and sends the verdict with each queue, so the **Queues** page, the count next to **Queues** in the sidebar, the home page, the workflows and the metric `kanchi_queues_needing_attention` always agree. Click **Needs attention** to show only those queues.

On a screen narrower than 1280 pixels, the page hides **Unacked**, **Sent** and **Done**, and on a phone some more columns. The queue page shows every number.

Click a queue to see its page. It shows a chart of the depth over the last 30 minutes and the workers that consume the queue. Set `KANCHI_QUEUE_HISTORY_MINUTES` to keep more history in memory.

With an [environment](/docs/environments/), the page shows the queues whose name matches a queue pattern. Worker patterns do not hide queues. The server applies the environment: `GET /api/queues?environment=<id>` answers only those queues, and live depth updates are filtered the same way for each browser.

## Stuck tasks

A stuck task is a task that does not move on to its next state. Kanchi looks for three kinds every 30 seconds:

| Kind | The task | Stuck after |
| --- | --- | --- |
| Running too long | Started and still runs | 5 times the 95th percentile of its recent run times, and at least 2 minutes. 1 hour when the task has fewer than 20 successful runs in the last 7 days. |
| Received, not started | A worker received it and did not start it | 10 minutes, counted from its ETA when it has one |
| Sent, never received | It was sent and no worker received it | 10 minutes, counted from its ETA when it has one |

Kanchi takes the run times from the last 200 successful runs of the task name.

**Sent, never received** needs `task-sent` events. Kanchi does not report such a task when it can read the queue and the queue is empty. Then the message is not waiting there.

A task is not stuck in these cases:

- Its worker is offline. Then the task is orphaned. [Workers and orphans](/docs/workers-and-orphans/) tells you more.
- A heartbeat of its worker reported no active task after the task started. The task ended without an event, for example after it raised Celery's `Ignore`. Kanchi then gives the task the state ENDED.
- The worker answered that it does not hold the task.
- Its latest event is older than 24 hours.

A stuck task is a state that Kanchi shows. Kanchi writes nothing to the history of the task. The task leaves the list when an event moves it on.

### The Stuck tasks page

The page has one section for each kind. Each row shows the task, how long it is stuck, how far it is over its limit, the worker or the queue, and what to check. For example: "Queue 'billing.invoices' has no consumers: no running worker reads from it."

**No longer stuck** shows the tasks that left the list in the last 5 minutes, and why.

With an [environment](/docs/environments/), the page shows the stuck tasks that belong to it, by the same rule as the task list. The server applies it: `GET /api/stuck-tasks?environment=<id>`.

### When detection pauses

Kanchi does not blame tasks for its own outage. Detection pauses while Kanchi does not read events from the broker, while its event queue is full, or while it writes events too slowly. The list then stays as it was. After Kanchi starts or reads events again, it waits 60 seconds for the events of the gap before it checks again. Set `KANCHI_STUCK_RESUME_GRACE_SECONDS` to change this.

The log shows `Stuck-task detection paused:` and the reason. The metric `kanchi_stuck_detection_paused` is `1` during a pause.

### Settings

| Variable | Default | Effect |
| --- | --- | --- |
| `KANCHI_STUCK_CHECK_SECONDS` | `30` | How often Kanchi looks. `0` turns detection off. |
| `KANCHI_STUCK_RUNTIME_MULTIPLIER` | `5` | The multiple of the 95th percentile run time |
| `KANCHI_STUCK_MIN_SAMPLES` | `20` | Successful runs in the last 7 days that Kanchi needs to use the percentile |
| `KANCHI_STUCK_RUNNING_FLOOR_SECONDS` | `120` | The lowest limit for **Running too long** |
| `KANCHI_STUCK_RUNNING_FALLBACK_SECONDS` | `3600` | The limit for a task with too few runs |
| `KANCHI_STUCK_RECEIVED_SECONDS` | `600` | The limit for **Received, not started** |
| `KANCHI_STUCK_SENT_SECONDS` | `600` | The limit for **Sent, never received** |
| `KANCHI_STUCK_LOOKBACK_HOURS` | `24` | Kanchi checks only tasks whose latest event is this recent |
| `KANCHI_STUCK_RESUME_GRACE_SECONDS` | `60` | After Kanchi starts or reads events again, how long it judges no task |

Ages use the time in each event, from the clock of the worker or the sending app. A clock that is ahead or behind moves every limit by the same amount.

## Alerts

Workflows can react to queues and stuck tasks:

- **Queue Backlog** runs once when more than a number of messages wait in a queue for a number of minutes.
- **Queue Backlog Cleared** runs once when that backlog ends.
- **Task Stuck** runs once for each task and kind.

[Workflows](/docs/automate/) tells you how to set them.

## Queue settings

| Variable | Default | Effect |
| --- | --- | --- |
| `KANCHI_QUEUES` | Empty | Queues to watch also when no worker consumes them |
| `KANCHI_QUEUE_POLL_SECONDS` | `10` | How often Kanchi reads queue depth. `0` turns it off. |
| `KANCHI_QUEUE_INSPECT_SECONDS` | `300` | How often Kanchi asks each worker for its queues. On Redis, also how often it reads the broker's queues. |
| `KANCHI_QUEUE_INSPECT_TIMEOUT_SECONDS` | `2` | How long Kanchi waits for the workers' answers |
| `KANCHI_QUEUE_MAX` | `200` | The most queues that Kanchi tracks |
| `KANCHI_QUEUE_METRICS_MAX_SERIES` | `100` | The most queues with Prometheus series |
| `KANCHI_QUEUE_HISTORY_MINUTES` | `30` | Minutes of depth history kept in memory for each queue |

## Limits

- A process that does not ingest does not know queue depth or stuck tasks.
- On RabbitMQ, Kanchi does not know unacknowledged messages or the age of the oldest message.
- Kanchi asks workers for their queues with Celery's remote control. A worker with `worker_enable_remote_control = False` does not answer. Then Kanchi does not know which queues it consumes, and on Redis it does not know the consumers of a queue.
