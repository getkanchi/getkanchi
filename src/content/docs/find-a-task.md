---
title: Find a task
description: Use the task table, live mode, search, filters and time ranges to find a Celery task, then read its task page.
group: Use
order: 2
---

The dashboard lists each task that Kanchi has seen. This page shows how to find one task and how to read its task page.

## The dashboard

The dashboard is at `/ui`. From the top, it shows:

1. The workers. [Workers and orphans](/docs/workers-and-orphans/) tells you more.
2. **Failed tasks**. [Fix a failed task](/docs/fix-a-failed-task/) tells you more.
3. **Orphaned tasks**. This card shows only when there are orphaned tasks.
4. The task table.

The top bar has links to **Dashboard**, **Tasks** and **Workflows**. It also has the environment selector and your user menu.

## The task table

The table has one row for each task. A row shows the latest state of the task.

| Column | Value |
| --- | --- |
| Task Name | The Celery task name |
| Status | The state of the task |
| Time | When Kanchi received the latest event of the task |
| Runtime | The run time that Celery reports |
| Worker | The host name of the worker |

Click a row to open it. The open row shows the task ID, the queue, the arguments, the result, the traceback and the progress. It also has **Open** and **Rerun**.

The states:

| State | Celery event |
| --- | --- |
| PENDING | `task-sent`. Kanchi gets it only when the sending app sets `task_send_sent_event = True`. |
| RECEIVED | `task-received`. A worker took the task from the queue. |
| RUNNING | `task-started` |
| SUCCESS | `task-succeeded` |
| FAILED | `task-failed` |
| RETRY | `task-retried`. Celery retries the task with the same task ID. |
| REVOKED | `task-revoked` |
| ORPHANED | The worker went offline before the task finished. |

Time is the time when Kanchi received the event. It is not the clock of the worker.

## Live mode

Live mode is on when you open the dashboard. The **Live** badge shows at the top right of the table. New tasks appear at the top of the first page. Rows update when their state changes.

- To stop live mode, click **Live**. The badge changes to **Start Live Mode**. The table then shows a fixed list that you can page through.
- To start live mode again, click **Start Live Mode**. The table goes to the first page.

When you select a time range, live mode stops. When you open a link that has a page number or a time range, live mode is off.

## Search

Type text in the search box. Kanchi finds the tasks where one of these values contains the text:

- the task name
- the task ID
- the host name of the worker
- the Celery event name, for example `task-failed`
- the positional arguments
- the keyword arguments

The search ignores upper and lower case. It does not look in the result, the exception or the traceback.

The search reads the arguments as stored text. For example, `order-1234` finds a task with the keyword arguments `{"order_id": "order-1234"}`.

## Filters

A filter has the form `field:value` or `field:operator:value`. Type it in the search box and press Enter. Kanchi shows the filter as a chip. You can also click **Add filter** and use the form.

| Field | Compares with |
| --- | --- |
| `state` | The state of the task |
| `worker` | The host name of the worker |
| `task` | The task name |
| `queue` | The routing key of the task |
| `id` | The task ID |

| Operator | Meaning |
| --- | --- |
| `is` | Equal. This is the default when you write `field:value`. |
| `not` | Not equal |
| `in` | Equal to one value in a comma-separated list |
| `not_in` | Not equal to any value in a comma-separated list |
| `contains` | Contains the text. Upper and lower case do not matter. |
| `starts` | Starts with the text. Upper and lower case do not matter. |

The `state` field accepts `is`, `not`, `in` and `not_in`.

Examples:

```
state:failed
state:in:failed,revoked
task:contains:email
worker:starts:celery@prod
id:contains:3f2a9c
```

A task must match all filters and the search text. To remove the last filter, press Backspace in the empty search box.

In 2.1.0, `state:orphaned` finds no tasks. Use the **Orphaned tasks** card to find orphaned tasks.

Without `task-sent` events, the routing key of most tasks is `default`. Then the `queue` filter does not help.

## Time range

1. Click **Select time range**.
2. Select the first day and the last day in the calendar.
3. Set the start time and the end time.
4. Click **Apply**.

The table then shows the tasks whose latest event is in the range. To remove the range, click the small x next to it.

## Share a view

The address of the dashboard keeps the search, the filters, the sort order, the page, the page size, the time range and the environment. Copy the address to share the view.

## The task page

To open the task page, click **Open** in a row. You can also go to `/ui/tasks/<task ID>`.

The page has these buttons:

- **Back to Dashboard**
- **Copy URL** copies the address of the page.
- **Rerun** opens the rerun review. [Fix a failed task](/docs/fix-a-failed-task/) tells you more.

The page has three tabs.

**Overview** shows:

- **Progress**, when the task sends progress. [Report progress](/docs/report-progress/) tells you more.
- **Task Information**: state, worker, queue, exchange, time, runtime, retries, ETA and expiry.
- **Error Details**: the exception and the traceback.
- **Retry Information**, when a workflow retried the task.
- **Rerun Lineage**, when the task is a rerun or has reruns.
- **Orphan Information**, when the task is orphaned.
- **Related Tasks**: links to the root task and the parent task.

**Timeline** shows each event that Kanchi stored for the task, in order.

**Data** shows the positional arguments, the keyword arguments, the result and the raw task data. For a rerun, it also shows the inputs that Kanchi submitted.

Celery shortens long arguments and results in its events. By default, it keeps 1024 characters. When Kanchi detects a cut, the page shows "Arguments truncated before reaching Kanchi". [Fix a failed task](/docs/fix-a-failed-task/) tells you how to keep the full values.

## The Tasks page

**Tasks** in the top bar opens the **Task Registry**. It shows each task name that Kanchi has seen, with counts and average times. Click a task name to give it a display name, a description and tags. Use **Filter by Tag** to show only some tasks.

## What Kanchi cannot show

- Tasks that ran before Kanchi started.
- Events that the broker sent while Kanchi was stopped or disconnected. A task that finished in that time stays RUNNING in Kanchi.
- Tasks that wait in a queue but that no worker has received, unless the sending app sends `task-sent` events. Kanchi does not read queue lengths from the broker.
