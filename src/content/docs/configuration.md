---
title: Configuration
description: Every environment variable that Kanchi reads, with its default and its effect.
group: Run
order: 1
---

Kanchi reads its settings from environment variables when it starts. This page lists each variable. To change a setting, change the variable and restart Kanchi.

Some settings are not environment variables. You change them in the app: [retention](/docs/retention/) under **Settings**, and the thresholds of [workflows](/docs/automate/).

## How values are read

- A yes/no value is on for `true`, `1`, `yes` or `on`. Upper and lower case do not matter. Other values are off. `DEVELOPMENT_MODE` does not accept `on`.
- A list is a comma-separated text, for example `a.example.com,b.example.com`. Kanchi removes spaces.
- The default is the value that Kanchi uses when the variable is not set. The Docker image sets some variables. The tables show these as "Image".
- For a `KANCHI_` variable, a value that is not a number gives a warning in the log, and Kanchi uses the default. For the other number settings, such as `WS_PORT`, a wrong value stops Kanchi at start.

## Broker and database

| Variable | Default | Effect |
| --- | --- | --- |
| `CELERY_BROKER_URL` | `amqp://guest:guest@localhost:5672//` | The broker to read events from. Use the URL of your workers. Kanchi also sends reruns and workflow retries to this broker. |
| `DATABASE_URL` | `sqlite:///kanchi.db`, relative to the working folder | The database. [Database](/docs/database/) lists the URL forms. A URL whose driver is missing or async, such as `mysql://` or `mysql+aiomysql://`, stops Kanchi at start with one line that names the forms to use. In the image, the default file is `/app/agent/kanchi.db` and is lost when you remove the container. |

## Server

| Variable | Default | Effect |
| --- | --- | --- |
| `WS_HOST` | `localhost`. Image: `0.0.0.0` | The address that the server listens on. When it is not a loopback address and authentication is off, Kanchi writes a warning at start. |
| `WS_PORT` | `8765`. Image: `8765` | The port of the UI, the API, the WebSocket and the metrics |
| `FRONTEND_DIST_DIR` | The `ui` folder next to `app.py`. Image: `/app/agent/ui` | The folder with the built UI files |

If you change `WS_PORT` in a container, also change the port mapping and the health check.

## Paths and URLs

These settings are for a proxy. [Behind a proxy](/docs/behind-a-proxy/) tells you how to use them.

| Variable | Default | Effect |
| --- | --- | --- |
| `KANCHI_ROOT_PATH` | Empty | The path below which the proxy publishes Kanchi, for example `/kanchi` |
| `ASGI_ROOT_PATH` | Empty | The same as `KANCHI_ROOT_PATH`. Kanchi uses it when `KANCHI_ROOT_PATH` is empty. |
| `NUXT_PUBLIC_URL_PREFIX` | Empty | The older name for the path. Kanchi uses it for the root path when the two variables above are empty. It also sets the prefix of the UI files. |
| `NUXT_PUBLIC_API_URL` | Empty | The API address that the UI uses. Empty means the same address as the UI. |
| `NUXT_PUBLIC_WS_URL` | `/ws` | The WebSocket address that the UI uses |
| `NUXT_PUBLIC_FRONTEND_URL` | `/ui` | The address of the UI |
| `KANCHI_PUBLIC_URL` | Empty, then `OAUTH_REDIRECT_BASE_URL` | The address where people open Kanchi, without `/ui`, for example `https://ops.example.com/kanchi`. Slack messages and webhooks link to tasks and issues below it. Without it, they have no links. |

The backend reads the `NUXT_PUBLIC_` variables when a browser loads the UI. You do not need to build the UI again.

## Authentication

[Access](/docs/access/) tells you how to use these settings.

| Variable | Default | Effect |
| --- | --- | --- |
| `AUTH_ENABLED` | `false` | Require a sign-in for the API, the WebSocket and the API description. When it is off, all other authentication settings have no effect. |
| `AUTH_BASIC_ENABLED` | `false` | Allow sign-in with a user name and a password |
| `BASIC_AUTH_USERNAME` | Empty | The user name for basic sign-in |
| `BASIC_AUTH_PASSWORD_HASH` | Empty | The password as a `pbkdf2_sha256` hash |
| `BASIC_AUTH_PASSWORD` | Empty | The password as plain text. Kanchi uses it only when no hash is set. For tests only. |
| `AUTH_GOOGLE_ENABLED` | `false` | Allow sign-in with Google |
| `GOOGLE_CLIENT_ID` | Empty | The client ID of your Google OAuth client |
| `GOOGLE_CLIENT_SECRET` | Empty | The client secret of your Google OAuth client |
| `GOOGLE_OAUTH_SCOPES` | `openid,email,profile` | The scopes that Kanchi asks Google for |
| `AUTH_GITHUB_ENABLED` | `false` | Allow sign-in with GitHub |
| `GITHUB_CLIENT_ID` | Empty | The client ID of your GitHub OAuth app |
| `GITHUB_CLIENT_SECRET` | Empty | The client secret of your GitHub OAuth app |
| `GITHUB_OAUTH_SCOPES` | `read:user,user:email` | The scopes that Kanchi asks GitHub for |
| `OAUTH_REDIRECT_BASE_URL` | Empty | The public address of Kanchi, for example `https://kanchi.example.com`. Google and GitHub sign-in need it. |
| `OAUTH_STATE_TTL_MINUTES` | `5` | How long a sign-in with Google or GitHub can take |
| `ALLOWED_EMAIL_PATTERNS` | Empty | A list of e-mail patterns, for example `*@example.com`. When it is empty, Kanchi refuses each Google and GitHub sign-in. |
| `OAUTH_ALLOW_ANY_EMAIL` | `false` | With `true` and no patterns, each Google or GitHub account with a verified e-mail address can sign in |
| `SESSION_SECRET_KEY` | A new random key at each start | The key that signs sign-in states. Also the default for `TOKEN_SECRET_KEY`. |
| `TOKEN_SECRET_KEY` | The value of `SESSION_SECRET_KEY` | The key that signs access and refresh tokens |
| `ACCESS_TOKEN_LIFETIME_MINUTES` | `30` | How long an access token is valid |
| `REFRESH_TOKEN_LIFETIME_HOURS` | `24` | How long a refresh token is valid |
| `SESSION_MAX_LIFETIME_HOURS` | `168` | The longest time from sign-in to the end of a session. Refreshing cannot extend it. |

When `SESSION_SECRET_KEY` is empty or `change-me`, Kanchi makes a new random key at each start. Then each restart signs out all users. Set a fixed key in production:

```
openssl rand -hex 32
```

## Browser access and metrics

| Variable | Default | Effect |
| --- | --- | --- |
| `ALLOWED_ORIGINS` | Empty, which allows the same origin only | The web origins that can call the API, make changes and open the WebSocket from a browser, for example `https://tools.example.com`. A request that changes something from another origin gets the error 403. `*` allows each origin, without credentials. |
| `CORS_ALLOW_CREDENTIALS` | `true` | Allow browser requests with credentials from the origins in `ALLOWED_ORIGINS`. Kanchi ignores it for `*`. |
| `ALLOWED_HOSTS` | Empty: IP addresses, `localhost`, the bind address and the host names of `KANCHI_PUBLIC_URL`, `OAUTH_REDIRECT_BASE_URL` and `ALLOWED_ORIGINS` | The host names that Kanchi answers. Other names get the error 400, and the log names each refused name once. `*` turns the check off. |
| `FORWARDED_ALLOW_IPS` | `127.0.0.1,::1` | The proxies (addresses, networks or `*`) whose `X-Forwarded-For` and `X-Forwarded-Proto` headers Kanchi believes. Kanchi then counts sign-in failures for the client address. Behind a proxy that is not in the list, Kanchi skips the limit for each address and writes a warning that names this setting. |
| `METRICS_AUTH_TOKEN` | Empty, which makes `/metrics` public | When set, `/metrics` requires `Authorization: Bearer <token>` |

## Ingest

[Ingest and health](/docs/ingest/) tells you how to use these settings.

| Variable | Default | Effect |
| --- | --- | --- |
| `KANCHI_INGEST_QUEUE_SIZE` | `10000` | Events held in memory between the broker and the database |
| `KANCHI_INGEST_BATCH_SIZE` | `500` | The most events written in one transaction |
| `KANCHI_INGEST_BATCH_WAIT_MS` | `200` | The longest wait for a batch to fill before Kanchi writes it |
| `KANCHI_INGEST_WHEN_FULL` | `block` | `block`: a full queue stops reading from the broker. `drop`: Kanchi drops and counts new events. |
| `KANCHI_INGEST_MAX_BLOCK_SECONDS` | RabbitMQ: the value of `KANCHI_EVENT_QUEUE_TTL_SECONDS`. Other brokers: `2` | After this wait for room, Kanchi drops and counts events until there is room |
| `KANCHI_EVENT_QUEUE_TTL_SECONDS` | `300` | How long an event can wait in Kanchi's event queue on the broker. Celery's default is 5 seconds. RabbitMQ only. |
| `KANCHI_EVENT_QUEUE_EXPIRES_SECONDS` | `3600` | RabbitMQ: Kanchi's event queue has a fixed name, made from an installation ID that Kanchi stores in its database and from the database URL, and stays this long after Kanchi disconnects, so a reconnect or a restart continues it. `0`: a new queue for each connection, deleted at disconnect. |
| `KANCHI_EVENT_QUEUE_NAME` | Empty | RabbitMQ: name Kanchi's event queue `celeryev.<name>` instead. You need it only when two installations on one broker use a copy of the same database with the same URL; they would split the events. |
| `KANCHI_EVENT_CLOCK_SKEW_SECONDS` | `300` | An event whose time is more than this ahead of Kanchi's clock, or more than one day behind, gets the time when Kanchi received it |
| `KANCHI_HEALTH_MAX_LAG_SECONDS` | `60` | `/api/health` reports `degraded` when events wait longer than this to be written |

## Queues and stuck tasks

[Queues and stuck tasks](/docs/queues-and-stuck-tasks/) tells you how to use these settings.

| Variable | Default | Effect |
| --- | --- | --- |
| `KANCHI_QUEUES` | Empty | Queues to watch also when no worker consumes them and nothing was sent to them |
| `KANCHI_QUEUE_POLL_SECONDS` | `10` | How often Kanchi reads queue depth. `0` turns it off. |
| `KANCHI_QUEUE_INSPECT_SECONDS` | `300` | How often Kanchi asks each worker for its queues. On Redis, also how often it reads the broker's queues. |
| `KANCHI_QUEUE_INSPECT_TIMEOUT_SECONDS` | `2` | How long Kanchi waits for workers to answer |
| `KANCHI_QUEUE_MAX` | `200` | The most queues that Kanchi tracks |
| `KANCHI_QUEUE_METRICS_MAX_SERIES` | `100` | The most queues with Prometheus series |
| `KANCHI_QUEUE_HISTORY_MINUTES` | `30` | Minutes of depth history kept in memory for each queue |
| `KANCHI_STUCK_CHECK_SECONDS` | `30` | How often Kanchi looks for stuck tasks. `0` turns it off. |
| `KANCHI_STUCK_RUNTIME_MULTIPLIER` | `5` | A task runs too long after this multiple of its 95th percentile run time |
| `KANCHI_STUCK_MIN_SAMPLES` | `20` | Successful runs in the last 7 days that Kanchi needs to use the percentile |
| `KANCHI_STUCK_RUNNING_FLOOR_SECONDS` | `120` | The lowest limit for a running task |
| `KANCHI_STUCK_RUNNING_FALLBACK_SECONDS` | `3600` | The limit for a running task with too few runs |
| `KANCHI_STUCK_RECEIVED_SECONDS` | `600` | The limit for a task that a worker received and did not start |
| `KANCHI_STUCK_SENT_SECONDS` | `600` | The limit for a task that no worker received |
| `KANCHI_STUCK_LOOKBACK_HOURS` | `24` | Kanchi checks only tasks whose latest event is this recent |
| `KANCHI_STUCK_RESUME_GRACE_SECONDS` | `60` | After Kanchi starts or reads events again, how long it judges no task, so that the events of the gap can arrive first |

## Webhooks

[Webhooks](/docs/webhooks/) tells you more.

| Variable | Default | Effect |
| --- | --- | --- |
| `WEBHOOK_ALLOW_HTTP` | `false` | Allow `http://` URLs for the webhook and Slack actions. Kanchi reads it when a configuration is saved, shown or sent. |
| `WEBHOOK_ALLOW_PRIVATE_NETWORKS` | `false` | Allow webhook and Slack URLs on loopback, private, link-local and other addresses that are not public, including cloud metadata. For tests or trusted internal receivers only. Kanchi reads it when a configuration is saved, shown or sent. |

## WebSocket and limits

| Variable | Default | Effect |
| --- | --- | --- |
| `TASK_ACTION_MAX_SELECTION` | `100` | The most tasks in one rerun, resolve or unresolve, and in one page of an issue rerun |
| `MAX_WS_CLIENTS` | `100` | The most WebSocket connections. Kanchi closes more connections with code 1013. |
| `WS_BATCH_INTERVAL_MS` | `100` | How long Kanchi collects messages for a client before it sends them as one frame |
| `WS_CLIENT_QUEUE_SIZE` | `2000` | Messages that can wait for one client. Beyond this, Kanchi merges them, then drops them and tells the client to load again. |
| `WS_SEND_TIMEOUT_SECONDS` | `10` | A send that takes longer closes that client with code 4408 |

## Logging

| Variable | Default | Effect |
| --- | --- | --- |
| `LOG_LEVEL` | `INFO`. Image: `INFO` | `DEBUG`, `INFO`, `WARNING`, `ERROR` or `CRITICAL`, in upper or lower case. Kanchi uses `INFO` for another value and writes a warning. |
| `DEVELOPMENT_MODE` | `false` | Also write the logs of the backend and the UI to `LOG_FILE`. Kanchi empties the file at each start. Accepts `true`, `1` or `yes`. |
| `LOG_FILE` | `kanchi.log` | The log file for development mode, relative to the working folder. In the image, the folder is `/app/agent`. |

## Removed settings

| Variable | Status |
| --- | --- |
| `ENABLE_PICKLE_SERIALIZATION` | Removed. It never had an effect: Celery's event receiver accepts only JSON events. When it is set, Kanchi writes a warning at start and ignores it. |
| `EVENT_BUFFER_SIZE` | Removed. Kanchi read it and never used it. `KANCHI_INGEST_QUEUE_SIZE` sets how many events wait to be written. When it is set, Kanchi writes a warning at start and ignores it. |

The entry point is `app.py`. The older `main.py` is gone; start Kanchi with `python app.py`, as the image does.

Your apps can use pickle for task messages. Celery sends events as JSON by default, and Kanchi reads them. Do not set `event_serializer` to pickle in your workers.

## Docker Compose

The `docker-compose.yaml` in the Kanchi repository reads one more variable:

| Variable | Default | Effect |
| --- | --- | --- |
| `KANCHI_BIND_ADDRESS` | `127.0.0.1` | The host address where Compose publishes the ports. Set `0.0.0.0` to reach Kanchi from other computers, and only with `AUTH_ENABLED=true`. |

It also passes `KANCHI_PUBLIC_URL` through, so links in Slack messages and webhooks point where people open Kanchi. It leaves `OAUTH_REDIRECT_BASE_URL` empty unless you set it.

## Build settings

These variables apply when you build the Docker image from the source code.

| Variable | Default | Effect |
| --- | --- | --- |
| `NUXT_PUBLIC_KANCHI_VERSION` | `dev` | A build argument. The UI shows this version. |
| `NUXT_APP_BASE_URL` | The Dockerfile sets `/ui/` | The path of the UI files. Do not change it. The backend serves the UI at `/ui`. |

```
docker build --build-arg NUXT_PUBLIC_KANCHI_VERSION=v3.0.0 -t kanchi .
```

## The progress SDK

This variable applies to the workers, not to Kanchi.

| Variable | Default | Effect |
| --- | --- | --- |
| `KANCHI_SDK_VERBOSE` | Empty | Set to `1` to log why the SDK did not send an event. [Report progress](/docs/report-progress/) tells you more. |
