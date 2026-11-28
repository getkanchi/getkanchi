---
title: Metrics
description: The Prometheus endpoint of Kanchi, each metric with its labels, how to protect it, and how to scrape it.
group: Run
order: 9
---

Kanchi gives Prometheus metrics about tasks, workers, queues, stuck tasks, issues, its own ingest and its WebSocket. This page lists each metric and its limits.

## The endpoint

```
curl http://localhost:8765/metrics
```

The endpoint is at `/metrics` on the port of Kanchi. With `KANCHI_ROOT_PATH=/kanchi`, it is at `/kanchi/metrics`.

By default, the endpoint has no authentication, also when `AUTH_ENABLED=true`. The metrics contain task names, worker host names and queue names. To protect them, set `METRICS_AUTH_TOKEN`. Then each request must send `Authorization: Bearer <token>`. A request without it gets HTTP 401.

## Scrape configuration

```yaml
scrape_configs:
  - job_name: kanchi
    metrics_path: /metrics
    authorization:
      credentials: the-value-of-METRICS_AUTH_TOKEN
    static_configs:
      - targets: ["kanchi:8765"]
```

Leave out `authorization` when `METRICS_AUTH_TOKEN` is not set.

## Tasks and workers

| Metric | Type | Labels |
| --- | --- | --- |
| `kanchi_task_events_total` | Counter | `task_name`, `event_type`, `worker` |
| `kanchi_task_execution_duration_seconds` | Histogram | `task_name` |
| `kanchi_task_queue_wait_seconds` | Gauge | `task_name`, `worker` |
| `kanchi_worker_prefetch_count` | Gauge | `task_name`, `worker` |
| `kanchi_worker_status` | Gauge | `worker` |
| `kanchi_worker_active_tasks` | Gauge | `worker` |

**`kanchi_task_events_total`** counts each task event that Kanchi receives. `event_type` is the Celery event name, for example `task-failed`. Use it for rates, for example failures per minute:

```
sum by (task_name) (rate(kanchi_task_events_total{event_type="task-failed"}[5m]))
```

**`kanchi_task_execution_duration_seconds`** records the run time of each task that succeeds, fails, is revoked or is retried. Kanchi uses the run time that Celery reports. Without it, Kanchi uses the time between `task-started` and the last event. The buckets are the Prometheus defaults, from 5 milliseconds to 10 seconds. A longer task counts only in the `+Inf` bucket. The histogram has no `worker` label, so that workers with changing host names do not make new series.

**`kanchi_task_queue_wait_seconds`** is the time between `task-received` and `task-started` for the last task of a name on a worker. It holds one value, not a distribution.

**`kanchi_worker_prefetch_count`** is the number of tasks that a worker received and did not start.

**`kanchi_worker_status`** is `1` after a `worker-online` event or a heartbeat. It is `0` after a `worker-offline` event, and also when Kanchi marks a worker offline after 30 seconds without a heartbeat.

**`kanchi_worker_active_tasks`** is the number of tasks that a worker runs. Kanchi takes it from each heartbeat, and changes it on `task-started` and at the end of a task.

One hour after a worker went offline, Kanchi removes its series.

## Ingest

| Metric | Type | Labels | Value |
| --- | --- | --- | --- |
| `kanchi_ingest_queue_depth` | Gauge | | Events received and not yet written |
| `kanchi_ingest_queue_capacity` | Gauge | | The size of the queue in memory |
| `kanchi_ingest_batch_size` | Histogram | | Events written in each transaction |
| `kanchi_ingest_commit_duration_seconds` | Histogram | | The time to write and commit one batch |
| `kanchi_ingest_lag_seconds` | Gauge | | At the last commit: now minus the time of the oldest event in the batch |
| `kanchi_ingest_event_lag_seconds` | Histogram | | The same, for each batch |
| `kanchi_ingest_events_written_total` | Counter | | Events written |
| `kanchi_ingest_events_dropped_total` | Counter | `reason` | Events received and never written. `reason` is `queue_full`, `write_error`, `shutdown` or `invalid`. |
| `kanchi_ingest_duplicate_events_total` | Counter | | Task events delivered twice and written once |
| `kanchi_ingest_clock_fallback_total` | Counter | `reason` | Events that got Kanchi's receive time. `reason` is `missing`, `ahead` or `behind`. |
| `kanchi_ingest_receiver_reconnects_total` | Counter | | Reconnects to the broker |
| `kanchi_ingest_receiver_blocked` | Gauge | | `1` while the receiver waits for room in the queue |
| `kanchi_ingest_leader` | Gauge | | `1` on the process that holds the ingest lock and reads events |
| `kanchi_ingest_oldest_wait_seconds` | Gauge | | How long the oldest event in the queue in memory has waited to be written. `0` when the queue is empty. Unlike `kanchi_ingest_lag_seconds`, it grows while nothing is written. |
| `kanchi_broker_connected` | Gauge | | `1` while the receiver of this process runs and is attached to the broker, the rule that `/api/health` uses. `0` while it connects or reconnects, when the broker is down, and on a process without the ingest lock. |

[Ingest and health](/docs/ingest/) tells you what these mean, and which alerts to set instead of a readiness probe.

## Queues and stuck tasks

| Metric | Type | Labels | Value |
| --- | --- | --- | --- |
| `kanchi_queue_messages` | Gauge | `queue` | Messages that wait. Redis: all priority lists. RabbitMQ: ready messages. |
| `kanchi_queue_unacked_messages` | Gauge | `queue` | Redis only: messages that a worker holds and has not acknowledged |
| `kanchi_queue_consumers` | Gauge | `queue` | RabbitMQ: the broker's count. Redis: online workers that consume the queue. |
| `kanchi_queue_oldest_message_age_seconds` | Gauge | `queue` | Redis only: the age of the oldest waiting message, when Kanchi saw it sent |
| `kanchi_queue_series_dropped` | Gauge | | Known queues without series, because of `KANCHI_QUEUE_METRICS_MAX_SERIES` |
| `kanchi_queue_depth_available` | Gauge | | `1` while this process reads queue depth from the broker |
| `kanchi_queues_needing_attention` | Gauge | | Queues that need attention now: messages wait and no worker consumes them, the backlog grows, a message waited more than 5 minutes, or the broker has no queue of that name. The same verdict as the **Queues** page. |
| `kanchi_stuck_tasks` | Gauge | `reason` | Tasks that are stuck now |
| `kanchi_stuck_tasks_detected_total` | Counter | `reason` | Tasks that became stuck |
| `kanchi_stuck_detection_paused` | Gauge | | `1` while stuck-task detection pauses |

`reason` is `running_too_long`, `received_not_started` or `sent_not_received`. No stuck-task metric has a task label. At most 100 queues get series (`KANCHI_QUEUE_METRICS_MAX_SERIES`). Kanchi gives no series for an unknown value, so a missing series means "not known", not 0.

For example, alert on a queue without consumers:

```
kanchi_queue_messages > 0 and kanchi_queue_consumers == 0
```

Or on any queue that needs attention:

```
max(kanchi_queues_needing_attention) > 0
```

[Queues and stuck tasks](/docs/queues-and-stuck-tasks/) tells you what these mean.

## Issues

| Metric | Type | Labels | Value |
| --- | --- | --- | --- |
| `kanchi_issues` | Gauge | `state`, `kind` | Issues stored. Kanchi counts them in the database at each scrape. |
| `kanchi_issues_new_total` | Counter | `kind` | Issues that a failure made as it arrived |
| `kanchi_issue_regressions_total` | Counter | `kind` | Resolved issues that failed again |

`state` is `open`, `resolved` or `ignored`. `kind` is `failure` or `orphaned`. No label names an issue. The grouping of old failures after an upgrade does not count in `kanchi_issues_new_total`.

## WebSocket

| Metric | Type | Labels | Value |
| --- | --- | --- | --- |
| `kanchi_ws_clients` | Gauge | `protocol` | Connected clients |
| `kanchi_ws_messages_sent_total` | Counter | `protocol` | Messages sent. A protocol 2 frame holds many. |
| `kanchi_ws_frames_sent_total` | Counter | `protocol` | Frames sent |
| `kanchi_ws_messages_coalesced_total` | Counter | | Messages replaced by a newer message about the same task, worker or action, because a client fell behind |
| `kanchi_ws_overflows_total` | Counter | `scope` | Times Kanchi dropped queued messages and told the clients to load again. `scope` is `client` or `server`. |
| `kanchi_ws_slow_clients_closed_total` | Counter | | Clients closed because a send took longer than `WS_SEND_TIMEOUT_SECONDS` |

The client library also exports the default metrics of the Python process, such as `process_cpu_seconds_total`.

## Limits

- Kanchi keeps the metrics in memory. They start at zero when Kanchi restarts. `kanchi_issues` is the exception: it comes from the database.
- Only the process that reads events has task, worker, ingest, queue and stuck-task values. With a standby process, scrape both, and use `kanchi_ingest_leader` to find the one that reads. Each process reports `kanchi_issues`, so do not add it up over processes.
- Each task name and each worker host name in `kanchi_task_events_total` and the worker metrics makes new series. Workers with random host names, such as pods, make many series until Kanchi removes them one hour after they go offline.
- Kanchi counts only the events that it receives. Events from the time when Kanchi was stopped are missing.
