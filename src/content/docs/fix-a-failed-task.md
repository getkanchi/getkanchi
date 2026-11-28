---
title: Fix a failed task
description: Rerun failed tasks with reviewed or edited arguments, know where a rerun goes, resolve tasks, act on many tasks at once, and read the activity log.
group: Use
order: 4
---

A rerun sends a failed task again with the same or with changed arguments. This page shows the rerun review, where Kanchi sends a rerun, how to mark tasks as resolved, and how to see what was done.

To deal with all failures of one cause at once, start from the issue. [Issues](/docs/issues/) tells you how.

## Rerun a task

A rerun sends a new task with the same name. The new task has a new task ID. Kanchi does not change the original task, its state or its resolved mark.

1. Click **Rerun**. The button is on the task page, in an open row of the **Executions** table, and on the issues.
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
| Ready as-is | Kanchi sends the captured inputs |
| Edited | You changed the inputs |
| Fixed | You replaced values that Kanchi could not use |
| Needs input | You must replace a value before the rerun |
| Skipped by you | You skipped the task |
| Cannot rerun | Kanchi does not have enough data to send the task |

A task cannot be rerun when Kanchi has no record of it, or when it does not know the task name.

### What the rerun sends

- The task name, the arguments and the queue.
- The `root_id` and the `parent_id` of the original task. The rerun stays in the same task tree.
- Three headers that your worker can read in `task.request`: `kanchi_rerun_of` (the original task ID), `kanchi_rerun_kind` (`rerun`, or `retry` for a workflow retry) and `kanchi_action_id`.

The rerun does not copy the ETA, the priority, other headers or linked tasks.

Kanchi records the link between the original task and the rerun after the broker accepts the message. The task page of each shows the other in **History**.

## Check the inputs before you rerun

Celery does not put the arguments of a task in its events. It puts a text form of them, the `repr()` of each value. Kanchi reads the values back from this text.

- **Plain values** come back exactly: text, numbers, `True`, `False`, `None`, lists and dictionaries. A tuple comes back as a list.
- **These types also come back exactly:** `datetime`, `date`, `time`, `UUID`, `Decimal` and `bytes`. The review shows them with their type. Kanchi sends them as values of the same type.
- **Other values cannot come back.** Examples are an object of your own class, a set, `nan`, or a task with its own `argsrepr`. The review shows the text that Celery sent, and the task shows **Needs input**. Enter the value that the task must get.
- **Celery shortens long arguments.** By default, it keeps 1024 characters. When Kanchi detects a cut, the value shows **Needs input**.

Kanchi detects a cut where Celery leaves a trace: an `...` element in a list or dictionary, a value that ends in `...` before it, or a long text whose last string ends in `...`. Kanchi cannot detect every cut, so read the inputs each time.

To keep longer arguments, set larger limits in each app that sends tasks:

```python
app.amqp.argsrepr_maxsize = 10000
app.amqp.kwargsrepr_maxsize = 10000
```

Larger limits make each event larger. Kanchi stores each event, so the database grows faster.

## Where a rerun goes

Celery reports the queue of a task only in `task-sent` events. Kanchi finds the queue of a rerun in this order:

| Order | Source | The review says |
| --- | --- | --- |
| 1 | An event of the task names its queue or routing key | from its task-sent event |
| 2 | Kanchi sent this task itself and recorded the queue | where Kanchi sent it last time |
| 3 | The task is a rerun or retry of a task whose queue is known | from the task it re-sent |
| 4 | The worker that last ran the task consumes exactly one queue | inferred: the only queue the worker that last ran it consumes |
| 5 | None of these | not known: sent without a queue, so Celery's default routing decides |

In case 5, Kanchi sends the rerun without a queue. Celery's routing in Kanchi then decides, which is the queue `celery` unless you changed it. If no worker reads that queue, the rerun waits there. Kanchi never guesses a queue name.

To avoid case 5, set `task_send_sent_event = True` in each app that sends tasks. For case 4, Kanchi asks each worker which queues it consumes. [Queues and stuck tasks](/docs/queues-and-stuck-tasks/) tells you when.

Kanchi sends reruns and workflow retries to the broker in `CELERY_BROKER_URL`.

## Resolve and unresolve a task

Resolve a task to record that someone dealt with it. Resolve does not change the state of the task, and it does not run anything.

- On the task page, click **Resolve**. Click **Unresolve** to remove the mark.
- In the **Executions** table or on an issue page, select tasks. See below.

When you resolve an issue, Kanchi also resolves its failed tasks. [Issues](/docs/issues/) tells you more.

When authentication is on, Kanchi records the e-mail address of the user who resolved the task. When it is off, Kanchi records no name.

## Act on many tasks

The **Executions** table has a check box on each row.

1. Select the tasks. The bar above the table shows how many you selected.
2. Select **Rerun**, **Resolve** or **Unresolve**.
3. For **Resolve** and **Unresolve**, click **Apply**. Kanchi changes the tasks at once.
4. For **Rerun**, click **Review**. The **Review rerun inputs** panel opens with all selected tasks.

One action can include at most 100 tasks. When you select more, the bar tells you how many to remove. To change the limit, set `TASK_ACTION_MAX_SELECTION`.

On an issue page, select failures in the **Failures** list. Then click **Rerun…** or **Resolve**.

In a review with more than one task:

- Click a task in the list to see its inputs.
- Click **Skip** to leave out a task that needs input.
- Kanchi leaves out tasks that it cannot rerun.
- The button shows how many tasks Kanchi will send, for example **Rerun 12**.

If a task changes after Kanchi checked it, Kanchi stops the rerun with "This review for task ... is out of date. Refresh and review again." Close the panel and start the review again.

## The activity log

Kanchi records each rerun. It also records each resolve and unresolve that you start from a selection. **Resolve** and **Unresolve** on the task page do not make an entry. To see the log, click **Activity** at the top right of the **Executions** table.

The log shows the recent actions. For each action, it shows:

- the type: **Rerun**, **Resolve** or **Unresolve**
- who started it, or `anonymous` when authentication is off
- the number of items, and how many were sent or changed, skipped and failed
- the result for each task

For a rerun, each item links the original task to the new task. It shows whether Kanchi sent the inputs **Sent as-is**, **Sent with edits** or **Sent after repair**, and the queue that Kanchi sent the task to, with how Kanchi knew it (for example "from its task-sent event"). Reruns from before 3.0 show only the queue. **Inputs** copies the inputs that Kanchi sent. **Snippet** copies the `send_task` call.

Use the menu to show **All outcomes**, **Failed only**, **Skipped only** or **Still running**. Use the search box to find an action.

[Retention](/docs/retention/) deletes old entries of the log.

## Retries and reruns on the task page

Kanchi shows three kinds of repeated work:

| Kind | Task ID | Where Kanchi shows it |
| --- | --- | --- |
| A Celery retry, for example `self.retry()` | Same task ID | State RETRY, with the error that caused the retry, and each attempt in **History** |
| A retry by a workflow | New task ID | **History**, as **Retried by Kanchi as** |
| A rerun from Kanchi | New task ID | **History**, as **Rerun started** |

**History** on the task page shows the whole chain: the original task, each retry and each rerun. Each entry links to its task page. `GET /api/tasks/<task ID>/lineage` returns the same chain in one answer.

For a Celery retry, Celery reports a wrapper such as `Retry(Retry(...), ValueError('boom'), 5)`. Kanchi shows the error inside it, here `ValueError('boom')`, in the table, on the task page and to `task.retried` workflows.

## Who can rerun

When authentication is off, any person who can reach Kanchi can rerun any task with any arguments. Kanchi has no roles. When authentication is on, each signed-in user can rerun tasks. [Access](/docs/access/) tells you more.

## The old retry route

`POST /api/tasks/<task ID>/retry` still works, but it is deprecated. It takes the same path as a rerun and records the same action. It answers in its old form. Use `POST /api/tasks/<task ID>/rerun` in new scripts. [API](/docs/api/) tells you more.
