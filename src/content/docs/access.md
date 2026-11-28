---
title: Access
description: What a default Kanchi install exposes, and how to turn on sign-in with a password, Google or GitHub, email patterns, CORS and allowed hosts.
group: Run
order: 3
---

Authentication is off by default. This page tells you what that exposes, and what to set before other people can reach Kanchi.

## What a default install exposes

With the defaults, each person who can reach the port of Kanchi can:

- read each task argument, result and traceback that Kanchi stores
- rerun any task that Kanchi has seen, with arguments that they choose
- make, change and delete workflows, and read the Slack webhook URLs
- change the retention settings and delete data

The Docker image listens on all addresses of the container. The defaults also allow each web origin and each host name. So a web page that you open in your browser can read Kanchi on `localhost`, and can open its WebSocket.

## Before you expose Kanchi

Do all of these before you publish the port beyond your own computer:

1. Turn on authentication with at least one sign-in method.
2. Set a fixed `SESSION_SECRET_KEY`.
3. Set `ALLOWED_HOSTS` to the host names of Kanchi.
4. Set `ALLOWED_ORIGINS` to the address of Kanchi.
5. Put Kanchi behind a proxy with HTTPS. Kanchi itself serves only HTTP.

An example `.env` file for basic sign-in:

```
AUTH_ENABLED=true
AUTH_BASIC_ENABLED=true
BASIC_AUTH_USERNAME=admin
BASIC_AUTH_PASSWORD_HASH='pbkdf2_sha256$260000$...'
SESSION_SECRET_KEY=paste-the-output-of-openssl-rand-hex-32
ALLOWED_HOSTS=kanchi.example.com,localhost
ALLOWED_ORIGINS=https://kanchi.example.com
```

Add each variable to the `environment` section of `compose.yaml` too, for example `AUTH_ENABLED: ${AUTH_ENABLED}`.

Keep `localhost` in `ALLOWED_HOSTS`. The health check of the container uses it.

## Basic sign-in

Basic sign-in uses one user name and one password.

1. Make a hash of the password. Replace `your password` with the password.

   ```
   KANCHI_BASIC_PASSWORD='your password' python3 - <<'PY'
   import base64, hashlib, os
   password = os.environ["KANCHI_BASIC_PASSWORD"].encode()
   salt = base64.b64encode(os.urandom(16)).decode().strip("=")
   iterations = 260000
   digest = hashlib.pbkdf2_hmac("sha256", password, salt.encode(), iterations)
   print(f"pbkdf2_sha256${iterations}${salt}${base64.b64encode(digest).decode()}")
   PY
   ```

2. Set `AUTH_ENABLED=true` and `AUTH_BASIC_ENABLED=true`.
3. Set `BASIC_AUTH_USERNAME`.
4. Set `BASIC_AUTH_PASSWORD_HASH` to the output of step 1.
5. Restart Kanchi.

The hash contains `$` signs. Docker Compose reads `$` as the start of a variable. In a `.env` file, put the hash in single quotes. In `compose.yaml`, write each `$` as `$$`.

`BASIC_AUTH_PASSWORD` takes the password as plain text. Use it only for a test.

The sign-in page at `/ui/login` shows a **Username** and a **Password** field.

## Google and GitHub sign-in

1. Set `OAUTH_REDIRECT_BASE_URL` to the public address of Kanchi, for example `https://kanchi.example.com`. If you use a path prefix, include it.
2. Register Kanchi with the provider. Use this callback address:

   | Provider | Callback address |
   | --- | --- |
   | Google | `<OAUTH_REDIRECT_BASE_URL>/api/auth/oauth/google/callback` |
   | GitHub | `<OAUTH_REDIRECT_BASE_URL>/api/auth/oauth/github/callback` |

   For Google, make an OAuth client of the type Web application. For GitHub, make an OAuth app.
3. Set `AUTH_ENABLED=true`.
4. For Google, set `AUTH_GOOGLE_ENABLED=true`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
5. For GitHub, set `AUTH_GITHUB_ENABLED=true`, `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`.
6. Set `ALLOWED_EMAIL_PATTERNS`. See the next section.
7. Restart Kanchi.

The sign-in page shows **Continue with Google** or **Continue with GitHub**. A provider shows only when it is turned on and has a client ID and a secret. The sign-in opens in a small window.

## Email patterns

`ALLOWED_EMAIL_PATTERNS` limits who can sign in. It is a comma-separated list of patterns. `*` matches any text and `?` matches one character. Upper and lower case do not matter.

```
ALLOWED_EMAIL_PATTERNS=*@example.com,alice@partner.org
```

- When the list is empty, each Google or GitHub account can sign in.
- Kanchi does not check that the provider verified the email address.
- For GitHub, Kanchi uses the primary email address of the account.
- The patterns also apply to basic sign-in. Kanchi compares the user name with the patterns. With the example above, a basic user named `admin` cannot sign in. Use a user name such as `admin@example.com`.

## Tokens and sessions

When a user signs in, Kanchi gives an access token and a refresh token.

- The access token is valid for 30 minutes. Set `ACCESS_TOKEN_LIFETIME_MINUTES` to change this.
- The refresh token is valid for 24 hours. Set `REFRESH_TOKEN_LIFETIME_HOURS` to change this.
- When the access token expires, the dashboard uses the refresh token to get two new tokens. The new refresh token is valid for the full time again. So a user who uses the dashboard at least once in each 24 hours stays signed in.
- The dashboard keeps the tokens in the local storage of the browser.
- **Sign out** in the user menu ends the session.

Kanchi signs the tokens with `TOKEN_SECRET_KEY`, or with `SESSION_SECRET_KEY` when that is not set. Without a fixed key, each restart signs out all users.

## What authentication protects

When `AUTH_ENABLED=true`, Kanchi requires a valid access token for each `/api` route and for the WebSocket at `/ws`. These stay open:

- `/api/health`
- the sign-in routes under `/api/auth`
- `/metrics`
- the dashboard files under `/ui`
- the API description at `/docs` and `/openapi.json`

Limits:

- Kanchi has no roles. Each user who can sign in can do everything, including reruns and deletes.
- Kanchi has no API keys. A script signs in like a user and sends the access token in the `Authorization: Bearer` header.

```
curl -s -X POST http://localhost:8765/api/auth/basic/login \
  -H 'Content-Type: application/json' \
  -d '{"username": "admin@example.com", "password": "your password"}'
```

The answer contains `tokens.access_token`.

## CORS and allowed hosts

`ALLOWED_ORIGINS` lists the web origins that can call the API from a browser. An origin is a scheme, a host and a port, for example `https://kanchi.example.com`. When it is empty, Kanchi allows each origin. The dashboard comes from the same origin as the API, so it needs no entry.

`ALLOWED_HOSTS` lists the host names that Kanchi answers. A request with another `Host` header gets the error 400. When it is empty, Kanchi answers each host name. Include each name that people, proxies and health checks use. You can write `*.example.com`.

Kanchi does not check the origin of a WebSocket connection. Only authentication protects the WebSocket.
