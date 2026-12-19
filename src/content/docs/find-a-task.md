---
title: Find a task
description: Use the task list, live updates, search, filters and time ranges to find a Celery task, then read the run beside the list or on the task page.
group: Use
order: 3
---

The **Tasks** page lists each task that Kanchi has seen, with its latest state. This page shows how to find one task and how to read it.

## The sidebar

The sidebar has these pages:

| Page | Address | Content |
| --- | --- | --- |
| **Dashboard** | `/ui/` | Failed tasks, run time and processed tasks over a time range, the tasks that fail, and the latest tasks |
| **Tasks** | `/ui/runs` | Each task, newest first. **Task types** at `/ui/tasks` lists each task name. |
| **Queues** | `/ui/queues` | The queues and how many messages wait. [Queues](/docs/queues/) |
| **Workflows** | `/ui/workflows` | Automations. [Workflows](/docs/automate/) |
| **Workers** | `/ui/workers` | The workers. [Workers and orphans](/docs/workers-and-orphans/) |
| **Settings** | `/ui/settings/workspace` | Environments, history, Slack webhooks, the connection and the theme |

**Queues** shows a count when messages wait in a queue that no worker consumes. The environment selector is at the top of the sidebar. The bottom of the sidebar shows a connection line when the connection needs a look.

Click **Search**, or press Ctrl+K (⌘K on a Mac), to open the command palette. Type a page name, a task name or a task ID.

## The task list

The list has one row for each task. A row shows the latest state of the task.

| Column | Value |
| --- | --- |
| Status | The state of the task |
| Task | The task name. A rerun from Kanchi shows `rerun` after the name, a retry by a workflow `retry`. |
| Runtime | The run time that Celery reports |
| Worker | The host name of the worker. Empty for a task that no worker has received yet. |
| Time | The time of the latest event of the task |

On a narrow screen, the list hides **Worker**, then **Runtime**.

Use the buttons next to the search box to show **All**, **Failed**, **Retry**, **Running** or **Success**. **Failed** also shows orphaned tasks.

Click a row to open the run. On a wide screen, the run opens next to the list. On a narrow screen, it slides over the page. Press the arrow keys to open the next or the previous row, and Escape to close it. [The run](#the-run) tells you what it shows.

The states:

| State | Celery event |
| --- | --- |
| Pending | `task-sent`. Kanchi gets it only when the sending app sets `task_send_sent_event = True`. |
| Received | `task-received`. A worker took the task from the queue. |
| Running | `task-started` |
| Success | `task-succeeded` |
| Failed | `task-failed` |
| Retry | `task-retried`. Celery retries the task with the same task ID. |
| Revoked | `task-revoked` |
| Orphaned | The worker went offline before the task finished. [Workers and orphans](/docs/workers-and-orphans/) |

### Times

Time is the time in the event, from the clock of the worker or of the sending app. Kanchi keeps the order of events in which Celery reports them. When events arrive late, for example after Kanchi was behind, each event still shows when it happened.

When a clock is more than 5 minutes ahead of Kanchi's clock, or more than one day behind it, Kanchi uses the time when it received the event. `KANCHI_EVENT_CLOCK_SKEW_SECONDS` sets the 5 minutes.

The state of a task follows Celery's order of states, not the order of arrival. A `task-started` event that arrives after `task-succeeded` does not make the task Running again.

## Live updates

The list follows new events when you open the page. New tasks appear at the top of the first page. Rows update when their state changes.

- While the pointer or the keyboard focus is in the list, new rows wait, so the row that you read does not move. A button shows how many wait, for example **3 new tasks**. Click it to show them.
- To stop the updates, click **Pause** at the top right. The list then shows a fixed list that you can page through. When new tasks arrive, a button such as **12 new, refresh** loads them.
- To follow new events again, click **Resume**. The list goes to the first page.
- When the connection to Kanchi drops, the button shows **Live paused: reconnecting**. The list loads again when the connection is back.

When you select a time range, the updates stop. When you open a link that has a page number or a time range, the list is paused.

## Search

Type text in the box **Filter by name, worker or ID**. Kanchi finds the tasks where one of these values contains the text:

- the task name
- the task ID
- the host name of the worker
- the Celery event name, for example `task-failed`
- the positional arguments
- the keyword arguments

The search ignores upper and lower case. It does not look in the result, the exception or the traceback.

The search reads the arguments as stored text. For example, `order-1234` finds a task with the keyword arguments `{"order_id": "order-1234"}`.

## Filters

A filter has the form `field:value` or `field:operator:value`. Type it in the search box and press Enter. Kanchi shows the filter as a token in the box. You can also click **Add filter** and use the form. Click a token to change it.

| Field | Compares with |
| --- | --- |
| `state` | The state of the task |
| `worker` | The host name of the worker |
| `task` | The task name |
| `queue` | The routing key of the task. It is the queue name unless your Celery routes change it. |
| `id` | The task ID |

| Operator | Meaning |
| --- | --- |
| `is` | Equal. This is the default when you write `field:value`. |
| `not` | Not equal |
| `in` | Equal to one value in a comma-separated list |
| `not_in` | Not equal to any value in a comma-separated list |
| `contains` | Contains the text. Upper and lower case do not matter. |
| `starts` | Starts with the text. Upper and lower case do not matter. |

Rules:

- `is`, `not`, `in` and `not_in` compare exactly, with upper and lower case.
- The `state` field ignores upper and lower case, and accepts `is`, `not`, `in` and `not_in`.
- A task without the field, for example a task without a worker, matches no filter on that field. This includes `not`.

Examples:

```
state:failed
state:in:failed,orphaned
task:contains:email
worker:starts:celery@prod
id:contains:3f2a9c
```

A task must match all filters, the search text and the time range. To remove the last filter, press Backspace in the empty search box.

Celery reports the routing key only in `task-sent` events. For a task without one, Kanchi stores the routing key `default`, so `queue:default` finds these tasks.

## Time range

1. Click **Select time range**.
2. Select the first day and the last day in the calendar.
3. Set the start time and the end time.
4. Click **Apply**.

The list then shows the tasks whose latest event is in the range. To remove the range, click the small x next to it.

## Share a view

The address of the page keeps the search, the filters, the sort order, the page, the page size, the time range, the environment and the open run. Copy the address to share the view.

Kanchi keeps the environment for your browser session, not for each tab. A link that names an environment switches your session to it. [Environments](/docs/environments/) tells you more.

Links to the dashboard of Kanchi 2.1 with a search, filters or a page, such as `/ui/?search=...`, open the **Tasks** page with the same view.

## The run

The run shows the same content next to the list and on the task page.

At the top:

- the state, the task name, the time and the worker
- the task ID. Click it to copy it.
- for a task that failed, or was orphaned, more than once in the last 6 hours, the error and a line such as **One of 12 failures since 13:25**. Click it to list these failures.
- **Rerun** and **Edit and rerun**, and **Resolve** for a failed or orphaned task. [Fix a failed task](/docs/fix-a-failed-task/) tells you more.
- what happened already: the latest rerun, for example "Rerun at 14:02:11 by you, with 1 changed value, worked. Changes · Open", the run that this run reran, and who resolved the task and when, with **Undo**

Then these sections, when they apply:

- **Traceback**, for a failed task. Kanchi shows the error, the frames of your own code first, and the line that raised it. Click **Show N library frames** to see the frames of libraries. When the task failed more than once, the traceback is folded. Click **Traceback** to open it.
- **Orphaned**, for an orphaned task: which worker went offline and when Kanchi marked the task.
- **Arguments**: the positional arguments and the keyword arguments, as a tree. **Copy as JSON** copies them.
- **Result**, for a task that returned a value.
- **Progress**, for a task that sends progress. [Report progress](/docs/report-progress/) tells you more.
- **Timeline**, or **Attempts** for a task that Celery retried: how long the task waited and how long each attempt ran.
- **Every run of this task**: the module, the queue, and the **Usual runtime**: the time that 95 of 100 runs stayed under, over the runs that succeeded in the last 7 days. Kanchi shows it after 5 such runs.

Celery shortens long arguments in its events. By default, it keeps 1024 characters. When Kanchi detects a cut, a line under the arguments says so. [Fix a failed task](/docs/fix-a-failed-task/) tells you how to keep the full values.

## The task page

The task page shows the same run on a page of its own, at `/ui/tasks/<task ID>`. Kanchi links to it from **Recent tasks** on the **Dashboard**, from workflow runs, from the **Workers** page and from `{{task_url}}` in Slack messages. The run beside the list has an address of its own too, `/ui/runs?task=<task ID>`, which you can share.

The back link **Tasks** goes to the task list.

## The task types

Click **Task types** at the top of the **Tasks** page. The page shows each task name that Kanchi has seen: its runs in the last 24 hours as bars, how many ran and failed, the average run time, and when Kanchi last saw it.

Type in **Filter by name or description** to find a task type. Use **Tags** to show only task types with the tags that you choose.

Click a task type to see its last 24 hours and 7 days and its recent failures. Click **Edit** to give it a display name, a description and tags.

## What Kanchi cannot show

- Tasks that ran before Kanchi started.
- Events that the broker sent while Kanchi was stopped or disconnected. A task that finished in that time stays Running in Kanchi.
- Tasks that wait in a queue but that no worker has received, unless the sending app sends `task-sent` events. The **Queues** page shows how many messages wait, but not which tasks they are.
- How a task ended when Celery sent no final event, for example after Celery's `Ignore`. The task stays Running.
