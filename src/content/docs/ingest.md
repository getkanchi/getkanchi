---
title: Ingest and health
description: How Kanchi writes events to its database, what happens when it falls behind on Redis and on RabbitMQ, what the health endpoint reports, and how several processes share the work.
group: Run
order: 3
---

Ingest is how Kanchi gets events from the broker into its database. This page tells you how it works, what happens when Kanchi cannot keep up, and what the health endpoint tells you.

## How events reach the database

1. A receiver thread reads events from the broker and puts them on a queue in memory. The queue holds 10,000 events (`KANCHI_INGEST_QUEUE_SIZE`).
2. One writer thread takes events from the queue in batches. A batch has up to 500 events (`KANCHI_INGEST_BATCH_SIZE`), or the events that arrived within 200 milliseconds of the first (`KANCHI_INGEST_BATCH_WAIT_MS`).
3. The writer writes each batch in one transaction.
4. After the commit, Kanchi sends the events to the browsers and to the workflows.

At start, the log shows the settings:

```
Ingest: queue 10000 events, batches of 500 or 200 ms, when full: block (at most 2s); event queue auto-delete per connection
```

When the broker delivers a task event twice, Kanchi writes it once and counts it in `kanchi_ingest_duplicate_events_total`.

### Event times

Each event has the time of the worker or the sending app that sent it. Kanchi stores this time, not the time when it received the event. So after a backlog, each event keeps the time when it happened, and the state of a task follows Celery's order of states, not the order of arrival.

Kanchi does not believe a clock that is more than 5 minutes ahead of its own clock, or more than one day behind it. Then it uses the time when it received the event, and counts the event in `kanchi_ingest_clock_fallback_total`. Set `KANCHI_EVENT_CLOCK_SKEW_SECONDS` to change the 5 minutes. Keep the clocks of your hosts in sync, for example with NTP.

### When the database fails

- When the database is not available, Kanchi writes the batch again, with a longer wait each time, up to 30 seconds. It continues until the batch is written or Kanchi stops. The receiver waits in this time, as described below.
- When a batch fails for another reason, Kanchi writes its events one by one. It drops the event that cannot be written, and counts it in `kanchi_ingest_events_dropped_total{reason="write_error"}`.

## When Kanchi falls behind

When the database is slower than the events, the queue in memory fills. `KANCHI_INGEST_WHEN_FULL` sets what Kanchi does then:

- `block`, the default: the receiver stops reading from the broker. Events wait on the broker. The log shows `Ingest queue full (10000 events); the receiver waits for the database`.
- `drop`: Kanchi drops each new event until there is room, and counts it.

With `block`, the receiver waits at most `KANCHI_INGEST_MAX_BLOCK_SECONDS`. Then it reads from the broker again and drops what does not fit, until the database catches up. The log shows `Ingest queue still full after ...s; dropping events until the database catches up`. Kanchi counts each dropped event in `kanchi_ingest_events_dropped_total{reason="queue_full"}`.

What the broker does with waiting events depends on the broker.

### Redis

Redis sends Celery events by publish and subscribe. It does not keep events for a subscriber that does not read them. It holds only what fits in the subscriber's output buffer: by default 32 MB, or 8 MB for 60 seconds. When the buffer is full, Redis closes the connection. The events in the buffer are lost, and Kanchi cannot count them. Kanchi connects again and counts the reconnect in `kanchi_ingest_receiver_reconnects_total`.

So on Redis, the receiver waits only 2 seconds. Then it reads again and drops, and counts, what does not fit. The queue in memory is the real buffer on Redis. If Kanchi falls behind in bursts, make `KANCHI_INGEST_QUEUE_SIZE` larger.

Events that Redis sends while Kanchi is stopped are lost.

### RabbitMQ

On RabbitMQ, Kanchi's event queue is durable and has a fixed name, for example `celeryev.kanchi-1f3a...`. Your broker operators will see this queue.

- An event can wait in the queue for 5 minutes (`KANCHI_EVENT_QUEUE_TTL_SECONDS`). Older events expire. Celery's own default is 5 seconds.
- The queue stays for one hour after Kanchi disconnects (`KANCHI_EVENT_QUEUE_EXPIRES_SECONDS`). When Kanchi connects again or restarts within that time, it reads the events that waited.
- The receiver waits for room as long as an event can wait in the queue: 5 minutes by default.

Kanchi makes the name from an installation ID, the database URL and the queue settings. The first start makes the installation ID, a random value, and stores it in the database. So processes that share a database share the queue, and two installations get two queues, also when their database URLs are the same, as with the default SQLite path in every container.

A copy of the database carries the ID with it, for example a restored backup or a staging database made from production. When the copy is reached by another URL, it still gets its own queue. When two installations on one broker use a copy of the same database with the same URL, they share one queue and each gets part of the events. Then set `KANCHI_EVENT_QUEUE_NAME` on one of them: its queue is then `celeryev.<name>`.

Set `KANCHI_EVENT_QUEUE_EXPIRES_SECONDS=0` to get a new queue for each connection, deleted at disconnect, as in Kanchi 2.1.

The installation ID is not a setting: the settings API does not show it, and you cannot change it there.

The RabbitMQ side of ingest has not run against a real RabbitMQ yet. Only its tests with a simulated broker pass.

## The health endpoint

`GET /api/health` needs no sign-in. It answers with HTTP 200 and a body such as:

```json
{"status":"healthy","monitor_running":true,"broker_connected":true,"last_event_at":null,"workers_online":0,"workers":0,"connections":0,"uptime_seconds":5,"api_version":"0.1.0","tasks_recorded":false}
```

`tasks_recorded` says whether Kanchi has ever stored a task. The UI uses it to show the first-run checks on a new install. It is `null` when Kanchi cannot ask the database.

`status` is `degraded` in these cases:

- Kanchi does not read events from the broker: it connects, connects again, cannot reach the broker, or another process reads the events.
- The writer has stopped.
- The queue in memory is full.
- Events wait longer than 60 seconds to be written (`KANCHI_HEALTH_MAX_LAG_SECONDS`).

The answer is HTTP 200 also when the status is `degraded`. A container health check or a Kubernetes probe that tests only the HTTP status sees a running server, not a working ingest. This is on purpose: Kanchi has no readiness endpoint that fails when it is degraded. Such a probe would take Kanchi out of service, and its UI away, when the broker is down, which is exactly when you need to look at it.

Alert on ingest with the metrics instead:

| Alert when | Metric |
| --- | --- |
| Kanchi has not read from the broker for some minutes | `max(kanchi_broker_connected) == 0` |
| Events wait too long to be written | `max(kanchi_ingest_oldest_wait_seconds) > 60` |
| Events are dropped | `increase(kanchi_ingest_events_dropped_total[10m]) > 0` |
| No process ingests, or two do | `sum(kanchi_ingest_leader) != 1` |

Use `max` and `sum` over all Kanchi processes, because a standby reports `kanchi_broker_connected` 0. A monitor that reads JSON can also check that `status` is `healthy`.

`GET /api/health/details` adds the Python version, the platform, the masked broker and database URLs, and an `ingest` section with the queue depth, the lag, the events written and dropped, and the reason when Kanchi falls behind. It needs a sign-in when authentication is on.

## Several Kanchi processes

On PostgreSQL and MySQL, only one process reads events: the process that holds a database lock. The log shows which one:

```
This process holds the ingest lock and consumes broker events
```

```
Another Kanchi process holds the ingest lock (postgresql): this one serves the API without consuming events, and takes over if that one stops
```

A process without the lock is a standby. It checks the lock every 15 seconds and takes over when the other process stops.

A standby serves the API and the stored data, but:

- It sends no live updates to the browsers that connect to it.
- It does not know the workers, the queue depth or the stuck tasks.
- Its `/api/health` reports `degraded`.

So a load balancer that sends browsers to a standby gives them a UI without live data. Run one process, and use a standby only to take over. On SQLite, there is no lock: run one process only.

The scheduled [retention](/docs/retention/) cleanups also run only on the process that ingests, so a standby never runs the same cleanup at the same time.

## Stop Kanchi cleanly

When Kanchi gets SIGTERM, it stops in this order:

1. It stops reading from the broker.
2. It writes the events that are in the queue in memory. It tries for up to 10 seconds.
3. It releases the lock, finishes the running workflow, and closes the WebSocket connections.

The log shows:

```
Ingest stopped in 4.3s
Shutdown finished in 4.5s
```

If events are left, the log shows `Ingest stopped with ... events not written`, and Kanchi counts them in `kanchi_ingest_events_dropped_total{reason="shutdown"}`. Give the container at least 30 seconds to stop. Kubernetes gives 30 seconds by default.

## Metrics

[Metrics](/docs/metrics/) lists the `kanchi_ingest_` metrics. The most useful:

| Metric | Watch for |
| --- | --- |
| `kanchi_broker_connected` | `0` while the receiver connects or reconnects, when the broker is down, and on a standby. The same rule as `broker_connected` in `/api/health`. |
| `kanchi_ingest_oldest_wait_seconds` | How long the oldest event in the queue in memory has waited to be written. It grows also while nothing is written. Above `KANCHI_HEALTH_MAX_LAG_SECONDS`, `/api/health` reports `degraded`. |
| `kanchi_ingest_lag_seconds` | The age of the oldest event in the last batch. A value that grows means that Kanchi falls behind. |
| `kanchi_ingest_events_dropped_total` | Any increase. `reason` tells you why. |
| `kanchi_ingest_receiver_blocked` | `1` while the receiver waits for room |
| `kanchi_ingest_leader` | `1` on the process that reads events. The sum over all processes must be 1. |
