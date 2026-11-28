---
title: Access
description: What a default Kanchi install exposes, and how to turn on sign-in with a password, Google or GitHub, limit e-mail addresses, origins and host names, and protect the metrics.
group: Run
order: 4
---

Authentication is off by default. This page tells you what that exposes, and what to set before other people can reach Kanchi.

## What a default install exposes

With the defaults, each person who can reach the port of Kanchi can:

- read each task argument, result and traceback that Kanchi stores
- rerun any task that Kanchi has seen, with arguments that they choose
- make, change and delete workflows, Slack webhooks and webhook endpoints
- resolve and ignore issues
- change the retention settings and delete data

Kanchi limits what a web page in your browser can do:

- By default, only the UI that Kanchi serves can call the API and open the WebSocket. A page from another origin cannot read Kanchi on `localhost`.
- A request that changes something (any method other than GET, HEAD and OPTIONS) from a page on another site gets HTTP 403, so such a page cannot make your browser rerun a task or ignore an issue.
- Kanchi answers only host names it knows (see [Origins and allowed hosts](#origins-and-allowed-hosts)), so a page cannot reach it through a name that it points at `127.0.0.1`.

The Docker image listens on all addresses of the container. When authentication is off and Kanchi listens on an address that is not a loopback address, Kanchi writes this warning at each start:

```
Authentication is OFF and Kanchi listens on every network interface (0.0.0.0:8765).
In a container that is normal: who can reach it depends on how the port is
published (docker run -p, Compose ports, a Kubernetes Service or Ingress), which
Kanchi cannot see. Anyone who can reach this port can, without signing in:
```

Kanchi still starts. The warning lists what such a person can do, and tells you to turn on authentication, or to publish the port on `127.0.0.1` only. The compose file in the Kanchi repository publishes on `127.0.0.1` unless you set `KANCHI_BIND_ADDRESS`.

## Before you expose Kanchi

Do all of these before you publish the port beyond your own computer:

1. Turn on authentication with at least one sign-in method.
2. Set a fixed `SESSION_SECRET_KEY`.
3. Set `ALLOWED_HOSTS` to the host names of Kanchi, or set `KANCHI_PUBLIC_URL` to the address people open.
4. Put Kanchi behind a proxy with HTTPS. Kanchi itself serves only HTTP.
5. Set `METRICS_AUTH_TOKEN`, or block `/metrics` in the proxy.

An example `.env` file for basic sign-in:

```
AUTH_ENABLED=true
AUTH_BASIC_ENABLED=true
BASIC_AUTH_USERNAME=admin
BASIC_AUTH_PASSWORD_HASH='pbkdf2_sha256$260000$...'
SESSION_SECRET_KEY=paste-the-output-of-openssl-rand-hex-32
ALLOWED_HOSTS=kanchi.example.com,localhost
METRICS_AUTH_TOKEN=paste-another-random-value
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

### Failed sign-ins

Kanchi counts failed password sign-ins in a window of 5 minutes:

- After 5 failures for one user name from one address, Kanchi refuses that user name from that address.
- After 50 failures for one user name from any address, Kanchi refuses that user name. This can lock the account for up to 5 minutes.
- After 20 failures from one address, Kanchi refuses each sign-in from that address.

A refused sign-in gets HTTP 429 with a `Retry-After` header, and Kanchi does not check the password. A successful sign-in clears the count for that user name and address. The counts are in memory, for each process.

Kanchi uses the client address that the server sees. It takes the address from `X-Forwarded-For` only when the request comes from an address in `FORWARDED_ALLOW_IPS` (by default `127.0.0.1,::1`, a proxy on the same host). Behind a proxy on another host or in another container, set `FORWARDED_ALLOW_IPS` to the address or network of the proxy. Until you do, every client seems to have the address of the proxy: Kanchi then skips the limit for each address, keeps the limits for each user name, and writes a warning that names the value to set.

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

## E-mail patterns

`ALLOWED_EMAIL_PATTERNS` limits which Google and GitHub accounts can sign in. It is a comma-separated list of patterns. `*` matches any text and `?` matches one character. Upper and lower case do not matter.

```
ALLOWED_EMAIL_PATTERNS=*@example.com,alice@partner.org
```

- When the list is empty, Kanchi refuses each Google and GitHub sign-in. At start, the log tells you so.
- To let each Google or GitHub account sign in, set `OAUTH_ALLOW_ANY_EMAIL=true` and leave the list empty. Kanchi then writes a warning at start.
- The provider must have verified the e-mail address. For Google, Kanchi reads `email_verified`. For GitHub, Kanchi uses the primary address of the account, and only when GitHub verified it. An account without a verified primary address cannot sign in.
- The patterns apply to Google and GitHub accounts only. The basic sign-in user is not compared with them.

## Tokens and sessions

When a user signs in, Kanchi gives an access token and a refresh token.

- The access token is valid for 30 minutes. Set `ACCESS_TOKEN_LIFETIME_MINUTES` to change this.
- The refresh token is valid for 24 hours. Set `REFRESH_TOKEN_LIFETIME_HOURS` to change this.
- When the access token expires, the UI uses the refresh token to get two new tokens.
- A session ends 168 hours (7 days) after the sign-in, also when the user is active. Refreshing cannot extend it. Set `SESSION_MAX_LIFETIME_HOURS` to change this.
- The UI keeps the tokens in the local storage of the browser.
- **Sign out** in the user menu ends the session. Kanchi closes the live connection of that session at once, with code 4401. When a session ends in another way (it expires, or another process signed it out), Kanchi closes its live connections within a minute.

Kanchi signs the tokens with `TOKEN_SECRET_KEY`, or with `SESSION_SECRET_KEY` when that is not set. Without a fixed key, each restart signs out all users.

## What authentication protects

When `AUTH_ENABLED=true`, Kanchi requires a valid access token for each `/api` route and for the WebSocket at `/ws`. These stay open:

- `/api/health`
- the sign-in routes under `/api/auth`
- the UI files under `/ui`

`/docs`, `/redoc` and `/openapi.json` also need a sign-in. A browser has no access token for them. So with basic sign-in, the browser asks for the user name and the password of Kanchi. With Google or GitHub only, get `/openapi.json` with an access token.

`/metrics` has its own token. See below.

The WebSocket expects the access token as its first message within 5 seconds, or in an `Authorization: Bearer` header. Kanchi closes a connection without a valid token with code 4401. Kanchi does not accept a token in the address (`?token=`), because addresses end up in logs; it ignores it and writes a warning.

Limits:

- Kanchi has no roles. Each user who can sign in can do everything, including reruns and deletes.
- Kanchi has no API keys. A script signs in like a user and sends the access token in the `Authorization: Bearer` header. A script sends no `Origin` header, so the check against other sites does not affect it.

```
curl -s -X POST http://localhost:8765/api/auth/basic/login \
  -H 'Content-Type: application/json' \
  -d '{"username": "admin@example.com", "password": "your password"}'
```

The answer contains `tokens.access_token`.

## Protect the metrics

`/metrics` needs no sign-in, also when authentication is on. It shows task names, worker host names and queue names. To protect it, set `METRICS_AUTH_TOKEN` to a random value. Then Prometheus must send it:

```yaml
scrape_configs:
  - job_name: kanchi
    authorization:
      credentials: paste-the-value-of-METRICS_AUTH_TOKEN
    static_configs:
      - targets: ["kanchi:8765"]
```

A request without the token gets HTTP 401.

## Origins and allowed hosts

`ALLOWED_ORIGINS` lists the web origins that can call the API and open the WebSocket from a browser. An origin is a scheme, a host and a port, for example `https://tools.example.com`.

- When it is empty, only the UI that Kanchi serves can do this. The UI comes from the same origin as the API, so it needs no entry.
- Set it only when a page on another origin must call Kanchi, for example a UI on a different host name.
- `*` allows each origin, but without credentials.
- A request that changes something from another site gets HTTP 403 unless its origin is in the list. Kanchi decides this from the `Sec-Fetch-Site` header of the browser, or from `Origin` when a browser does not send that header. A request with neither header does not come from a browser, and Kanchi lets it through.

The WebSocket checks the `Origin` header of each browser. It accepts the origin when its host and port are the same as the `Host` or `X-Forwarded-Host` header, or when the origin is in `ALLOWED_ORIGINS`. It ignores the scheme, because a proxy often ends HTTPS. A client without an `Origin` header, such as a script, is not a browser, and the WebSocket accepts it.

`ALLOWED_HOSTS` lists the host names that Kanchi answers. A request with another `Host` header gets the error 400. Include each name that people, proxies and health checks use. You can write `*.example.com`. `ALLOWED_HOSTS=*` turns the check off.

When it is empty, Kanchi answers:

- IP addresses, such as `127.0.0.1` or the address of a pod that a Kubernetes probe uses
- `localhost` and names that end in `.localhost`
- the bind address (`WS_HOST`), when it is a name
- the host names of `KANCHI_PUBLIC_URL` and `OAUTH_REDIRECT_BASE_URL`
- the host names of the origins in `ALLOWED_ORIGINS`

Other names get the error 400 with a line that says to add the name to `ALLOWED_HOSTS`. The log names each refused host once. This stops DNS rebinding: a page on another site that points its own name at the address of Kanchi.

## Security headers

Kanchi adds these headers to each answer:

- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `X-Frame-Options: DENY`, so no other site can show Kanchi in a frame
- `Content-Security-Policy`. The UI may run only its own scripts. API answers may load nothing.
- `Strict-Transport-Security: max-age=31536000`, only on requests that arrived over HTTPS, or with `X-Forwarded-Proto: https`

The policy of the UI allows the Google fonts that the UI uses and images from any HTTPS host, for the avatars of Google and GitHub users. The pages at `/docs` and `/redoc` may load their files from `cdn.jsdelivr.net`.
