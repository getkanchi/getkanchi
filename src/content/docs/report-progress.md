---
title: Report progress
description: Send progress and named steps from a Celery task to Kanchi with the kanchi-sdk Python package.
group: Use
order: 9
---

A task can tell Kanchi how far it is. The `kanchi-sdk` package sends a percentage, a message and a list of steps. Kanchi shows them on the task page and in the **Executions** table.

## Install

Install the package where your workers run. It needs Python 3.9 or newer and Celery 5.

```
pip install kanchi-sdk
```

The current version on PyPI is 0.0.1. The package is in alpha, so its interface can change.

## Send progress from a task

Call the functions inside a task. They find the task ID and the task name from the running task.

```python
from celery import Celery
from kanchi_sdk import define_kanchi_steps, send_kanchi_progress

app = Celery("proj", broker="redis://localhost:6379/0")


@app.task
def import_file(file_id):
    define_kanchi_steps([
        {"key": "download", "label": "Download the file"},
        {"key": "parse", "label": "Parse the rows"},
        {"key": "save", "label": "Save the rows"},
    ])

    send_kanchi_progress(0, step_key="download", message="Downloading")
    # ... download ...
    send_kanchi_progress(40, step_key="parse", message="Parsing")
    # ... parse ...
    send_kanchi_progress(80, step_key="save")
    # ... save ...
    send_kanchi_progress(100, message="Done")
```

## Use the task base class

`KanchiTaskMixin` gives a task the same two methods. It keeps one broker connection for the progress events of the task.

```python
from celery import Celery
from kanchi_sdk import KanchiTaskMixin

app = Celery("proj", broker="redis://localhost:6379/0")


@app.task(bind=True, base=KanchiTaskMixin)
def import_file(self, file_id):
    self.define_kanchi_steps([
        {"key": "download", "label": "Download the file"},
        {"key": "parse", "label": "Parse the rows"},
    ])
    self.send_kanchi_progress(10, step_key="download", message="Downloading")
    # ...
    self.send_kanchi_progress(100, message="Done")
```

## send_kanchi_progress

| Argument | Type | Meaning |
| --- | --- | --- |
| `progress` | Number | Percent done, from 0 to 100. The SDK sends 0 for a value below 0 or not a number, and 100 for a value above 100. |
| `step_key` | Text | The `key` of the step that this update belongs to |
| `message` | Text | A short text to show with the progress |
| `meta` | Dictionary | More data. Kanchi stores it with the update. |

Outside a task, also give `task_id` and `task_name`.

## define_kanchi_steps

Give a list of steps. Each step is a dictionary.

| Key | Required | Meaning |
| --- | --- | --- |
| `key` | Yes | A name that `step_key` refers to |
| `label` | Yes | The text that Kanchi shows |
| `description` | No | A second line of text |
| `total` | No | A number that Kanchi stores with the step |
| `order` | No | The position of the step. Steps without `order` come last. |

The SDK drops a step without `key` or `label`. When you call `define_kanchi_steps` again for the same task, the new list replaces the old one.

## What Kanchi shows

- On the task page, **Progress** shows the latest percentage and message. It also shows the steps.
- In an open row of the **Executions** table, **Progress** shows the percentage.
- When progress arrives before the `task-started` event, the task page says that a worker runs the task. A worker with the solo pool sends `task-started` only when the task ends.

A step shows as done when one of these is true:

- An update for the step has 100 percent.
- An update for a later step arrived.
- The task reached 100 percent.

The step of the latest update shows as active. The other steps show as pending.

## How it works

The SDK sends two custom Celery events, `kanchi-task-progress` and `kanchi-task-steps`. They go through the broker of the Celery app of the task. Kanchi must listen to the same broker. Kanchi writes them to its database with the other events, in batches.

The SDK never raises an error into your task. When it cannot send an event, it does nothing. To see why, set `KANCHI_SDK_VERBOSE=1` in the environment of the worker. The SDK then writes debug and warning messages to the log.

## Limits

- Each update is one message on the broker and one row in the Kanchi database. Send an update every few seconds, not in each loop step.
- The functions open a new broker connection for each update. The base class keeps one connection. Use the base class for frequent updates.
- Kanchi stores `meta` as it is. Do not put secrets in it.
- [Retention](/docs/retention/) deletes progress together with the task history.
