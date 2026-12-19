---
title: API
description: Which parts of Kanchi other programs can rely on, how to sign in from a script, and an overview of the REST API and the WebSocket protocol.
group: Run
order: 10
---

Kanchi has three ways for other programs to get data: Prometheus metrics, the WebSocket and the REST API. This page tells you which of them you can rely on, and how to use the API from a script.

## What you can rely on

| Surface | Status |
| --- | --- |
| [Metrics](/docs/metrics/) | Documented names and labels. Made for Prometheus. |
| WebSocket at `/ws` | A written protocol with two versions. Made for the UI, and documented for other clients. |
| REST API at `/api` | The API of the UI. It has no version and no promise that it stays the same between releases. |

For alerts, use metrics, or a [workflow](/docs/automate/) that posts to Slack. Use the REST API for scripts that you can change when you upgrade Kanchi.

## The REST API

Kanchi describes each route in OpenAPI:

- `/docs` shows the description in Swagger UI.
- `/redoc` shows it in ReDoc.
- `/openapi.json` is the description as JSON.

When authentication is on, these addresses need a sign-in. [Access](/docs/access/) tells you how.

The description says `"version": "0.1.0"`. This is not the version of Kanchi, and it does not change with releases. The routes change with the UI. Read the change log before you upgrade, and test your scripts against the new version.

### Sign in from a script

Kanchi has no API keys. A script signs in with basic sign-in and sends the access token in each request:

```
TOKEN=$(curl -s -X POST http://localhost:8765/api/auth/basic/login \
  -H 'Content-Type: application/json' \
  -d '{"username": "admin", "password": "your password"}' \
  | python3 -c 'import json, sys; print(json.load(sys.stdin)["tokens"]["access_token"])')

curl -s -H "Authorization: Bearer $TOKEN" 'http://localhost:8765/api/events/recent?filters=state:failed&limit=20'
```

The access token is valid for 30 minutes. Use the refresh token with `POST /api/auth/refresh` to get new tokens, or sign in again. Failed sign-ins count toward the rate limit.

With only Google or GitHub sign-in, there is no sign-in for a script.

When authentication is off, send the requests without a token.

### Routes for scripts

These routes give the data that the UI shows.

| Route | Answer |
| --- | --- |
| `GET /api/health` | The state of ingest. No sign-in. [Ingest and health](/docs/ingest/) |
| `GET /api/events/recent` | The list of the **Tasks** page, with `search`, `filters`, `start_time`, `end_time`, `sort_by`, `sort_order`, `page` and `limit` |
| `GET /api/events/<task ID>` | Each stored event of a task |
| `GET /api/tasks/<task ID>/progress` | The progress and the steps of a task |
| `GET /api/tasks/orphaned` | The orphaned tasks |
| `GET /api/tasks/overview` | The numbers and the chart of the **Dashboard**, with `range` |
| `GET /api/workers` | The workers |
| `GET /api/queues` | The queues and their depth, each with `attention`: Kanchi's verdict on whether it needs a look |
| `GET /api/registry/tasks` | The task types |
| `GET /api/task-actions` | The recent reruns and bulk resolves |
| `POST /api/tasks/<task ID>/rerun/preflight` | What a rerun of one task would send: inputs, queue and state |
| `POST /api/tasks/<task ID>/rerun` | Rerun one task with its captured inputs |
| `POST /api/tasks/<task ID>/resolve` | Mark a failed task as resolved. `DELETE` on the same route removes the mark. |

`filters` uses the filter language of the **Tasks** page, for example `state:failed` or `state:in:failed,orphaned`. Separate filters with `;`. [Find a task](/docs/find-a-task/) lists the fields.

In a task, `routing_key` is `"default"` when Celery did not report it. [Find a task](/docs/find-a-task/) tells you what the states mean.

### Environments

The task lists, the Dashboard numbers, the queues and the task types apply the environment of a session. Kanchi keeps the environment for each session on the server, and the session is named in the `X-Session-Id` header. Without the header, these routes show everything.

To read one environment from a script:

1. Choose a session ID, for example a random UUID.
2. `POST /api/sessions/init` with the header `X-Session-Id: <session ID>`. A new session starts in the default environment.
3. `POST /api/sessions/me/environment/<environment ID>` with the same header. `GET /api/environments` lists the IDs. `DELETE /api/sessions/me/environment` shows all environments again.
4. Send the same header with each request.

`GET /api/workers` and `GET /api/events/<task ID>` are not filtered by environment. The UI filters the workers itself.

### Other rules for scripts

- Creating or renaming a Slack webhook or an environment to a name that is taken gets HTTP 409 with a sentence that says so.
- `GET /api/config/settings` lists the settings that you can change. Keys that start with `system.` belong to Kanchi itself, for example the installation ID. The API does not list them, answers 404 when you read one, and 403 when you change or delete one.

A rerun through the API takes the same path as a rerun from the UI. It sends only a task that is ready to rerun. A task that needs input gets an error. To rerun with changed inputs, use `POST /api/task-actions/rerun/preflight` and `POST /api/task-actions/rerun`, as **Edit and rerun** does.

### Deprecated routes

These routes still work. They will go away in a later version.

| Route | Use instead |
| --- | --- |
| `POST /api/tasks/<task ID>/retry` | `POST /api/tasks/<task ID>/rerun`. The old route takes the same path and answers in its old form. |
| `POST /api/task-actions/preflight` | `POST /api/task-actions/rerun/preflight` |

## The WebSocket

The UI gets live updates over a WebSocket at `/ws`. The protocol is written down in the file `docs/websocket-protocol.md` in the Kanchi repository. This is a short overview.

1. Connect to `ws://<host>/ws`, or `wss://` behind HTTPS. Kanchi does not check the origin of the connection.
2. When authentication is on, send `{"type": "auth", "token": "<access token>"}` as the first message, within 5 seconds. Kanchi answers `{"type": "auth_ok"}`. Older clients send the token in an `Authorization: Bearer` header or in the address (`?token=`). Do not use the address in new clients: addresses end up in logs.
3. Send `{"type": "hello", "protocol": 2, "environment": null}`. Kanchi answers with `hello_ok`. To get only one environment, send `{"queue_patterns": [...], "worker_patterns": [...]}` as `environment`. An environment from `GET /api/environments` works as it is.
4. Load what you show from the REST API.
5. Apply each `batch` that arrives. A batch holds task events, worker events, progress, steps, task actions and workflow runs, in order.

Rules for a client:

- Each event message holds the latest state of its task, worker, action or workflow run. Merge them by their ID. Do not count events: Kanchi can merge messages for a client that falls behind.
- When a `resync` message arrives, load everything again from the REST API.
- Kanchi sends a `heartbeat` when it has sent nothing for 15 seconds. Without a frame for 30 seconds, close the connection and connect again.
- `set_environment` changes the environment of the connection.
- After a reconnect, load everything again. Kanchi does not keep messages for a client that is not connected.

A client that sends no `hello` speaks version 1, the protocol of Kanchi 2.1. Version 1 sends one message per frame, does not filter by environment and sends no heartbeat.

Close codes:

| Code | Meaning |
| --- | --- |
| 1013 | Too many connections (`MAX_WS_CLIENTS`) |
| 4401 | The sign-in failed or is missing, or the session ended: the user signed out, or the session expired. Get a new token and connect again. |
| 4408 | The client did not read fast enough |

`GET /api/websocket/message-types` lists the message types.

## Limits

- A Kanchi process that does not read events sends no live updates. [Ingest and health](/docs/ingest/) tells you more.
- Kanchi has no roles. An access token can do everything that a user can do in the UI.
