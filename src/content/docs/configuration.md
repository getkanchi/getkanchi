---
title: Configuration
description: Every environment variable that Kanchi reads, with its default and its effect.
group: Run
order: 1
---

Kanchi reads its settings from environment variables when it starts. This page lists each variable. To change a setting, change the variable and restart Kanchi.

Some settings are not environment variables. You change them in the app: the failed-task window on the dashboard, and [retention](/docs/retention/) under Workspace settings.

## How values are read

- A yes/no value is on for `true`, `1`, `yes` or `on`. Upper and lower case do not matter. Other values are off. `DEVELOPMENT_MODE` does not accept `on`.
- A list is a comma-separated text, for example `a.example.com,b.example.com`. Kanchi removes spaces.
- The default is the value that Kanchi uses when the variable is not set. The Docker image sets some variables. The table shows these as "Image".

## Broker and database

| Variable | Default | Effect |
| --- | --- | --- |
| `CELERY_BROKER_URL` | `amqp://guest:guest@localhost:5672//` | The broker to read events from. Use the URL of your workers. Kanchi also sends reruns and workflow retries to this broker. |
| `DATABASE_URL` | `sqlite:///kanchi.db` | The database. [Database](/docs/database/) lists the URL forms. In the image, the default file is `/app/agent/kanchi.db` and is lost when you remove the container. |
| `ENABLE_PICKLE_SERIALIZATION` | `false` | Adds pickle to the formats that the Celery client of Kanchi accepts, and logs a warning. In 2.1.0, the event reader still accepts only JSON, so this has no effect on events. |

Your apps can use pickle for task messages. Celery sends events as JSON by default, and Kanchi reads them. Do not set `event_serializer` to pickle in your workers.

## Server

| Variable | Default | Effect |
| --- | --- | --- |
| `WS_HOST` | `localhost`. Image: `0.0.0.0` | The address that the server listens on |
| `WS_PORT` | `8765`. Image: `8765` | The port of the dashboard, the API, the WebSocket and the metrics |
| `FRONTEND_DIST_DIR` | The `ui` folder next to `app.py`. Image: `/app/agent/ui` | The folder with the built dashboard files |

If you change `WS_PORT` in a container, also change the port mapping and the health check.

## Paths and URLs

These settings are for a proxy. [Behind a proxy](/docs/behind-a-proxy/) tells you how to use them.

| Variable | Default | Effect |
| --- | --- | --- |
| `KANCHI_ROOT_PATH` | Empty | The path below which the proxy publishes Kanchi, for example `/kanchi` |
| `ASGI_ROOT_PATH` | Empty | The same as `KANCHI_ROOT_PATH`. Kanchi uses it when `KANCHI_ROOT_PATH` is empty. |
| `NUXT_PUBLIC_URL_PREFIX` | Empty | The older name for the path. Kanchi uses it for the root path when the two variables above are empty. It also sets the prefix of the dashboard files. |
| `NUXT_PUBLIC_API_URL` | Empty | The API address that the dashboard uses. Empty means the same address as the dashboard. |
| `NUXT_PUBLIC_WS_URL` | `/ws` | The WebSocket address that the dashboard uses |
| `NUXT_PUBLIC_FRONTEND_URL` | `/ui` | The address of the dashboard |

The backend reads the `NUXT_PUBLIC_` variables when a browser loads the dashboard. You do not need to build the dashboard again.

## Authentication

[Access](/docs/access/) tells you how to use these settings.

| Variable | Default | Effect |
| --- | --- | --- |
| `AUTH_ENABLED` | `false` | Require a sign-in for the API and the WebSocket. When it is off, all other authentication settings have no effect. |
| `AUTH_BASIC_ENABLED` | `false` | Allow sign-in with a user name and a password |
| `BASIC_AUTH_USERNAME` | Empty | The user name for basic sign-in |
| `BASIC_AUTH_PASSWORD_HASH` | Empty | The password as a `pbkdf2_sha256` hash |
| `BASIC_AUTH_PASSWORD` | Empty | The password as plain text. Kanchi uses it only when no hash is set. |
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
| `ALLOWED_EMAIL_PATTERNS` | Empty | A list of email patterns, for example `*@example.com`. Empty allows every address. |
| `SESSION_SECRET_KEY` | A new random key at each start | The key that signs sign-in states. Also the default for `TOKEN_SECRET_KEY`. |
| `TOKEN_SECRET_KEY` | The value of `SESSION_SECRET_KEY` | The key that signs access and refresh tokens |
| `ACCESS_TOKEN_LIFETIME_MINUTES` | `30` | How long an access token is valid |
| `REFRESH_TOKEN_LIFETIME_HOURS` | `24` | How long a refresh token is valid |

When `SESSION_SECRET_KEY` is empty or `change-me`, Kanchi makes a new random key at each start. Then each restart signs out all users. Set a fixed key in production:

```
openssl rand -hex 32
```

## Browser access

| Variable | Default | Effect |
| --- | --- | --- |
| `ALLOWED_ORIGINS` | Empty, which allows all origins | The web origins that can call the API from a browser, for example `https://kanchi.example.com` |
| `CORS_ALLOW_CREDENTIALS` | `true` | Allow browser requests with credentials from the allowed origins |
| `ALLOWED_HOSTS` | Empty, which allows all host names | The host names that Kanchi answers. Other requests get an error. |

## Limits

| Variable | Default | Effect |
| --- | --- | --- |
| `TASK_ACTION_MAX_SELECTION` | `100` | The maximum number of tasks in one rerun, resolve or unresolve |
| `MAX_WS_CLIENTS` | `100` | Kanchi reads this value but does not use it in 2.1.0 |
| `EVENT_BUFFER_SIZE` | `1000` | Kanchi reads this value but does not use it in 2.1.0 |

## Logging

| Variable | Default | Effect |
| --- | --- | --- |
| `LOG_LEVEL` | `INFO`. Image: `INFO` | `DEBUG`, `INFO`, `WARNING`, `ERROR` or `CRITICAL`. Use capital letters. A value in lower case stops Kanchi at start. |
| `DEVELOPMENT_MODE` | `false` | Also write the logs of the backend and the dashboard to `LOG_FILE`. Kanchi empties the file at each start. Accepts `true`, `1` or `yes`. |
| `LOG_FILE` | `kanchi.log` | The log file for development mode, relative to the working folder. In the image, the folder is `/app/agent`. |

## Build settings

These variables apply when you build the Docker image from the source code.

| Variable | Default | Effect |
| --- | --- | --- |
| `NUXT_PUBLIC_KANCHI_VERSION` | `dev` | A build argument. The dashboard shows this version. |
| `NUXT_APP_BASE_URL` | The Dockerfile sets `/ui/` | The path of the dashboard files. Do not change it. The backend serves the dashboard at `/ui`. |

```
docker build --build-arg NUXT_PUBLIC_KANCHI_VERSION=v2.1.0 -t kanchi .
```

## The progress SDK

This variable applies to the workers, not to Kanchi.

| Variable | Default | Effect |
| --- | --- | --- |
| `KANCHI_SDK_VERBOSE` | Empty | Set to `1` to log why the SDK did not send an event. [Report progress](/docs/report-progress/) tells you more. |
