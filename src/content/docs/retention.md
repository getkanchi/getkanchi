---
title: Retention
description: Set how long Kanchi keeps task history and other data, preview a cleanup, run it, and schedule it.
group: Run
order: 8
---

Kanchi keeps all data until a cleanup removes it. By default, no cleanup runs. This page shows what a cleanup removes, how to preview it, and how to schedule it.

## Open the settings

1. Click **Settings** in the sidebar.
2. Go to **History**.

## Retention windows

| Field | Default | What it keeps |
| --- | --- | --- |
| Successful runs | 14 days | Tasks whose latest state is SUCCESS, with their events, progress and steps |
| Failed runs | 30 days | All other tasks: failed, retried, revoked, orphaned, and tasks that never finished. Also the records of reruns and bulk resolves. |
| Worker events and workflow runs | 30 days | Worker events, and each run of a workflow |

Each value is from 1 to 3650 days. When you change a value, **Not saved yet.** shows with **Undo changes** and **Save**. Click **Save** to keep your changes.

The window starts at the latest event of a task. For a task older than its window, the cleanup removes:

- all events of the task
- the latest state of the task
- its progress updates and its steps

The cleanup also removes the records of reruns and bulk resolves when their original task and their rerun task are both gone.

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

## What a cleanup does not remove

- workflows and Slack webhooks
- environments
- users
- the names, descriptions and tags of task types
- the resolved marks, the retry links and the rerun links of tasks

## Preview and run a cleanup

1. Save your changes. With unsaved changes, **Clean up now** says "Save your changes first: a cleanup uses the saved windows."
2. Next to **Clean up now**, click **Preview cleanup**. Kanchi counts the rows that a cleanup would remove and removes nothing. It shows "A cleanup now would remove N rows." and a table with **What**, **Older than** and **Rows** for each kind of data, or "Nothing is old enough to remove."
3. Click **Remove N rows**. No dialog asks again.

Removed rows cannot be brought back. A few more rows may have aged out since the count, so the cleanup can remove a few more than it counted. **Count again** counts once more.

Only one cleanup runs at a time in a Kanchi process. A second request gets the message "Retention cleanup is already running".

## Schedule a cleanup

1. Turn on **Clean up automatically**.
2. In **When**, select how often: every **hour**, **day**, **week** or **month**.
3. Set the time:
   - every hour: the minute
   - every day: the hour and the minute
   - every week: the weekday, the hour and the minute
   - every month: the day, the hour and the minute. A day after the end of a month runs on the last day of that month.
4. Click **Save**.

The times are UTC. When your browser is in another time zone, Kanchi also shows the time there. Kanchi checks the schedule every 60 seconds.

The help text of **Clean up automatically** says what the last cleanup removed and when. When the last automatic cleanup failed, the top of the Settings page says "The last automatic cleanup failed", with the error and a **Preview a cleanup** button.

## Load during a cleanup

A cleanup removes rows in steps of 5,000 and commits each step. New events are written between the steps, so ingest continues during a large cleanup. A cleanup that removes millions of rows still adds load to the database.

- Turn on automatic cleanup soon after you install Kanchi.
- Run it daily, so that each run removes a small amount.
- Select a time with few tasks.

Only the Kanchi process that ingests events runs scheduled cleanups. A standby process on PostgreSQL or MySQL skips them, so two processes never start the same cleanup. **Clean up now** runs on the process that you reach.
