---
title: Upgrade
description: Upgrade Kanchi to a new version, and the changes to make between major versions, such as the move of the dashboard to /ui in 2.0.
group: Run
order: 9
---

Kanchi updates its database at start. Most upgrades need only a new image. This page shows the steps, and the changes to make between versions.

## Upgrade with Docker Compose

1. Stop Kanchi.

   ```
   docker compose stop kanchi
   ```

2. Copy the SQLite file. With PostgreSQL or MySQL, use the backup tools of the database.

   ```
   docker compose run --rm kanchi cp /data/kanchi.db /data/kanchi-backup.db
   ```

3. Change the image tag in `compose.yaml`, for example to `getkanchi/kanchi:2.1.0`.
4. Start Kanchi.

   ```
   docker compose up -d
   ```

5. Look for `Database migrations completed` in the log.

   ```
   docker compose logs kanchi
   ```

The images are on Docker Hub as `getkanchi/kanchi` and on GitHub as `ghcr.io/getkanchi/kanchi`. Each release has the tags `2.1.0`, `2.1`, `2` and `latest`. The images are for `linux/amd64` and `linux/arm64`.

Rules:

- Run only one Kanchi while it migrates. Migrations have no lock.
- Kanchi cannot undo a migration. To go back to an older version, restore the backup.
- Read the [changelog](/changelog) for each version between yours and the new one.

## From 2.0 to 2.1

No change is necessary. 2.1 has no new migrations and no new settings.

## From 1.x to 2.0

2.0 serves the dashboard from the backend. The backend, the API, the WebSocket and the dashboard now use one port.

| Before 2.0 | From 2.0 |
| --- | --- |
| A separate dashboard port, often 3000 | The dashboard is at `/ui` on port 8765, for example `http://localhost:8765/ui` |
| A Node server in the container | No Node server. The backend serves built files. |
| `NUXT_PUBLIC_API_URL` and `NUXT_PUBLIC_WS_URL` point to the backend port | Leave them empty and `/ws`. The dashboard then uses its own address. The backend reads them at each page load. |
| `NUXT_PUBLIC_URL_PREFIX` for a path prefix | `KANCHI_ROOT_PATH`. The old name still works. |

Do these steps:

1. Change the port mappings, the proxy rules and the Ingress to port 8765.
2. Change bookmarks to `/ui`. A request to `/` goes to `/ui/`.
3. Remove the dashboard port from health checks. Use `/api/health` on port 8765.
4. If you use a path prefix, set `KANCHI_ROOT_PATH`. [Behind a proxy](/docs/behind-a-proxy/) tells you more.

To keep old links on port 3000, map that port to 8765 as well. The links still need `/ui`.

```yaml
ports:
  - "8765:8765"
  - "3000:8765"
```

2.0 has no new migrations.

For an install from the source code, 2.0 needs Python 3.10 or newer. The file `agent/pyproject.toml` in the repository gives the minimum for each version.

## From older 1.x versions

| Version | Change |
| --- | --- |
| 1.2.0 | `RABBITMQ_URL` became `CELERY_BROKER_URL`. Rename the variable. |
| 1.3.0 | Authentication arrived. It is off by default. |
| 1.3.2 | The health check moved from `/health` to `/api/health`. Change your probes. |
| 1.4.0 | Retention arrived. Automatic cleanup is off until you turn it on. |
| 1.5.0 | Reruns go through a review before Kanchi sends them. |
