---
title: Retention
description: Set how long Kanchi keeps task history, issues and other data, preview a cleanup, run it, and schedule it.
group: Run
order: 8
---

Kanchi keeps all data until a cleanup deletes it. By default, no cleanup runs. This page shows what a cleanup deletes, how to preview it, and how to schedule it.

## Open the settings

1. Click **Settings** in the sidebar.
2. Go to **Data retention**.

## Retention windows

| Setting | Default | What it keeps |
| --- | --- | --- |
| Successful task history | 14 days | Tasks whose latest state is SUCCESS |
| Failed task history | 30 days | All other tasks: failed, retried, revoked, orphaned, and tasks that never finished. Also the activity log and issues. |
| Operational logs | 30 days | Worker events and workflow runs |

Each value is from 1 to 3650 days. Click **Save retention settings** to keep your changes.

The window starts at the latest event of a task. For a task older than its window, the cleanup deletes:

- all events of the task
- the latest state of the task
- its progress updates and its steps

The cleanup also deletes:

- entries of the activity log when their original task and their rerun task are both gone
- the record that a failure belongs to an issue, when the task of the failure is gone
- issues without a stored failure whose last failure is older than the failed task history window. Ignored issues stay.

An issue keeps its count of all failures, also of failures that the cleanup deleted. When a resolved issue fails again after the cleanup deleted it, the failure makes a new issue.

## Settings without a field

Two windows have no field in the app:

| Setting key | Default | What it keeps |
| --- | --- | --- |
| `data_retention.task_daily_stats_days` | 365 days | The daily statistics of each task name |
| `data_retention.inactive_sessions_days` | 30 days | Browser sessions that were not used |

To change one, call the API. Add `-H "Authorization: Bearer <token>"` when authentication is on.

```
curl -X PUT http://localhost:8765/api/config/settings/data_retention.task_daily_stats_days \
  -H 'Content-Type: application/json' \
  -d '{"value": 90}'
```

## What a cleanup does not delete

- workflows, Slack webhooks and webhook endpoints
- environments
- users
- the names, descriptions and tags on the **Task types** page
- issues that still have a stored failure, and ignored issues
- the resolved marks, the retry links and the rerun links of tasks

## Preview and run a cleanup

1. Save the retention settings. Kanchi does not preview unsaved changes.
2. Click **Preview cleanup**. Kanchi counts the rows that a cleanup would delete, for each kind of data. It deletes nothing.
3. Click **Run cleanup now**.
4. Read the message, then click **Run cleanup**.

A cleanup deletes rows permanently. Only one cleanup runs at a time in a Kanchi process. A second request gets the message "Retention cleanup is already running".

## Schedule a cleanup

1. Select **Automatic cleanup**.
2. Select the **Schedule**: **Hourly**, **Daily**, **Weekly** or **Monthly**.
3. Set the time:
   - Hourly: the **Minute**.
   - Daily: the **Hour** and the **Minute**.
   - Weekly: the **Weekday**, the **Hour** and the **Minute**.
   - Monthly: the **Day of month**, the **Hour** and the **Minute**. A day after the end of a month runs on the last day of that month.
4. Click **Save retention settings**.

The times are UTC. Kanchi checks the schedule every 60 seconds. **Last automatic cleanup** shows the result of the last scheduled run.

## Load during a cleanup

A cleanup deletes rows in steps of 5,000 and commits each step. New events are written between the steps, so ingest continues during a large cleanup. A cleanup that deletes millions of rows still adds load to the database.

- Turn on automatic cleanup soon after you install Kanchi.
- Run it daily, so that each run deletes a small amount.
- Select a time with few tasks.

Only the Kanchi process that ingests events runs scheduled cleanups. A standby process on PostgreSQL or MySQL skips them, so two processes never start the same cleanup. **Run cleanup now** runs on the process that you reach.
