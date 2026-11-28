---
title: Fix a failed task
description: Resolve failed tasks, rerun them with reviewed or edited arguments, act on many tasks at once, and read the activity log.
group: Use
order: 3
---

A failed task stays on the dashboard until you deal with it. This page shows how to mark a failure as resolved, how to rerun a task, and how to see what was done.

## The Failed tasks card

The **Failed tasks** card on the dashboard lists the tasks whose latest event is a failure. Its title shows the time window, for example **Failed tasks (1d)**.

- Click the title to open the card.
- Select **12h**, **1d**, **2d** or **3d** to change the time window. Kanchi saves the choice for all users.
- Use the search box in the card to search and filter the list. It uses the same syntax as the task table.
- The card shows the number of unresolved failures and the number in the last hour.

The card does not show:

- tasks that a workflow retried
- tasks that you reran from Kanchi
- more than 50 tasks

A rerun that fails shows in the card as a new failure.

The card loads again every 60 seconds. When you rerun a task, the original task leaves the card at once.

## Resolve and unresolve

Resolve a task to record that someone dealt with it.

1. Open the **Failed tasks** card.
2. Click the task. Its details open below it.
3. Click **Resolve**.

Resolve does not change the state of the task, and it does not run anything. In the **Failed tasks** card, a resolved task stays in the list with the **Resolved** badge. It does not count as unresolved. In the **Orphaned tasks** card, a resolved task disappears.

To remove the mark, click **Unresolve**.

When authentication is on, Kanchi records the email address of the user who resolved the task. When it is off, Kanchi records no name.

## Rerun a task

A rerun sends a new task with the same name to the queue of the original task. The new task has a new task ID. Kanchi does not change the original task, its state or its resolved mark.

1. Click **Rerun**. The button is in an open row of the **Failed tasks** card and of the task table, and on the task page.
2. The **Review rerun inputs** panel opens. Kanchi checks the task.
3. Read the positional arguments, the keyword arguments and the queue.
4. Change an argument if necessary. **Undo**, **Redo** and **Reset** are next to the inputs.
5. Click **Rerun 1**.

The panel has three copy buttons:

- **Inputs** copies the arguments.
- **Diff** copies your changes to the captured arguments.
- **Snippet** copies the `app.send_task(...)` call that Kanchi will make.

The inputs come from one of these sources. The panel shows which one.

| Source | Meaning |
| --- | --- |
| Observed from Celery | The arguments in the events of the task |
| Inputs from previous rerun | The task is a rerun. Kanchi uses the inputs that it sent last time. |
| Needs fresh inputs | Kanchi could not read the captured arguments |

Each task in the review has a state:

| State | Meaning |
| --- | --- |
| Will rerun | The inputs are ready |
| Edited | You changed the inputs |
| Fixed | You replaced values that Kanchi could not use |
| Needs input | You must replace a value before the rerun |
| Skipped by you | You skipped the task |
| Cannot rerun | Kanchi does not have enough data to send the task |

A task cannot be rerun when Kanchi has no record of it, or when it does not know the task name.

### Check the inputs before you rerun

Kanchi reads the arguments from the text that Celery puts in its events. This text is not always complete.

- **Celery shortens long arguments.** By default, it keeps 1024 characters. A long string can end in `...` and Kanchi sends it in this form. A shortened list or dictionary can show as empty.
- **Kanchi reads only plain Python values.** An argument such as a `datetime` or a `UUID` object makes all arguments of the task show as empty.
- **Kanchi sends JSON.** A tuple becomes a list.

When Kanchi detects a cut value, the task shows **Needs input**. Replace the value, or set it to `null` if that is correct. Kanchi does not detect every cut, so read the inputs each time.

To keep longer arguments, set larger limits in each app that sends tasks:

```python
app.amqp.argsrepr_maxsize = 10000
app.amqp.kwargsrepr_maxsize = 10000
```

Larger limits make each event larger. Kanchi stores each event, so the database grows faster.

### Check the queue

Kanchi sends the rerun to the queue of the original task. Kanchi knows the queue only when the sending app sends `task-sent` events. Without them, the queue is `default`. If no worker reads a queue named `default`, the rerun waits there.

The rerun copies only the task name, the arguments and the queue. It does not copy the ETA, the priority, the headers or linked tasks.

## Act on many tasks

The task table and the **Failed tasks** card have a check box on each row.

1. Select the tasks. The bar above the table shows how many you selected.
2. Select **Rerun**, **Resolve** or **Unresolve**.
3. For **Resolve** and **Unresolve**, click **Apply**. Kanchi changes the tasks at once.
4. For **Rerun**, click **Review**. The **Review rerun inputs** panel opens with all selected tasks.

One action can include at most 100 tasks. When you select more, the bar tells you how many to remove. To change the limit, set `TASK_ACTION_MAX_SELECTION`.

In a review with more than one task:

- Click a task in the list to see its inputs.
- Click **Skip** to leave out a task that needs input.
- Kanchi leaves out tasks that it cannot rerun.
- The button shows how many tasks Kanchi will send, for example **Rerun 12**.

If a task changes after Kanchi checked it, Kanchi stops the rerun with "This review for task ... is out of date. Refresh and review again." Close the panel and start the review again.

## The activity log

Kanchi records each rerun. It also records each resolve and unresolve that you start from a selection. The **Resolve** and **Unresolve** buttons on a single row of a card do not make an entry. To see the log, click **Activity** at the top right of the task table.

The log shows the recent actions. For each action, it shows:

- the type: **Rerun**, **Resolve** or **Unresolve**
- who started it, or `anonymous` when authentication is off
- the number of items, and how many were sent or changed, skipped and failed
- the result for each task

For a rerun, each item links the original task to the new task. It shows whether Kanchi sent the inputs as captured, with edits or after a repair. **Inputs** copies the inputs that Kanchi sent. **Snippet** copies the `send_task` call.

Use the menu to show **All outcomes**, **Failed only**, **Skipped only** or **Still running**. Use the search box to find an action.

[Retention](/docs/retention/) deletes old entries of the log.

## Retries and reruns on the task page

Kanchi shows three kinds of repeated work:

| Kind | Task ID | Where Kanchi shows it |
| --- | --- | --- |
| A Celery retry, for example `self.retry()` | Same task ID | State RETRY and the **Retries** count |
| A retry by a workflow | New task ID | **Retry Information** and the retry chain in the open row |
| A rerun from Kanchi | New task ID | **Rerun Lineage**: **Rerun Of** and **Rerun Tasks** |

The links in **Retry Information** and **Rerun Lineage** open the related task pages.

## Who can rerun

When authentication is off, any person who can reach Kanchi can rerun any task with any arguments. Kanchi has no roles. When authentication is on, each signed-in user can rerun tasks. [Access](/docs/access/) tells you more.
