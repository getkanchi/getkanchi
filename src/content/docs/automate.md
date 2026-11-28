---
title: Automate
description: Make workflows that send a Slack message or retry a task when a Celery event matches a trigger and conditions.
group: Use
order: 4
---

A workflow runs actions when Kanchi receives an event that matches its trigger and its conditions. Kanchi has two actions: a Slack message and a task retry.

## Make a workflow

1. Click **Workflows** in the top bar.
2. Click **New Workflow**.
3. Enter a name and, if you want, a description.
4. Under **When**, select a trigger.
5. Under **If (optional)**, add conditions.
6. Under **Then**, click **Add Action** and set the action.
7. Set the controls under **Advanced Controls** if necessary.
8. Click **Save**.

A new workflow is on. Use the **Enabled** switch to turn it off.

## Triggers

A workflow has one trigger. The trigger is a type of event.

| Trigger | Runs when |
| --- | --- |
| Task Sent | Kanchi receives `task-sent`. The sending app must set `task_send_sent_event = True`. |
| Task Received | A worker receives the task |
| Task Started | A worker starts the task |
| Task Succeeded | The task succeeds |
| Task Failed | The task fails |
| Task Retried | Celery retries the task |
| Task Revoked | The task is revoked |
| Task Orphaned | Kanchi marks the task as orphaned. [Workers and orphans](/docs/workers-and-orphans/) tells you when. |
| Worker Online | A worker sends `worker-online` when it starts |
| Worker Offline | A worker sends `worker-offline` when it stops |
| Worker Heartbeat Missed | Each heartbeat that a worker sends. See the note below. |

**Worker Heartbeat Missed** does not detect a missed heartbeat. In 2.1.0, it runs on each heartbeat that Kanchi receives. A Celery worker sends a heartbeat every 2 seconds. Do not use this trigger.

**Worker Offline** runs only when the worker sends an offline event. A worker that crashes sends no event. When Kanchi marks such a worker offline, no workflow runs for the worker. Workflows with **Task Orphaned** still run for its unfinished tasks.

## Conditions

Conditions limit a workflow to some events. Without conditions, the workflow runs for each event of its trigger.

Select **Match ALL** to require all conditions. Select **Match ANY** to require one condition.

Each condition has a field, an operator and a value. Kanchi compares the value with the field of the event.

| Field | Content |
| --- | --- |
| Task Name | The Celery task name |
| Task ID | The task ID |
| Root ID (Task Chain) | The ID of the first task in a chain |
| Parent ID | The ID of the task that sent this task |
| Queue | The queue. Kanchi knows it only from `task-sent` events. |
| Routing Key | The routing key |
| Retry Count | How many times a workflow retried the task |
| Exception | The exception text, for example `ValueError('bad input')` |
| Runtime (seconds) | The run time that Celery reports |
| Hostname | The host name of the worker |
| Event Type | The Celery event name, for example `task-failed` |

| Operator | Meaning |
| --- | --- |
| equals, not equals | Equal, or not equal |
| contains | The field contains the text |
| starts with, ends with | The field starts or ends with the text |
| matches (regex) | A Python regular expression finds a match in the field |
| `>`, `>=`, `<`, `<=` | Compares numbers |
| in list, not in list | The field text is part of the value text, or not |

Rules:

- If the event has no value for the field, the condition is false. Only **not equals** is then true.
- For **Retry Count** and **Runtime (seconds)**, use `>`, `>=`, `<` or `<=`. **equals** compares a number with text and is never true.
- **in list** checks if the field text occurs in the value text. For the value `tasks.add,tasks.mul`, the task name `tasks.add` matches. The task name `tasks.ad` also matches.
- Event Type values use the Celery names with a hyphen, such as `task-failed`.
- Do not use **State** or **Worker Name**. In 2.1.0, events do not contain these fields, so the conditions never match.

## Actions

A workflow runs its actions in order. If an action fails, Kanchi continues with the next action. Turn off **Continue on Failure** on an action to stop the workflow there.

### Slack Notification

Kanchi posts a message to a Slack incoming webhook.

1. Make an incoming webhook in Slack.
2. In the action, click **Manage** next to **Webhook Config**.
3. Add the webhook URL with a name.
4. Select the configuration in the action.
5. Write the **Message Template**.

The template replaces `{{field}}` with the value of that field of the event. For example:

```
Task {{task_name}} failed on {{hostname}}: {{exception}}
```

The form lists `{{task_id}}`, `{{task_name}}`, `{{queue}}`, `{{exception}}` and `{{retry_count}}`. Each other field of the event also works, for example `{{hostname}}`, `{{runtime}}` and `{{event_type}}`.

The message also contains the task ID, the task name, the event, the queue, the retry count and the first 200 characters of the exception. You can set a channel and a color.

Kanchi stores the webhook URL in its database. The API returns it to each user who can reach Kanchi.

### Retry Task

Kanchi sends the task again with a new task ID. It uses the arguments of the event. If the event has no arguments, Kanchi uses the arguments of an earlier event of the task.

- **Delay (seconds)** waits before the worker runs the task. `0` runs it at once.
- Kanchi stops after 10 retries in one chain. The form cannot change this number.
- The retry goes to the queue of the original task. Without `task-sent` events, this queue is `default`.
- The arguments have the same limits as a rerun. [Fix a failed task](/docs/fix-a-failed-task/) tells you more.

Use this action with the **Task Failed** or **Task Orphaned** trigger. A worker trigger has no task, so the action fails.

## Advanced Controls

| Control | Default | Effect |
| --- | --- | --- |
| Priority | 100 | Workflows with a higher number run first |
| Cooldown (seconds) | 0 | The minimum time between two runs of the workflow |
| Max executions per hour | Unlimited | Kanchi skips the workflow after this number of runs in the last hour |
| Circuit Breaker | Off | Limits runs for the same task chain, task, worker or queue |

In 2.1.0, a cooldown does not work on SQLite. After the first run, the workflow does not run again. On SQLite, leave the cooldown at 0. Use **Max executions per hour** or the circuit breaker instead.

Kanchi does not record the runs that the cooldown or the hourly limit stops.

### Circuit Breaker

The circuit breaker counts the runs for one context in a time window. When the count reaches the limit, Kanchi skips the workflow and records the run as `circuit_open`.

- **Group executions by** selects the context. **Auto (recommended)** uses the task chain (`root_id`) for task triggers and the host name for worker triggers.
- **Max executions** is the number of runs in the window. The default is 1.
- **Window (seconds)** is the length of the window. The default is 300.

Skipped runs also count. If a new matching event arrives within each window, the breaker stays open.

Use the circuit breaker with **Retry Task**. It stops a task that always fails from a retry loop.

## Test a workflow

1. Save the workflow.
2. Open it and click **Edit**.
3. Click **Test**.
4. Enter an event as JSON in **Test Context (JSON)**.
5. Click **Run Test**.

The test shows if the conditions match, and which actions would run. It does not run the actions. It does not check the cooldown, the hourly limit or the circuit breaker.

Use the Celery event names in the test. For example, use `"event_type": "task-failed"`, not `task.failed`.

## Execution history

The workflow page shows each run with its trigger event, its status and the result of each action. The status is `completed`, `failed` or `circuit_open`. The **Workflows** page shows the number of runs today and the success rate.

[Retention](/docs/retention/) deletes old runs.

## Limits

- Kanchi has no webhook action and no email action. Only Slack and task retry exist.
- Workflows run for each event, in each environment. An environment does not limit a workflow.
- Run only one Kanchi for a broker. Two Kanchi instances run each workflow twice.
