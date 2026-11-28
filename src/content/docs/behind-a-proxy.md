---
title: Behind a proxy
description: Publish Kanchi through a reverse proxy, at the root of a host or below a path such as /kanchi, with a working WebSocket.
group: Run
order: 4
---

Kanchi serves the dashboard, the API, the WebSocket and the metrics on one port. This page shows how to publish that port through a reverse proxy, at the root of a host or below a path.

## What the proxy must forward

| Path | Content |
| --- | --- |
| `/` | Sends the browser to `/ui/` |
| `/ui` | The dashboard |
| `/api` | The API |
| `/ws` | The WebSocket for live updates |
| `/metrics` | The Prometheus metrics |

The proxy must pass WebSocket upgrades on `/ws`. Without them, the dashboard loads, but it shows **Disconnected** and live mode does not update.

Kanchi serves only HTTP. Let the proxy handle HTTPS. The dashboard then connects to the WebSocket with `wss://`.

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
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_read_timeout 1h;
    }
}
```

Then set these variables for Kanchi:

```
ALLOWED_HOSTS=kanchi.example.com,localhost
ALLOWED_ORIGINS=https://kanchi.example.com
OAUTH_REDIRECT_BASE_URL=https://kanchi.example.com
```

`proxy_set_header Host $host` sends the public host name to Kanchi. `ALLOWED_HOSTS` must contain it.

## Below a path

To publish Kanchi at `https://example.com/kanchi`, set the path:

```
KANCHI_ROOT_PATH=/kanchi
```

Kanchi then serves:

- the dashboard at `/kanchi/ui/`
- the API at `/kanchi/api/`
- the WebSocket at `/kanchi/ws`
- the metrics at `/kanchi/metrics`

The proxy must remove `/kanchi` from the path before it forwards a request. Kanchi adds the path itself when it makes links. In nginx, write `proxy_pass` with a slash after the port:

```nginx
location /kanchi/ {
    proxy_pass http://127.0.0.1:8765/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    proxy_read_timeout 1h;
}
```

The `map` block from the example above must also be in the configuration.

If you use Google or GitHub sign-in, include the path in `OAUTH_REDIRECT_BASE_URL`, for example `https://example.com/kanchi`. Register the callback address with the path too.

You do not need to build the dashboard again. Kanchi adds the path to the addresses in the dashboard when a browser loads it.

### Older settings

- `NUXT_PUBLIC_URL_PREFIX` is the name of this setting before 2.0. It still works. When it is set, Kanchi also uses it for the addresses of the dashboard files.
- `ASGI_ROOT_PATH` works the same as `KANCHI_ROOT_PATH`.

Use only `KANCHI_ROOT_PATH` for a new install.

## API and dashboard on different addresses

By default, the dashboard calls the API and the WebSocket on its own address. To change this, set:

| Variable | Example |
| --- | --- |
| `NUXT_PUBLIC_API_URL` | `https://api.example.com` |
| `NUXT_PUBLIC_WS_URL` | `wss://api.example.com/ws` |
| `NUXT_PUBLIC_FRONTEND_URL` | `https://kanchi.example.com/ui` |

Then add the address of the dashboard to `ALLOWED_ORIGINS`. Most installs do not need these settings.

## When the WebSocket drops

When the connection drops, the dashboard tries again five times. The wait doubles each time, from 1 second to 16 seconds. After the fifth failure, it stops and shows **Disconnected**. Reload the page to connect again.

In live mode, each worker heartbeat is a message on the WebSocket. When live mode is off, or when no worker runs, Kanchi sends nothing. The connection can then be quiet for a long time. Set the read timeout of the proxy high, for example one hour.
