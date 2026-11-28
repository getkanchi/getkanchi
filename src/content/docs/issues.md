---
title: Issues
description: How Kanchi groups failed tasks into issues by their cause, what resolve, ignore and reopen do, when an issue comes back, and how to rerun a whole issue.
group: Use
order: 2
---

An issue is a group of failures with the same cause. Kanchi adds each failed task to an issue when it stores the failure. The **Issues** page is the first page of Kanchi. It shows what fails now, how often, and since when.

## What makes two failures one issue

A failure is a `task-failed` event. Two failures belong to the same issue when all of these are equal:

1. The task name.
2. The exception type, without its module. `GatewayTimeout` and `billing.errors.GatewayTimeout` are the same type.
3. The exception message, after Kanchi replaces its variable parts with placeholders.
4. The culprit: the innermost frame of the traceback that is your own code, as `<folder>/<file> in <function>`.

Kanchi replaces these parts of a message:

| Part | Placeholder |
| --- | --- |
| UUIDs | `<uuid>` |
| Memory addresses, for example `0x7f3a2b1c9d00` | `<addr>` |
| Dates and times | `<time>` |
| E-mail addresses | `<email>` |
| IP addresses | `<ip>` |
| Names of temporary files | `<tmp>` |
| Hexadecimal strings of 8 or more characters | `<hex>` |
| Text in quotes | `<str>` |
| Numbers, also with a unit such as `30s` or `250ms` | `<n>` |

For example, `Gateway timed out after 30s for order 4711` becomes `Gateway timed out after <n> for order <n>`. Each order number then goes into the same issue.

The culprit has no line number and no leading folders. A deploy that moves the line, or that puts the code in a new release folder, does not make a new issue. Frames from the Python standard library, from installed packages and from Celery itself are not your code.

The **Issues** page says the same under its title: "same task, exception, message and the file and function of your code that raised it".

A task that Celery retries sends `task-retried`, not `task-failed`. Only the last attempt that fails is a failure.

### Orphaned tasks

A task is orphaned when its worker went offline before the task finished. Kanchi makes one issue for each task name that has orphaned tasks. These issues have the kind **Orphaned**. [Workers and orphans](/docs/workers-and-orphans/) tells you when Kanchi marks a task as orphaned.

## The Issues page

The page shows the issues of the selected time window. Select **1 h**, **24 h**, **7 d** or **30 d** at the top right. The default is **24 h**.

At the top, the page shows:

- **Open issues**, with the number of new issues and of issues that came back in the window.
- The number of failures in the window, compared with the window before it.
- A bar chart of the failures over time.
- The largest cause: the issue with the most failures in the window, with its share. The line says **Mostly one cause** when that issue has half of the failures or more, and **Largest cause** otherwise.
- A line with the state of **Workers**, **Queues**, **Stuck** tasks and **Events**. Each item links to its page.

Use the controls above the list to find an issue:

- **Open**, **Resolved**, **Ignored** or **All** selects the state. The default is **Open**.
- **Failures and orphaned**, **Failures only** or **Orphaned only** selects the kind.
- **Task name** shows the issues of one task.
- **Search exception or message** finds text in the exception type or in the message with placeholders.

Each row shows the exception type, the message, the task, the workers and the queues. It also shows the failures in the window, the time of the first and the last failure, and a small chart. These markers can show next to the exception type:

| Marker | Meaning |
| --- | --- |
| New | Kanchi saw the first failure of this open issue in the last hour |
| New today | Kanchi saw the first failure of this open issue earlier today, in the time zone of your browser. This marker is quieter. |
| Came back | The issue failed again after someone resolved it |
| Orphaned | The issue groups orphaned tasks |
| Resolved, Ignored | The state of the issue, when it is not open |

By default, the list shows first what needs a look: issues that are new or that came back in the last hour, then the issues whose failures grow fastest (failures in the window minus failures in the window before), then the issue with the latest failure. Click the header **Failures**, **Since** or **Last seen** to sort by it instead. Click it again, or **What needs a look first** above the list, to go back to the default order.

When no open issue failed in the window, the page says so, and tells you how many open issues last failed before the window.

Press `j` and `k` to move through the list. Press Enter to open an issue.

The page updates while it is open. When new issues match the filters, a button shows how many. Click it to show them.

## The issue page

Click an issue to open its page at `/ui/issues/<number>`. The page shows:

- **Over time**: the failures in the window and of all time, the first and the last failure, when the issue last came back, and the number of unresolved failures. A chart shows the failures in the window.
- **Workers** and **Queues**: where the failures of the window happened.
- **Sample traceback**: the traceback of the first failure that Kanchi saw.
- **Failures**: each stored failure, newest first, with the current state of its task. Select **Unresolved only** to hide resolved failures. Click **Older** to see the next page.

Click a failure to open its task page. Select failures with the check boxes to rerun or resolve only those.

The count of all time also includes failures that [retention](/docs/retention/) has deleted since.

## Resolve, ignore and reopen

An issue is **open**, **resolved** or **ignored**. Each button opens a dialog that tells you what it will do. Click the confirm button in the dialog to do it.

| Action | What Kanchi does |
| --- | --- |
| **Resolve** | Marks the issue as resolved. Also marks as resolved each task whose latest state is a failure of this issue. A later failure opens the issue again. |
| **Ignore** | Removes the issue from the open issues. Kanchi still counts its failures. The issue never opens again by itself, and no workflow runs for it. Its failures stay unresolved. |
| **Reopen** | Opens a resolved or ignored issue again. Failures that you resolved with the issue stay resolved. |

Resolve an issue when its cause is fixed. If its failed tasks must still run, rerun them first.

Kanchi does not resolve an issue by itself. A successful rerun shows that the inputs worked this time. It does not show that the cause is gone. So when you rerun or resolve each failure one by one, the issue stays open with 0 unresolved failures.

When authentication is on, Kanchi records the user who changed the state. When it is off, Kanchi records no name.

## When an issue comes back

A failure that happens after the issue was resolved opens the issue again. Kanchi calls this a regression. The issue shows **Came back**, and its count of regressions grows.

Kanchi compares the time of the failure with the time of the resolution. A failure that happened before you resolved the issue, but that reached Kanchi later, counts in the issue and does not open it again. This can happen when Kanchi catches up after it was behind.

The **Issue Came Back** workflow trigger runs when an issue comes back. The **New Issue** trigger runs when a failure makes a new issue. [Workflows](/docs/automate/) tells you more.

## Rerun an issue

**Rerun** on an issue reruns its unresolved failures, newest first. It leaves out tasks that were already rerun or retried by a workflow. With an environment selected, it takes only the failures in that environment.

1. Click **Rerun** in the list, or **Rerun ... unresolved** on the issue page.
2. The **Review rerun inputs** panel opens with the first page of failures. A page has at most 100 tasks, the value of `TASK_ACTION_MAX_SELECTION`.
3. Check the inputs and the queue of each task. [Fix a failed task](/docs/fix-a-failed-task/) shows the review.
4. Click **Rerun** with the number of tasks, for example **Rerun 100**. Kanchi sends the page and loads the next one in the same panel.
5. Do this until no page is left, or click **Stop**.

The line under the title shows where you are, for example "Page 2 of 5 · 100 on this page · 137 left after it". When you stop, the pages that you sent continue to run.

Rerunning an issue does not resolve it. Resolve it when the reruns succeed and the cause is fixed.

## Environments

When you select an [environment](/docs/environments/), the counts, charts, workers, queues and failures show only the failures in that environment. An issue itself belongs to no environment. Resolve, ignore and reopen change the issue for each environment, and **Resolve** marks its failed tasks in every environment as resolved.

## After an upgrade from 2.1

Kanchi 3.0 groups the failures that it stored before the upgrade in the background, after it starts. Ingest and the API work during this time. The log shows the progress:

```
Issue backfill: phase events, event 50000 of 1000000, 1203 failures grouped
Issue backfill finished: 326 chunks in 18s
```

For this grouping:

- Old failures do not open issues again, run no workflows and do not count as new issues.
- An issue whose old failures were all resolved starts as resolved. Kanchi records `Kanchi (resolved before issues existed)` as the user who resolved it.
- Tasks that were orphaned before the upgrade become failures of orphaned issues.

If Kanchi stops during the grouping, it continues where it stopped at the next start. [Upgrade](/docs/upgrade/) tells you more.

## Limits

- An exception class with its own `__repr__` can send any text as its message. Then failures of one cause can make many issues.
- A message that contains a variable word that is not a number, for example a customer name, makes one issue for each value.
- A change to the grouping rule in a later version will regroup the issues. Each issue stores the version of the rule that made it.
- Retention deletes an issue when none of its failures is stored and its last failure is older than the failed task history window. Ignored issues stay.
