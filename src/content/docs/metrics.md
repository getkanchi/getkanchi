---
title: Metrics
description: The Prometheus endpoint of Kanchi, each metric with its labels, and how to scrape it.
group: Run
order: 8
---

Kanchi gives Prometheus metrics about the task and worker events that it receives. This page lists each metric and its limits.

## The endpoint

```
curl http://localhost:8765/metrics
```

The endpoint is at `/metrics` on the port of Kanchi. With `KANCHI_ROOT_PATH=/kanchi`, it is at `/kanchi/metrics`.

The endpoint has no authentication, also when `AUTH_ENABLED=true`. The metrics contain task names and worker host names. Limit access to it in your network or proxy.

## Scrape configuration

```yaml
scrape_configs:
  - job_name: kanchi
    metrics_path: /metrics
    static_configs:
      - targets: ["kanchi:8765"]
```

## Metrics

| Metric | Type | Labels |
| --- | --- | --- |
| `kanchi_task_events_total` | Counter | `task_name`, `event_type`, `worker` |
| `kanchi_task_execution_duration_seconds` | Histogram | `task_name`, `worker` |
| `kanchi_task_queue_wait_seconds` | Gauge | `task_name`, `worker` |
| `kanchi_worker_prefetch_count` | Gauge | `task_name`, `worker` |
| `kanchi_worker_status` | Gauge | `worker` |
| `kanchi_worker_active_tasks` | Gauge | `worker` |

**`kanchi_task_events_total`** counts each task event that Kanchi receives. `event_type` is the Celery event name, for example `task-failed`. Use it for rates, for example failures per minute:

```
sum by (task_name) (rate(kanchi_task_events_total{event_type="task-failed"}[5m]))
```

**`kanchi_task_execution_duration_seconds`** records the run time of each task that succeeds, fails, is revoked or is retried. Kanchi uses the run time that Celery reports. Without it, Kanchi uses the time between `task-started` and the last event. The buckets are the Prometheus defaults, from 5 milliseconds to 10 seconds. A longer task counts only in the `+Inf` bucket.

**`kanchi_task_queue_wait_seconds`** is the time between `task-received` and `task-started` for the last task of a name on a worker. It holds one value, not a distribution.

**`kanchi_worker_prefetch_count`** is meant to count the tasks that a worker received but did not start. In 2.1.0, Kanchi lowers the count twice for each task, so the value is too low. Do not use it.

**`kanchi_worker_status`** is `1` after a `worker-online` event or a heartbeat, and `0` after a `worker-offline` event. A worker that crashes sends no offline event, so its value stays `1`. When Kanchi marks a worker offline after missed heartbeats, the value does not change. Kanchi has no metric for missed heartbeats. Do not use this metric alone to detect a crashed worker.

**`kanchi_worker_active_tasks`** is the number of tasks that a worker runs. Kanchi takes it from each heartbeat, and changes it on `task-started` and at the end of a task.

The client library also exports the default metrics of the Python process, such as `process_cpu_seconds_total`.

## Limits

- Kanchi keeps the metrics in memory. They start at zero when Kanchi restarts.
- Each task name and each worker host name makes new series. Workers with random host names, such as pods, make many series.
- Kanchi has no metric for the number of messages in a queue.
- Kanchi counts only the events that it receives. Events from the time when Kanchi was stopped are missing.
- Scrape one Kanchi for each broker. Two instances count each event twice in total.
