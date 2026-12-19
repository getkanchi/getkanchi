---
title: Behind a proxy
description: Publish Kanchi through a reverse proxy, at the root of a host or below a path such as /kanchi, with a working WebSocket.
group: Run
order: 5
---

Kanchi serves the UI, the API, the WebSocket and the metrics on one port. This page shows how to publish that port through a reverse proxy, at the root of a host or below a path.

## What the proxy must forward

| Path | Content |
| --- | --- |
| `/` | Sends the browser to `/ui/` |
| `/ui` | The UI |
| `/api` | The API |
| `/ws` | The WebSocket for live updates |
| `/metrics` | The Prometheus metrics |
| `/docs`, `/redoc`, `/openapi.json` | The API description |

The proxy must pass WebSocket upgrades on `/ws`. Without them, the UI loads, but the sidebar shows **Live updates down** and nothing updates by itself.

The proxy must also send the public host name in the `Host` header. `ALLOWED_HOSTS` checks this header.

Kanchi serves only HTTP. Let the proxy handle HTTPS. The UI then connects to the WebSocket with `wss://`. Send `X-Forwarded-Proto` too, so that Kanchi adds the `Strict-Transport-Security` header.

## At the root of a host

An example for nginx, for `https://kanchi.example.com`:

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    listen 443 ssl;
    server_name kanchi.example.com;
    # ssl_certificate and ssl_certificate_key go here.

    location / {
        proxy_pass http://127.0.0.1:8765;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_read_timeout 1h;
    }
}
```

Then set these variables for Kanchi:

```
ALLOWED_HOSTS=kanchi.example.com,localhost,127.0.0.1
ALLOWED_ORIGINS=https://kanchi.example.com
OAUTH_REDIRECT_BASE_URL=https://kanchi.example.com
KANCHI_PUBLIC_URL=https://kanchi.example.com
```

`proxy_set_header Host $host` sends the public host name to Kanchi. `ALLOWED_HOSTS` must contain it, or Kanchi answers `400`. Add each name that people or tools use to reach Kanchi, for example a container or service name. Without `ALLOWED_HOSTS`, Kanchi answers every host name.

The UI and the API have the same origin here, so the UI needs no entry in `ALLOWED_ORIGINS`. Set it to the public origin anyway: when it is empty, Kanchi allows every origin. [Access](/docs/access/#origins-and-allowed-hosts) tells you more.

Kanchi reads the client address from `X-Forwarded-For` only when the request comes from an address in `FORWARDED_ALLOW_IPS`. The default, `127.0.0.1,::1`, fits nginx on the same host. When the proxy runs on another host, in another container or as a Kubernetes ingress, set `FORWARDED_ALLOW_IPS` to its address or network, for example `FORWARDED_ALLOW_IPS=10.0.0.0/8`. Kanchi uses the client address to count failed sign-ins. Until you set it, Kanchi writes a warning that names the value. [Access](/docs/access/) tells you more.

## Below a path

To publish Kanchi at `https://example.com/kanchi`, set the path:

```
KANCHI_ROOT_PATH=/kanchi
```

Kanchi then serves:

- the UI at `/kanchi/ui/`
- the API at `/kanchi/api/`
- the WebSocket at `/kanchi/ws`
- the metrics at `/kanchi/metrics`

The proxy can remove `/kanchi` from the path before it forwards a request, or forward the path as it is. Kanchi answers both. Kanchi adds the path itself when it makes links. To remove the path in nginx, write `proxy_pass` with a slash after the port:

```nginx
location /kanchi/ {
    proxy_pass http://127.0.0.1:8765/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    proxy_read_timeout 1h;
}
```

The `map` block from the example above must also be in the configuration. To forward the path as it is, write `proxy_pass http://127.0.0.1:8765;` without the slash.

If you use Google or GitHub sign-in, include the path in `OAUTH_REDIRECT_BASE_URL`, for example `https://example.com/kanchi`. Register the callback address with the path too. Include the path in `KANCHI_PUBLIC_URL` as well, so that links in Slack messages work.

You do not need to build the UI again. Kanchi adds the path to the addresses in the UI when a browser loads it.

### Older settings

- `NUXT_PUBLIC_URL_PREFIX` is the name of this setting before 2.0. It still works. When it is set, Kanchi also uses it for the addresses of the UI files.
- `ASGI_ROOT_PATH` works the same as `KANCHI_ROOT_PATH`.

Use only `KANCHI_ROOT_PATH` for a new install.

## API and UI on different addresses

By default, the UI calls the API and the WebSocket on its own address. To change this, set:

| Variable | Example |
| --- | --- |
| `NUXT_PUBLIC_API_URL` | `https://api.example.com` |
| `NUXT_PUBLIC_WS_URL` | `wss://api.example.com/ws` |
| `NUXT_PUBLIC_FRONTEND_URL` | `https://kanchi.example.com/ui` |

When you set `ALLOWED_ORIGINS`, include the address of the UI, for example `https://kanchi.example.com`. Otherwise the browser cannot call the API. The WebSocket does not check the origin. Kanchi adds the API and WebSocket addresses to the content security policy of the UI. Most installs do not need these settings.

## When the WebSocket drops

When the connection drops, the UI connects again without a limit. The wait starts at 1 second and doubles up to 30 seconds, with some randomness. When the browser comes back online, or the tab becomes visible, the UI connects at once. After each new connection, the UI loads what it shows again.

Kanchi sends a heartbeat on the WebSocket at least every 15 seconds, also when nothing happens. A proxy read timeout of more than 30 seconds is enough. One hour is safe.

[API](/docs/api/) describes the WebSocket protocol.
