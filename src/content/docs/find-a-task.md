---
title: Find a task
description: Use the Executions table, live mode, search, filters and time ranges to find a Celery task, then read its task page and copy it for an AI assistant.
group: Use
order: 3
---

The **Executions** page lists each task that Kanchi has seen, with its latest state. This page shows how to find one task and how to read its task page.

## The sidebar

The sidebar has these pages:

| Page | Address | Content |
| --- | --- | --- |
| **Issues** | `/ui/` | Failures grouped by cause. [Issues](/docs/issues/) |
| **Executions** | `/ui/executions` | Each task, newest first |
| **Stuck tasks** | `/ui/stuck` | Tasks that do not move on. [Queues and stuck tasks](/docs/queues-and-stuck-tasks/) |
| **Workers** | `/ui/workers` | The workers. [Workers and orphans](/docs/workers-and-orphans/) |
| **Queues** | `/ui/queues` | The queues and their depth. [Queues and stuck tasks](/docs/queues-and-stuck-tasks/) |
| **Task types** | `/ui/tasks` | Each task name, with its statistics |
| **Workflows** | `/ui/workflows` | Automations. [Workflows](/docs/automate/) |
| **Settings** | `/ui/settings/workspace` | Theme, retention and Slack webhooks |

**Issues**, **Stuck tasks** and **Queues** show a count when something needs attention. The environment selector is at the top of the sidebar. The connection status is at the bottom.

Press Ctrl+K, or ⌘K on a Mac, to open the command palette. Type a page name or a task ID.

## The Executions table

The table has one row for each task. A row shows the latest state of the task.

| Column | Value |
| --- | --- |
| Task Name | The Celery task name |
| Status | The state of the task |
| Error | The exception of a failed task |
| Time | The time of the latest event of the task |
| Runtime | The run time that Celery reports |
| Worker | The host name of the worker. Empty for a task that no worker has received yet. |

Click a row to open it. The open row shows the task ID, the queue, the arguments, the result, the traceback and the progress. It also has **Open** and **Rerun**. **Open** opens the task page.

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
| ENDED | The task started, and then its worker reported that it ran no task, but Celery sent no final event. A task that raises Celery's `Ignore` ends like this. Kanchi sets this state when it looks for stuck tasks. A later event of the task replaces it. |

A `task-sent` event comes from the app that sends the task, not from a worker. Kanchi keeps the sender apart: the event has no worker host name, and the **History** of the task page shows "from" and the name of the sender.

### Times

Time is the time in the event, from the clock of the worker or of the sending app. Kanchi keeps the order of events in which Celery reports them. When events arrive late, for example after Kanchi was behind, each event still shows when it happened.

When a clock is more than 5 minutes ahead of Kanchi's clock, or more than one day behind it, Kanchi uses the time when it received the event. `KANCHI_EVENT_CLOCK_SKEW_SECONDS` sets the 5 minutes.

The state of a task follows Celery's order of states, not the order of arrival. A `task-started` event that arrives after `task-succeeded` does not make the task RUNNING again.

## Live mode

Live mode is on when you open the page. The **Live** badge shows at the top right of the table. New tasks appear at the top of the first page. Rows update when their state changes.

- To stop live mode, click **Live**. The badge changes to **Start Live Mode**. The table then shows a fixed list that you can page through.
- To start live mode again, click **Start Live Mode**. The table goes to the first page.
- When the connection to Kanchi drops, the badge shows **Live paused: reconnecting**. The table loads again when the connection is back.

When you select a time range, live mode stops. When you open a link that has a page number or a time range, live mode is off.

## Search

Type text in the search box. Kanchi finds the tasks where one of these values contains the text:

- the task name
- the task ID
- the host name of the worker
- the Celery event name, for example `task-failed`
- the positional arguments
- the keyword arguments

The search ignores upper and lower case. It does not look in the result, the exception or the traceback. To search exceptions, use the search on the **Issues** page.

The search reads the arguments as stored text. For example, `order-1234` finds a task with the keyword arguments `{"order_id": "order-1234"}`.

## Filters

A filter has the form `field:value` or `field:operator:value`. Type it in the search box and press Enter. Kanchi shows the filter as a chip. You can also click **Add filter** and use the form.

| Field | Compares with |
| --- | --- |
| `state` | The state of the task |
| `worker` | The host name of the worker |
| `task` | The task name |
| `queue` | The queue of the task, or its routing key when Kanchi does not know the queue |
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

Without `task-sent` events, Kanchi does not know the queue or the routing key of most tasks. It stores them as unknown, not as `default`, and a filter on `queue` does not match these tasks.

## Time range

1. Click **Select time range**.
2. Select the first day and the last day in the calendar.
3. Set the start time and the end time.
4. Click **Apply**.

The table then shows the tasks whose latest event is in the range. To remove the range, click the small x next to it.

## Share a view

The address of the page keeps the search, the filters, the sort order, the page, the page size, the time range and the environment. Copy the address to share the view. Each browser tab keeps its own view.

Links to the dashboard of Kanchi 2.1, such as `/ui/?search=...`, open the **Executions** page with the same view.

## The task page

To open the task page, click **Open** in a row, or click a failure on an issue page. You can also go to `/ui/tasks/<task ID>`.

The top of the page shows the task name, its state, the time, the worker, the queue and the run time. The back link goes to **Issues** or **Executions**, the page that you came from. The page has these buttons:

- **Rerun** opens the rerun review. [Fix a failed task](/docs/fix-a-failed-task/) tells you more.
- **Resolve** or **Unresolve** marks the task as dealt with, or removes the mark.
- **Copy for AI** copies a summary of the failure. See below.
- **Copy ID** copies the task ID.
- **Copy link** copies the address of the page.

For a failed task, the page starts with the failure: the exception type, the message, and the line in your code that raised it. **See every failure like this in its issue** opens the issue of the failure.

The page then has these sections:

- **Traceback**. Kanchi folds the frames of libraries and of Celery. Click **Show all frames** to see them. Click **Show text as received** to see the traceback as Celery sent it. **Copy traceback** copies it. When the exception has a cause, a line shows the earlier exceptions.
- **Progress**, when the task sends progress. [Report progress](/docs/report-progress/) tells you more.
- **Result**, for a task that succeeded.
- **Input**: the positional arguments and the keyword arguments. For a rerun, also the arguments that Kanchi sent.
- **History**: the chain of retries and reruns that the task belongs to, then each event of the task with the time between them. For example, it shows how long the task waited in the queue and how long it ran.
- **Everything else**: all other fields, and the task as Kanchi stores it.

A panel next to the sections shows the task ID, the worker, the queue, and the times when the task was sent, received, started and finished.

Celery shortens long arguments and results in its events. By default, it keeps 1024 characters. When Kanchi detects a cut, the page shows "Arguments truncated before reaching Kanchi". [Fix a failed task](/docs/fix-a-failed-task/) tells you how to keep the full values.

## Copy for AI

**Copy for AI** puts a text summary of the task on the clipboard: the failure, the traceback, the inputs and the history. Paste it into a coding assistant or send it to a colleague. Kanchi sends the text nowhere.

The dialog shows exactly the text that it copies. By default, Kanchi replaces these values with `<redacted>`:

- Values whose key looks like a credential or a contact detail, for example `password`, `token`, `secret`, `apiKey`, `authorization`, `cookie`, `email` or `phone`.
- Text that looks like an e-mail address, a bearer token, a JWT, a well-known API key or a password in a URL.
- The text of values that Kanchi could not read.

The dialog lists each value that it replaced. Select a value to include it. **Shorten long values and collections** is on by default.

The redaction finds common patterns only. Read the text before you send it to somebody.

## The Task types page

**Task types** in the sidebar opens the page of that name. It shows each task name that Kanchi has seen, with counts and average times. Click a task name to give it a display name, a description and tags. Use **Filter by Tag** to show only some tasks.

## What Kanchi cannot show

- Tasks that ran before Kanchi started.
- Events that the broker sent while Kanchi was stopped or disconnected. A task that finished in that time stays RUNNING in Kanchi. [Stuck tasks](/docs/queues-and-stuck-tasks/) shows such tasks after some time.
- Tasks that wait in a queue but that no worker has received, unless the sending app sends `task-sent` events. The **Queues** page shows how many messages wait, but not which tasks they are.
- How a task ended when Celery sent no final event, for example after Celery's `Ignore`. When its worker reports that it is idle, Kanchi shows the task as ENDED, not RUNNING.
