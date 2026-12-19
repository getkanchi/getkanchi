---
title: Kubernetes
description: Deploy Kanchi on Kubernetes with the manifests in the Kanchi repository, what they set up, and what to replace before you apply them.
group: Run
order: 6
---

The Kanchi repository has example manifests in the folder `k8s-manifests`. They run one Kanchi pod with basic sign-in, HTTPS on the Ingress and SQLite on a volume. This page tells you what each file does and what to replace before you apply them.

The manifests were not applied to a cluster after their last change. Run `kubectl apply --dry-run=server` against your cluster first.

## The files

| File | Content |
| --- | --- |
| `deploy.yml` | A Deployment with one Kanchi container on port 8765, with probes on `/api/health` |
| `service.yml` | A ClusterIP Service `kanchi` on port 8765 |
| `pvc.yml` | A PersistentVolumeClaim `kanchi-data` of 5 GiB, `ReadWriteOnce`, mounted at `/data` |
| `secret.yml` | A Secret `kanchi-secret` with the broker URL, the session key and the password hash |
| `ingress.yml` | An Ingress for one host name, with TLS, to the Service on port 8765 |

## What the manifests set up

- **One pod, `strategy: Recreate`.** Kubernetes stops the old pod before it starts the new one. So two pods never read events or share the SQLite file.
- **SQLite on the volume.** `DATABASE_URL` is `sqlite:////data/kanchi.db`.
- **Secrets in a Secret.** The broker URL, `SESSION_SECRET_KEY` and `BASIC_AUTH_PASSWORD_HASH` come from `kanchi-secret`.
- **Sign-in on.** Basic sign-in with a PBKDF2 password hash.
- **HTTPS only.** The Ingress ends TLS with your certificate and sends HTTP to HTTPS.
- **A restricted container.** The container runs as user 10001, with a read-only root file system, no extra privileges, no capabilities, the default seccomp profile and no service account token. `/tmp` is an `emptyDir`.
- **A host check.** `ALLOWED_HOSTS` has the Ingress host, `localhost` and `127.0.0.1`. The probes send `Host: localhost`, and `kubectl port-forward` uses it too.
- **Client addresses.** `FORWARDED_ALLOW_IPS` names the pod network, where the requests of the ingress controller come from. Kanchi then takes the client address and the scheme from `X-Forwarded-For` and `X-Forwarded-Proto`, so sign-in limits count for each client, not for each ingress pod.
- **Long WebSocket connections.** The Ingress sets read and send timeouts of 3600 seconds for ingress-nginx.

## Placeholders

The files contain placeholders in double braces. Replace each one before you apply a file.

| Placeholder | File | Value |
| --- | --- | --- |
| `{{YOUR_K8S_NAMESPACE}}` | All | The namespace |
| `{{KANCHI_VERSION}}` | `deploy.yml` | The image tag, for example `3.0.0`. Do not use `latest`. |
| `{{YOUR_KANCHI_USER}}` | `deploy.yml` | The user name for basic sign-in |
| `{{YOUR_KANCHI_HOST}}` | `deploy.yml`, `ingress.yml` | The DNS name of Kanchi |
| `{{YOUR_POD_CIDR}}` | `deploy.yml` | The pod network of the cluster, for example `10.244.0.0/16` |
| `{{YOUR_CELERY_BROKER_URL}}` | `secret.yml` | The broker URL, with its credentials |
| `{{YOUR_SESSION_SECRET}}` | `secret.yml` | The output of `openssl rand -hex 32` |
| `{{YOUR_KANCHI_PASSWORD_HASH}}` | `secret.yml` | The password hash. [Access](/docs/access/) shows how to make it. |
| `{{YOUR_K8S_STORAGE_CLASS}}` | `pvc.yml` | The storage class. Remove the line to use the default class. |
| `{{YOUR_INGRESS_CONTROLLER_CLASS}}` | `ingress.yml` | The Ingress class, for example `nginx` |
| `{{YOUR_TLS_SECRET_NAME}}` | `ingress.yml` | A `kubernetes.io/tls` Secret with the certificate, for example from cert-manager |

The annotations in `ingress.yml` are for ingress-nginx. Change them for another controller.

## Apply

```
kubectl apply -f secret.yml -f pvc.yml -f deploy.yml -f service.yml -f ingress.yml
```

Without an Ingress, forward the port of the Service:

```
kubectl -n <namespace> port-forward service/kanchi 8765:8765
```

Then open `http://localhost:8765/ui`.

## Add these if you need them

- **PostgreSQL or MySQL.** Add `DATABASE_URL` to `kanchi-secret`. In `deploy.yml`, replace the plain `DATABASE_URL` value with a `secretKeyRef`. You then do not need `pvc.yml`. [Database](/docs/database/) lists the URL forms.
- **Protected metrics.** Add `METRICS_AUTH_TOKEN` to the Secret and to the `env` list. [Metrics](/docs/metrics/) tells you more.
- **A path prefix.** Set `KANCHI_ROOT_PATH`, for example `/kanchi`. The Ingress can forward the path with or without the prefix. [Behind a proxy](/docs/behind-a-proxy/) tells you more.
- **Google or GitHub sign-in.** `OAUTH_REDIRECT_BASE_URL` is already `https://{{YOUR_KANCHI_HOST}}`. Add the provider settings and `ALLOWED_EMAIL_PATTERNS`. Without the patterns, every Google or GitHub account with a verified e-mail address can sign in. [Access](/docs/access/#e-mail-patterns) tells you more.

## Keep one pod

Keep `replicas: 1`.

On PostgreSQL and MySQL, a second pod does not store events twice: only one pod reads events, and the other one waits. But the second pod sends no live updates and does not know the workers or the queues. A Service sends each browser to any pod, so some browsers get a UI without live data. [Ingest and health](/docs/ingest/) tells you more.

On SQLite, two pods must never run. `Recreate` makes sure of this during a rollout.

## Probes

The probes call `/api/health`. It answers HTTP 200 also when Kanchi cannot reach the broker, and reports this as `"status": "degraded"` in the body. So the probes restart Kanchi only when the server does not answer, not when the broker is down. This is on purpose: a restart does not fix a broker, and a readiness probe that failed would take the UI away when you need it. Kanchi has no such endpoint. Alert on the metrics instead, for example `kanchi_broker_connected` and `kanchi_ingest_oldest_wait_seconds`. [Ingest and health](/docs/ingest/) lists the alerts.

`terminationGracePeriodSeconds` is 30. Before Kanchi stops, it writes the events that it holds, for up to 10 seconds.

## Upgrade from the earlier manifests

- The broker URL moved into `kanchi-secret`, with `SESSION_SECRET_KEY` and `BASIC_AUTH_PASSWORD_HASH`. The hash replaces the plain-text `BASIC_AUTH_PASSWORD`.
- `DATABASE_URL` now points at the volume. If your earlier pod ran without it, its SQLite database was inside the container and was not kept.
- `FORWARDED_ALLOW_IPS` is new, with the placeholder `{{YOUR_POD_CIDR}}`.
- `ALLOWED_HOSTS` is new. It lists the Ingress host, `localhost` and `127.0.0.1`.
- The volume claim asks for `ReadWriteOnce`. An existing `ReadWriteMany` claim keeps working.
- The Ingress uses `spec.ingressClassName` and TLS instead of the old class annotation and plain HTTP.
- The container runs as user 10001 with a read-only root file system. If your nodes cannot run it so, relax the `securityContext` of the container.
