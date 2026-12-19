---
title: Queues
description: How Kanchi reads queue depth from Redis and RabbitMQ, what "waiting" means on each, and what the Queues page shows.
group: Use
order: 5
---

Kanchi reads how many messages wait in each Celery queue from the broker. This page tells you what the **Queues** page shows, what Kanchi cannot know, and which settings change the rules.

## Which process reads the broker

Only the Kanchi process that ingests events reads queue depth. With PostgreSQL or MySQL, you can run more than one process, and only one of them ingests. The other processes show queue depth as not known. [Ingest and health](/docs/ingest/) tells you more.

Kanchi keeps queue depth in memory. After a restart, the history of queue depth starts again.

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

### Other brokers

Kanchi does not read queue depth from other brokers. The **Queues** page then shows the depth as not known. Kanchi never shows an unknown number as 0.

## The Queues page

A sentence at the top of the page says whether any queue needs a look. Type in **Filter by name** to find a queue. Queue names are case-sensitive.

The page lists each known queue:

| Column | Value |
| --- | --- |
| Status | What needs attention, see below |
| Queue | The name of the queue |
| Waiting | Messages that wait |
| 5 min | The change of **Waiting** in the last 5 minutes |
| Consumers | Workers that consume the queue |
| Oldest | How long the oldest message has waited |

On a narrow screen, the page hides some columns.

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

The first four need attention. Kanchi decides this on the server and sends the verdict with each queue, so the **Queues** page, the **Workers** page and the metric `kanchi_queues_needing_attention` agree. Only **No consumers** is red, and only it makes the count next to **Queues** in the sidebar.

Click a queue to open it next to the list. The address then ends in `?queue=<name>`. The queue shows:

- **Waiting**: a chart of the depth over the last 30 minutes. Set `KANCHI_QUEUE_HISTORY_MINUTES` to keep more history in memory.
- **Consumers**: the workers that consume the queue, and how many tasks each runs.
- **Sent** and **Done** per minute over the last 5 minutes, **Unacked**, and the waiting messages by priority, when the broker tells them.
- The task names that were sent to the queue.

With an [environment](/docs/environments/), the page shows the queues whose name matches a queue pattern. Worker patterns do not hide queues: a queue that no worker of the environment consumes is the one that you need to see. The server applies the environment of your session to `GET /api/queues`.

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

- A process that does not ingest does not know queue depth.
- On RabbitMQ, Kanchi does not know unacknowledged messages or the age of the oldest message.
- Kanchi asks workers for their queues with Celery's remote control. A worker with `worker_enable_remote_control = False` does not answer. Then Kanchi does not know which queues it consumes, and on Redis it does not know the consumers of a queue.
- Kanchi has no workflow trigger for queues. Use the metrics `kanchi_queue_messages` and `kanchi_queues_needing_attention` for alerts. [Metrics](/docs/metrics/) lists them.
