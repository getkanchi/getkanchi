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
- make, change and delete workflows, Slack webhooks and environments
- change the retention settings and delete data

A web page in your browser can do the same:

- `ALLOWED_ORIGINS` is empty by default, and then Kanchi allows every origin. A page on any site can call the API of a Kanchi that your browser reaches, for example on `localhost`, and read the answers.
- The WebSocket at `/ws` does not check the origin of a connection.
- Without `ALLOWED_HOSTS`, Kanchi answers every host name. A page can reach it through a name that points at `127.0.0.1`.

Only authentication stops this. A page on another site has no access token, so with authentication on it gets HTTP 401.

The Docker image listens on all addresses of the container. When authentication is off and Kanchi listens on an address that is not a loopback address, Kanchi writes this warning at each start:

```
Authentication is OFF and Kanchi listens on every network interface (0.0.0.0:8765).
In a container that is normal: who can reach it depends on how the port is
published (docker run -p, Compose ports, a Kubernetes Service or Ingress), which
Kanchi cannot see. Anyone who can reach this port can, without signing in:
```

Kanchi still starts. The warning lists what such a person can do, and tells you to turn on authentication, or to publish the port on `127.0.0.1` only. The compose file in the Kanchi repository publishes ports 8765 and 3000 on every interface of the machine. To keep them on your own computer, change `"8765:8765"` to `"127.0.0.1:8765:8765"`, and the same for 3000.

## Before you expose Kanchi

Do all of these before you publish the port beyond your own computer:

1. Turn on authentication with at least one sign-in method.
2. Set a fixed `SESSION_SECRET_KEY`.
3. If you use Google or GitHub sign-in, set `ALLOWED_EMAIL_PATTERNS`. Without it, every Google or GitHub account can sign in.
4. Set `ALLOWED_HOSTS` to the host names of Kanchi.
5. Set `ALLOWED_ORIGINS` to the address people open, for example `https://kanchi.example.com`.
6. Put Kanchi behind a proxy with HTTPS. Kanchi itself serves only HTTP.
7. Set `METRICS_AUTH_TOKEN`, or block `/metrics` in the proxy.

An example `.env` file for basic sign-in:

```
AUTH_ENABLED=true
AUTH_BASIC_ENABLED=true
BASIC_AUTH_USERNAME=admin
BASIC_AUTH_PASSWORD_HASH='pbkdf2_sha256$260000$...'
SESSION_SECRET_KEY=paste-the-output-of-openssl-rand-hex-32
ALLOWED_HOSTS=kanchi.example.com,localhost,127.0.0.1
ALLOWED_ORIGINS=https://kanchi.example.com
METRICS_AUTH_TOKEN=paste-another-random-value
```

Add each variable to the `environment` section of the `compose.yaml` from [Start](/docs/), for example `AUTH_ENABLED: ${AUTH_ENABLED}`. The `docker-compose.yaml` in the Kanchi repository passes most of them already. `METRICS_AUTH_TOKEN` is not one of them: add `METRICS_AUTH_TOKEN: ${METRICS_AUTH_TOKEN}` there.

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

The hash contains `$` signs. Docker Compose reads `$` as the start of a variable. In a `.env` file, put the hash in single quotes. In a compose file, write each `$` as `$$`.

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
ALLOWED_EMAIL_PATTERNS=*@example.com,ops@partner.example
```

- **When the list is empty, every Google or GitHub account with a verified e-mail address can sign in.** That is anyone with such an account, not only your team. Kanchi writes a warning at each start while Google or GitHub sign-in is on and the list is empty. Set the list whenever you turn on Google or GitHub sign-in.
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

The WebSocket expects the access token as its first message within 5 seconds, or in an `Authorization: Bearer` header. Kanchi closes a connection without a valid token with code 4401. It also accepts the token in the address (`?token=`), as older versions of the UI sent it. Avoid that in your own clients: addresses end up in the logs of servers and proxies.

Limits:

- Kanchi has no roles. Each user who can sign in can do everything, including reruns and deletes.
- Kanchi has no API keys. A script signs in like a user and sends the access token in the `Authorization: Bearer` header.

```
curl -s -X POST http://localhost:8765/api/auth/basic/login \
  -H 'Content-Type: application/json' \
  -d '{"username": "admin", "password": "your password"}'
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

`ALLOWED_ORIGINS` lists the web origins that can call the API from a browser. An origin is a scheme, a host and a port, for example `https://tools.example.com`.

- When it is empty, Kanchi allows every origin.
- The UI that Kanchi serves comes from the same origin as the API, so it needs no entry. Still, set the list: then a page on another site can no longer read the answers of the API.
- `*` allows every origin, like an empty list.
- The list does not apply to the WebSocket. Kanchi does not check the origin of a WebSocket connection.

`ALLOWED_HOSTS` lists the host names that Kanchi answers. A request with another `Host` header gets the error 400. Include each name that people, proxies and health checks use, and the IP addresses that a probe uses. You can write `*.example.com`.

When it is empty, Kanchi answers every host name. Then a page on another site can point its own name at the address of Kanchi and reach it through your browser (DNS rebinding).

## Security headers

Kanchi adds these headers to each answer:

- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `X-Frame-Options: DENY`, so no other site can show Kanchi in a frame
- `Content-Security-Policy`. The UI may run only its own scripts. API answers may load nothing.
- `Strict-Transport-Security: max-age=31536000`, only on requests that arrived over HTTPS, or with `X-Forwarded-Proto: https`

The policy of the UI also allows Google Fonts, and images from any HTTPS host for the avatars of Google and GitHub users. The pages at `/docs` and `/redoc` may load their files from `cdn.jsdelivr.net`.
