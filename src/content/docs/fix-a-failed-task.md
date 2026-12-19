---
title: Fix a failed task
description: Rerun a failed task as it was or with changed arguments, fill in arguments that Celery cut off, know where a rerun goes, resolve tasks, and act on many tasks at once.
group: Use
order: 4
---

A rerun sends a failed task again with the same or with changed arguments. This page shows how to rerun a task, where Kanchi sends a rerun, how to mark tasks as resolved, and how to act on many tasks at once.

## Rerun a task

A rerun sends a new task with the same name. The new task has a new task ID. Kanchi does not change the original task, its state or its resolved mark.

The buttons are on the run, next to the task list and on the task page. [Find a task](/docs/find-a-task/) shows where.

- **Rerun** sends the task again with the arguments that Kanchi has.
- **Edit and rerun** opens the arguments as fields in place. Change a value, then click **Rerun with 1 change**. **Edit as JSON** shows the positional and the keyword arguments as JSON text. **What you changed** lists each change before you send. **Cancel** closes the fields without a rerun.

After the rerun, the run shows a line such as "Rerun at 14:02:11 by you, with 1 changed value, running." The end of the line changes to **worked**, **failed** or **failed again** when the rerun ends. **Changes** shows the values that you changed. **Open** shows the rerun. The rerun itself says "A rerun of the run from 14:01:58." with **Open** for the original.

If Kanchi cannot rerun the task, the run says why, for example "Kanchi cannot rerun it: ..." or "Kanchi did not rerun it: ...". A task cannot be rerun when Kanchi has no record of it, or when it does not know the task name.

### What the rerun sends

- The task name, the arguments and the queue.
- The `root_id` and the `parent_id` of the original task. The rerun stays in the same task tree.
- Three headers that your worker can read in `task.request`: `kanchi_rerun_of` (the original task ID), `kanchi_rerun_kind` (`rerun`, or `retry` for a workflow retry) and `kanchi_action_id`.

The rerun does not copy the ETA, the priority, other headers or linked tasks.

Kanchi records the link between the original task and the rerun after the broker accepts the message.

## Arguments that Kanchi cannot send as they are

Celery does not put the arguments of a task in its events. It puts a text form of them, the `repr()` of each value. Kanchi reads the values back from this text.

- **Plain values** come back exactly: text, numbers, `True`, `False`, `None`, lists and dictionaries. A tuple comes back as a list.
- **These types also come back exactly:** `datetime`, `date`, `time`, `UUID`, `Decimal` and `bytes`. Kanchi sends them as values of the same type.
- **Other values cannot come back.** Examples are an object of your own class, a set, `nan`, or a task with its own `argsrepr`. Kanchi has only the text that Celery sent.
- **Celery shortens long arguments.** By default, it keeps 1024 characters. Everything after the cut is missing, including any values that came after it.

When a task has such a value, **Rerun** opens the fields with **Fill in the cut-off part** or **Fill in what Kanchi could not read**. The cursor is in the first value to fill in. The button counts the values that are left, then says **Rerun with these arguments**.

Kanchi detects a cut where Celery leaves a trace: an `...` element in a list or dictionary, a value that ends in `...` before it, or a long text whose last string ends in `...`. Kanchi cannot detect every cut, so read the arguments each time.

To keep longer arguments, set larger limits in each app that sends tasks:

```python
app.amqp.argsrepr_maxsize = 10000
app.amqp.kwargsrepr_maxsize = 10000
```

Larger limits make each event larger. Kanchi stores each event, so the database grows faster.

## Where a rerun goes

Celery reports the queue of a task only in `task-sent` events. Kanchi finds the queue of a rerun in this order:

| Order | Source |
| --- | --- |
| 1 | An event of the task names its queue or routing key |
| 2 | Kanchi sent this task itself and recorded the queue |
| 3 | The task is a rerun or retry of a task whose queue is known |
| 4 | None of these: Kanchi sends the rerun without a queue |

In case 4, Celery's routing in Kanchi decides, which is the queue `celery` unless you changed it. If no worker reads that queue, the rerun waits there. Kanchi never guesses a queue name.

To avoid case 4, set `task_send_sent_event = True` in each app that sends tasks.

Kanchi sends reruns and workflow retries to the broker in `CELERY_BROKER_URL`.

## Resolve a task

Resolve a task to record that someone dealt with it. Resolve does not change the state of the task, and it does not run anything.

- On the run of a failed or orphaned task, click **Resolve**. The run then says "Resolved by ... at ...". Click **Undo** in that line to remove the mark.
- In the task list, select tasks and click **Resolve N**. See below.

When authentication is on, Kanchi records the e-mail address of the user who resolved the task. When it is off, Kanchi records no name.

## Act on many tasks

The task list has a check box on each row. The box in the header selects the visible rows.

1. Select the tasks. The bar above the list shows how many you selected, for example **12 selected**.
2. Click **Resolve N** to resolve the failed and orphaned tasks among them, or **Rerun N** to rerun them.

**Rerun N** sends the tasks at once, with the arguments that Kanchi has. There is no step to check or change them first. Tasks with arguments that Celery cut off, or that Kanchi could not read, are left out of the rerun, and the bar counts them, for example "2 have cut-off arguments and are left out of a rerun." Rerun each of them on its own run.

A box above the list then follows the reruns, for example **4 of 10 finished**. You can leave the page; the reruns continue. At the end, the box says how they went, for example **All 10 reruns succeeded** or **2 of 10 reruns failed**.

One action can include at most 100 tasks. To change the limit, set `TASK_ACTION_MAX_SELECTION`.

Kanchi records each rerun, and each resolve that you start from a selection. `GET /api/task-actions` lists these records. [Retention](/docs/retention/) deletes old ones.

## Retries and reruns

Kanchi shows three kinds of repeated work:

| Kind | Task ID | Where Kanchi shows it |
| --- | --- | --- |
| A Celery retry, for example `self.retry()` | Same task ID | State Retry. The run shows each attempt under **Attempts**. |
| A retry by a workflow | New task ID | The list shows `retry` after the task name |
| A rerun from Kanchi | New task ID | The list shows `rerun` after the task name. The original run shows the latest rerun, and the rerun links back to the original. |

## Who can rerun

When authentication is off, any person who can reach Kanchi can rerun any task with any arguments. Kanchi has no roles. When authentication is on, each signed-in user can rerun tasks. [Access](/docs/access/) tells you more.

## The old retry route

`POST /api/tasks/<task ID>/retry` still works, but it is deprecated. It takes the same path as a rerun and records the same action. It answers in its old form. Use `POST /api/tasks/<task ID>/rerun` in new scripts. [API](/docs/api/) tells you more.
