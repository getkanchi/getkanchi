---
title: Workflows
description: Make workflows that post to Slack or retry a task when a task or worker event matches a trigger and conditions.
group: Use
order: 7
---

A workflow runs actions when a task or worker event matches its trigger and its conditions. Kanchi has two actions: a Slack message and a task retry.

## Make a workflow

1. Click **Workflows** in the sidebar.
2. Click **New workflow**.
3. Enter a **Name** and, if you want, a **Description**. The list shows the description when you point at the name.
4. Under **When**, choose the event that sets it off.
5. Under **If**, add conditions. Without conditions, the workflow runs on each event of its trigger.
6. Under **Then**, click **Add an action** and choose **Slack notification** or **Retry task**. Set up the action in its row, then click **Add action**.
7. Under **Limits**, set an hourly limit, a wait after each run, a circuit breaker or the priority, if you need them.
8. Read **What it will do**, then click **Create workflow**.

A new workflow is on: "On: it runs from the moment it is saved." Turn the switch off to save it without running it. Later, the switch in the list or on the workflow's page turns it on and off.

While something is missing, **Before it can be saved:** lists it. Kanchi also checks the workflow when you save it. It refuses a workflow that cannot work, and says why after "Kanchi could not save it:". For example:

- `Condition field 'exception' is not available for trigger worker.offline`
- `Operator 'gt' on 'retries' needs a number`
- A regular expression that can take a very long time.

To change a workflow, open it, click **Edit**, and click **Save changes**. **Delete** is on the workflow's page.

## Triggers

A workflow has one trigger. The menu groups them under **Task events** and **Worker events**.

| Trigger | Runs when |
| --- | --- |
| Task sent | Kanchi receives `task-sent`. The sending app must set `task_send_sent_event = True`. |
| Task received | A worker receives the task |
| Task started | A worker starts the task |
| Task succeeded | The task succeeds |
| Task failed | The task fails |
| Task retried | Celery retries the task |
| Task revoked | The task is revoked |
| Task orphaned | Kanchi marks the task as orphaned. [Workers and orphans](/docs/workers-and-orphans/) tells you when. |
| Worker online | A worker sends `worker-online` when it starts |
| Worker offline | A worker sends `worker-offline`, or Kanchi hears nothing from it for 30 seconds |
| Worker heartbeat missed | Kanchi hears nothing from a worker for 30 seconds |

Kanchi has no trigger for queues. To act on a queue that grows, alert on the [queue metrics](/docs/metrics/#queues).

## Conditions

Conditions limit a workflow to some events. Choose **All of these** to require each condition, or **Any of these** to require one.

Each condition has a field, an operator and a value. The builder offers only the fields that the trigger gives:

| Field | Triggers |
| --- | --- |
| Task name, Task ID, Root ID (task chain), Parent ID | Task triggers |
| Queue, Routing key | Task triggers |
| Worker | Task triggers except Task sent, and the worker triggers |
| Celery retry number | Task triggers |
| Kanchi retries in chain | Task triggers except Task orphaned |
| Exception type, Exception message | Task failed, Task retried |
| Runtime (seconds) | Task succeeded |

Only `task-sent` events carry **Queue** and **Routing key**. Set `task_send_sent_event = True` on the Celery app that sends tasks, or these fields are empty.

The operators:

| Operator | Meaning |
| --- | --- |
| is, is not | Equal or not equal. Numbers compare as numbers, so `3` is `3.0`. Text compares with upper and lower case. |
| is one of, is not one of | The field equals one item of a comma-separated list, or none. `high,low` does not match `hig`. |
| contains, starts with, ends with | Text operations, with upper and lower case |
| matches (regular expression) | A Python regular expression finds a match in the field |
| is more than, is at least, is less than, is at most | Compares numbers. A value that is not a number makes the condition false. |

Rules:

- If the event has no value for the field, the condition is false. Only **is not** and **is not one of** are then true.
- A regular expression can have at most 256 characters. Kanchi compares it with the first 4,096 characters of the field.
- Kanchi refuses a regular expression that can take a very long time: a repeat inside a repeat such as `(a+)+`, a repeat of alternatives such as `(a|aa)+`, or a back-reference.

## Actions

A workflow runs its actions in order. Each action can take at most 60 seconds. If an action fails, Kanchi continues with the next one. To stop there instead, open **More options** in the action and turn off **Run the next action if this one fails**.

Each action shows as one row under **Then**. **Change** opens its settings in the row. **Done** closes them, and **Cancel** puts the action back as it was.

### Slack notification

Kanchi posts a message in Slack's format to an incoming webhook. A receiver that accepts Slack's incoming-webhook format works too.

1. Make an incoming webhook in Slack.
2. In the action, under **Slack webhook**, choose a saved webhook. Or choose **New webhook…**, enter a **Name** and the **Webhook URL**, and click **Add webhook**. The channel that the webhook posts to is a good name: workflows then show the action as "Slack #payments".
3. Write the **Message**.
4. Click **Send test** to post it once with a sample event of the trigger.
5. Click **Add action**.

To change or delete webhooks, go to **Settings**, in **Slack**, or click **Manage webhooks in Settings** under the field. When you delete a webhook that workflows use, Kanchi names them. Their Slack action fails until it gets another webhook.

After you save a URL, Kanchi never shows it again, only its end. To change it, paste a new one.

The message replaces `{{field}}` with the value of that field of the event. For example:

```
Task {{task_name}} failed on {{hostname}}: {{exception}}
```

Useful fields are `{{task_id}}`, `{{task_name}}`, `{{queue}}`, `{{exception}}`, `{{hostname}}`, `{{state}}` and `{{task_url}}`. A field that the event does not have stays in the text as written. A field without a value becomes `None`.

`{{task_url}}` is a link to the task in Kanchi, for example `https://ops.example.com/kanchi/ui/tasks/<task ID>`. Kanchi makes it from `KANCHI_PUBLIC_URL`, or `OAUTH_REDIRECT_BASE_URL`, followed by the path in `NUXT_PUBLIC_FRONTEND_URL` (`/ui`). When `NUXT_PUBLIC_FRONTEND_URL` is a whole URL, such as `https://kanchi-ui.example.com/ui`, the link starts with it instead. Without any of these, it is empty.

Under **More options**:

- **Add task fields** attaches the task ID, the task name, the queue and the error to the message. It is on by default.
- **Channel** is only for legacy webhooks. App webhooks always post to their own channel.
- **Color** colours the side of the message.

### Retry task

Kanchi sends the task again with a new task ID, through the same path as a rerun. [Fix a failed task](/docs/fix-a-failed-task/) tells you where it goes and what it sends.

- **Delay (seconds)** waits before the worker runs the task. `0` runs it at once.
- **Most retries per task chain** stops a task that always fails. The default is 10, from 1 to 100.
- When Celery cut off the arguments, or Kanchi cannot read a value back, the retry fails. Rerun the task with **Edit and rerun** and fill in what is missing.

Use this action with a task trigger, usually **Task failed** or **Task orphaned**. Worker events have no task, so the action fails there. **Send test** is not offered for this action.

## Limits

| Control | Default | Effect |
| --- | --- | --- |
| At most … runs an hour | Empty, no limit | Kanchi skips the workflow when this many runs started in the last 60 minutes |
| Wait … seconds after each run | 0 | After a run starts, the workflow does not run again for this time |
| Limit runs for the same task chain (or worker) | Off | The circuit breaker. See below. |
| Priority | 100 | When several workflows match one event, the higher number runs first |

Kanchi checks the wait, then the hourly limit, then the circuit breaker. Skips by the wait and the hourly limit are not listed as runs, and they do not count toward any limit.

### Circuit breaker

The circuit breaker counts the runs for one value of the event in a time window. When the count reaches the limit, Kanchi skips the workflow, and the run list says "Skipped: its circuit breaker was open."

1. Turn on **Limit runs for the same task chain**. For a worker trigger, the switch says **worker**.
2. Set **At most … run per … seconds**. The defaults are 1 run per 300 seconds.
3. Choose what counts together after **for each**: by default, the task chain (`root_id`) for task triggers and the worker for worker triggers. Task triggers can also count by task, task name, queue, routing key or worker.

Skips do not count. When the oldest run leaves the window, the next event runs the workflow again.

Use the circuit breaker with **Retry task**. It stops a task that always fails from a retry loop.

## Try a workflow

1. Save the workflow.
2. Open it and click **Edit**.
3. Click **Try it on an event**.
4. Under **The event**, enter event fields as JSON, for example `{"task_name": "tasks.pay", "exception": "TimeoutError()"}`. Kanchi fills the fields that you leave out with sample values for the trigger.
5. Turn on **Also send its Slack messages if the conditions match** to post the Slack messages once.
6. Click **Try it**.

Kanchi says whether the conditions match, and what each action did: delivered, failed, or not run in a try-out. A try never retries a task. It skips the limits, and it is not recorded as a run. If you changed the workflow and did not save, Kanchi tries the saved version.

## Runs

The workflow's page lists each run with its time, the event that set it off, and its duration. Open a run to see its error, **What it did** for each action, and **The event**. A run fails when one of its actions fails. New runs appear as they happen.

The **Workflows** page shows each workflow as a trigger, its conditions and its actions, with marks for its latest runs and the time of the last one. When the last run failed, **Show the run** opens it.

[Retention](/docs/retention/) deletes old runs.

## How workflows run

Kanchi puts each matching event on a queue that holds 1,000 events. One worker thread takes them in order, checks the conditions and the limits, and runs the actions. When the queue is full, Kanchi drops events for workflows and writes a warning to the log, at most once a minute.

When Kanchi stops, it waits for the running workflow, then marks unfinished runs as failed with "Interrupted: Kanchi stopped before this execution finished".

## Limits of workflows

- Workflows run for each event, in each environment. An environment does not limit a workflow.
- Only the Kanchi process that ingests events runs workflows. A second process does not run them twice.
- Kanchi has no e-mail action and no webhook action.
