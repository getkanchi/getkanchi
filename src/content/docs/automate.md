---
title: Workflows
description: Make workflows that send a Slack message, call a webhook or retry a task when a Celery event, an issue, a stuck task or a queue backlog matches a trigger and conditions.
group: Use
order: 7
---

A workflow runs actions when something happens that matches its trigger and its conditions. Kanchi has three actions: a Slack message, a webhook and a task retry.

## Make a workflow

1. Click **Workflows** in the sidebar.
2. Click **New Workflow**.
3. Enter a name and, if you want, a description.
4. Under **When**, select a trigger.
5. Under **If (optional)**, add conditions.
6. Under **Then**, click **Add Action** and set the action.
7. Set the **Circuit Breaker** and the **Advanced Controls** if necessary.
8. Click **Save**.

A new workflow is on. Use the **Enabled** switch to turn it off.

Kanchi checks the workflow when you save it. It refuses a workflow that cannot work, and tells you why. For example:

- `Condition field 'exception' is not available for trigger worker.offline`
- `Operator 'gt' on 'retries' needs a number`
- `Action 1: Webhook: Endpoint is required`
- A regular expression that can take a very long time.

## Triggers

A workflow has one trigger.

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
| Task Stuck | A task runs far longer than usual, waits on a worker without starting, or was sent and never received. Once for each task and kind. |
| Worker Online | A worker sends `worker-online` when it starts |
| Worker Offline | A worker sends `worker-offline`, or Kanchi hears nothing from it for 30 seconds |
| Worker Heartbeat Missed | Kanchi hears nothing from a worker for 30 seconds |
| New Issue | A failure with a cause that Kanchi did not see before makes a new issue |
| Issue Came Back | A resolved issue fails again and opens again |
| Queue Backlog | More than a number of messages wait in a queue for a number of minutes. Once for each backlog. |
| Queue Backlog Cleared | That backlog is over |

**Task Stuck** and the two queue triggers come from Kanchi's own checks. [Queues and stuck tasks](/docs/queues-and-stuck-tasks/) tells you how they work.

**New Issue** runs once for each new issue, also when one batch of events has many failures of that issue. No workflow runs for an ignored issue. [Issues](/docs/issues/) tells you more.

### Queue Backlog settings

**Queue Backlog** and **Queue Backlog Cleared** have their own fields under the trigger:

| Field | Default | Meaning |
| --- | --- | --- |
| More than this many messages waiting | None, required | The backlog starts when more messages wait |
| For at least (minutes) | 5 | ... and stay above at each reading for this long |
| Cleared at or below (messages; default half the threshold) | Half the threshold, rounded down | The backlog ends at this number or fewer |

The gap between the two numbers stops a queue near the limit from starting a new backlog at each reading. Each workflow tracks its own backlogs. Give a **Queue Backlog** workflow and its **Queue Backlog Cleared** workflow the same numbers.

When Kanchi cannot read a queue, nothing starts or ends. After more than 2 minutes without a reading, the minutes count again from zero.

## Conditions

Conditions limit a workflow to some events. Without conditions, the workflow runs for each event of its trigger.

Select **ALL** to require all conditions. Select **ANY** to require one condition.

Each condition has a field, an operator and a value. The builder offers only the fields that the trigger gives:

| Field | Triggers |
| --- | --- |
| Task name | Task triggers, issue triggers, Task Stuck |
| Task ID, Root ID (task chain) | Task triggers, Task Stuck |
| Parent ID | Task triggers |
| Queue, Routing key | Task triggers, Task Stuck. **Queue** also on the queue triggers. |
| Worker | Task triggers except Task Sent, worker triggers |
| Celery retry number | Task triggers |
| Kanchi retries in chain | Task triggers except Task Orphaned |
| Exception type, Exception message | Task Failed, Task Retried, issue triggers |
| Runtime (seconds) | Task Succeeded |
| Issue kind (failure or orphaned), Failures in the issue | Issue triggers |
| Why it is stuck, Stuck for (seconds in the state) | Task Stuck |
| Messages waiting | Queue triggers |

**Queue** and **Routing key** of a task come only from `task-sent` events. Without them, these fields are empty.

**Why it is stuck** is `running_too_long`, `received_not_started` or `sent_not_received`.

The operators:

| Operator | Meaning |
| --- | --- |
| equals, not equals | Equal or not equal. Numbers compare as numbers, so `3` equals `3.0`. Text compares with upper and lower case. |
| is one of, is not one of | The field equals one item of a comma-separated list, or none. `high,low` does not match `hig`. |
| contains, starts with, ends with | Text operations, with upper and lower case |
| matches (regex) | A Python regular expression finds a match in the field |
| `>`, `>=`, `<`, `<=` | Compares numbers. A value that is not a number makes the condition false. |

Rules:

- If the event has no value for the field, the condition is false. Only **not equals** and **is not one of** are then true.
- A regular expression can have at most 256 characters. Kanchi compares it with the first 4,096 characters of the field.
- Kanchi refuses a regular expression that can take a very long time: a repeat inside a repeat such as `(a+)+`, a repeat of alternatives such as `(a|aa)+`, or a back-reference.

## Actions

A workflow runs its actions in order. If an action fails, Kanchi continues with the next action. Turn off **Continue on Failure** on an action to stop the workflow there. Each action can take at most 60 seconds.

Click **Send test** in a Slack or webhook action to send it once with a sample event of the trigger. For **Task Stuck** and the queue triggers, the sample also fills the stuck and queue fields, as the real checks do.

### Slack Notification

Kanchi posts a message in Slack's format to an incoming webhook. Slack-compatible receivers work too: Mattermost, Rocket.Chat, and Discord's `/slack` endpoint.

1. Make an incoming webhook in Slack, or in the other chat tool.
2. In the action, click **Manage** next to the webhook field. You can also add webhooks under **Settings**, in **Slack webhooks**.
3. Add the webhook URL with a name.
4. Select the webhook in the action.
5. Write the **Message**.

The URL must use `https` and point to a public address, the same rule as for the **Webhook** action. For a receiver over `http` or on your own network, for example a Mattermost server inside your company, set `WEBHOOK_ALLOW_HTTP=true` or `WEBHOOK_ALLOW_PRIVATE_NETWORKS=true`. A saved configuration that the rule refuses does not send: the start-up log and the **Slack webhooks** settings name it and say why. After you save a URL, Kanchi shows only its scheme, its host and its last four characters.

The message replaces `{{field}}` with the value of that field of the event. For example:

```
Task {{task_name}} failed on {{hostname}}: {{exception}}
```

Useful fields are `{{task_id}}`, `{{task_name}}`, `{{queue}}`, `{{exception}}`, `{{hostname}}`, `{{state}}` and `{{task_url}}`. For an issue, also `{{issue_url}}`, `{{message}}` and `{{issue_count}}`. A field that the event does not have stays in the text as written. A field without a value becomes `None`.

`{{task_url}}` and `{{issue_url}}` are links to Kanchi, for example `https://ops.example.com/kanchi/ui/tasks/<task ID>`. Kanchi makes them from `KANCHI_PUBLIC_URL`, or `OAUTH_REDIRECT_BASE_URL`, followed by the path in `NUXT_PUBLIC_FRONTEND_URL` (`/ui`). When `NUXT_PUBLIC_FRONTEND_URL` is a whole URL, such as `https://kanchi-ui.example.com/ui`, the links start with it instead. Without any of these, they are empty.

**Add task fields** attaches the task ID, the task name, the queue and the error to the message. You can set a **Channel** for legacy webhooks and a **Color**.

### Webhook

Kanchi sends the event as JSON to a URL, signed with a secret.

1. In the action, click **Manage** next to **Endpoint**.
2. Click **New Endpoint**.
3. Enter a name and the URL. The URL must use `https`.
4. Enter a **Signing secret** of 16 to 256 characters.
5. Save the endpoint and select it in the action.

**Include arguments and result** adds the task's arguments and result to the request. **Include traceback** adds the traceback. Both are off by default, because task arguments often hold personal data or secrets.

[Webhooks](/docs/webhooks/) tells the receiver what Kanchi sends and how to check the signature.

### Retry Task

Kanchi sends the task again with a new task ID, through the same path as a rerun. [Fix a failed task](/docs/fix-a-failed-task/) tells you where it goes and what it sends.

- **Delay (seconds)** waits before the worker runs the task. `0` runs it at once.
- **Most retries per task chain** stops a task that always fails. The default is 10, from 1 to 100.
- When a value of the arguments cannot be read back, the retry fails. A person must rerun the task through the review.

Use this action with the **Task Failed** or **Task Orphaned** trigger. Other triggers have no single task, so the action fails.

## Circuit Breaker

The circuit breaker counts the runs for one group in a time window. When the count reaches the limit, Kanchi skips the workflow and records the skip as `circuit_open`.

- **Enable Circuit Breaker** turns it on.
- **Group executions by** selects the group. **Auto (recommended)** uses the task chain (`root_id`) for task triggers, the host name for worker triggers, the issue for issue triggers and the queue for queue triggers.
- **Max executions** is the number of runs in the window. The default is 1.
- **Window (seconds)** is the length of the window. The default is 300.

Skips do not count. When the oldest run leaves the window, the next event runs the workflow again.

Use the circuit breaker with **Retry Task**. It stops a task that always fails from a retry loop.

## Advanced Controls

| Control | Default | Effect |
| --- | --- | --- |
| Priority | 100 | Workflows with a higher number run first |
| Cooldown (seconds) | 0 | After a run starts, the workflow does not run again for this time |
| Max executions per hour | Empty, no limit | Kanchi skips the workflow when this many runs started in the last 60 minutes |

Kanchi checks the cooldown, then the hourly limit, then the circuit breaker. Skips by the circuit breaker show in the history. Skips by the cooldown and the hourly limit do not, and they do not count toward any limit.

## Test a workflow

1. Save the workflow.
2. Open it and click **Edit**.
3. Click **Test**.
4. Enter event fields as JSON in **Test Context (JSON)**, for example `{"task_name": "tasks.pay", "exception": "TimeoutError()"}`. Kanchi fills the other fields with sample values for the trigger.
5. Select **Also send the notification actions when the conditions match** to send the Slack and webhook actions once.
6. Click **Run Test**.

The test shows if the conditions match, and which actions would run. A test never retries a task. It skips the cooldown, the hourly limit and the circuit breaker, and it does not show in the history. A webhook sent by a test has `"test": true` in its body.

## Execution history

The workflow page shows each run with its trigger event, its status and the result of each action. The status is `completed`, `failed` or `circuit_open`. A run fails when one of its actions fails. The **Workflows** page shows the number of runs today and the success rate.

[Retention](/docs/retention/) deletes old runs.

## How workflows run

Kanchi puts each matching event on a queue that holds 1,000 events. One worker thread takes them in order, checks the conditions and the limits, and runs the actions. When the queue is full, Kanchi drops events for workflows and writes a warning to the log, at most once a minute.

When Kanchi stops, it waits for the running workflow, then marks unfinished runs as failed with "Interrupted: Kanchi stopped before this execution finished".

## Limits

- Workflows run for each event, in each environment. An environment does not limit a workflow.
- Only the Kanchi process that ingests events runs workflows. A second process does not run them twice.
- Kanchi has no e-mail action.
