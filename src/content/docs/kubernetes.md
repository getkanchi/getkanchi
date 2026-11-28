---
title: Kubernetes
description: Deploy Kanchi on Kubernetes with the manifests in the Kanchi repository, and the changes that they need first.
group: Run
order: 5
---

The Kanchi repository has example manifests in the folder `k8s-manifests`. This page tells you what each file does and what to change before you apply them.

## The files

| File | Content |
| --- | --- |
| `deploy.yml` | A Deployment with one Kanchi container on port 8765, with health probes on `/api/health` |
| `service.yml` | A ClusterIP Service `kanchi` on port 8765 |
| `pvc.yml` | A PersistentVolumeClaim `kanchi-data` of 5 GiB, mounted at `/data` |
| `secret.yml` | A Secret `kanchi-secret` with the basic sign-in password |
| `ingress.yml` | An Ingress for one host name, to the Service on port 8765 |

The files contain placeholders in double braces, for example `{{YOUR_K8S_NAMESPACE}}`. Replace each placeholder before you apply a file.

## Change these first

### 1. Keep the data

The Deployment does not set `DATABASE_URL`. Kanchi then writes its SQLite file inside the container, not on the volume. The data is lost when the pod restarts.

For SQLite on the volume, add this to the `env` list of the container:

```yaml
- name: DATABASE_URL
  value: sqlite:////data/kanchi.db
```

For PostgreSQL or MySQL, set the URL of that database. [Database](/docs/database/) lists the URL forms. You then do not need `pvc.yml`.

### 2. Run one pod at a time

Kanchi must run as one instance. Two pods store each event twice and run each workflow twice. Keep `replicas: 1`.

The Deployment uses a rolling update. During an update, the old pod and the new pod run at the same time. Replace the `strategy` block:

```yaml
strategy:
  type: Recreate
```

### 3. Select the access mode of the volume

`pvc.yml` asks for `ReadWriteMany`. For SQLite, use `ReadWriteOnce` on a block volume. SQLite does not work reliably on network file systems such as NFS.

### 4. Set a fixed session key

Without `SESSION_SECRET_KEY`, each pod start signs out all users. Add the key to `secret.yml`:

```yaml
stringData:
  BASIC_AUTH_PASSWORD: "your password"
  SESSION_SECRET_KEY: "output of openssl rand -hex 32"
```

Then add it to the `env` list of the container:

```yaml
- name: SESSION_SECRET_KEY
  valueFrom:
    secretKeyRef:
      name: kanchi-secret
      key: SESSION_SECRET_KEY
```

### 5. Check the sign-in settings

The Deployment turns on authentication with basic sign-in. It reads the password in plain text from the Secret. You can use `BASIC_AUTH_PASSWORD_HASH` instead. [Access](/docs/access/) shows how to make the hash.

To turn off sign-in, set `AUTH_ENABLED` to `"false"`. Then each person who can reach the Service has full access.

### 6. Pin the image

The Deployment uses `getkanchi/kanchi:latest` with `imagePullPolicy: Always`. Each pod start can then pull a new version and run its migrations. Use a version tag, for example `getkanchi/kanchi:2.1.0`.

## Apply

```
kubectl apply -f k8s-manifests/secret.yml
kubectl apply -f k8s-manifests/pvc.yml
kubectl apply -f k8s-manifests/deploy.yml
kubectl apply -f k8s-manifests/service.yml
kubectl apply -f k8s-manifests/ingress.yml
```

Without an Ingress, forward the port of the Service:

```
kubectl -n <namespace> port-forward service/kanchi 8765:8765
```

Then open `http://localhost:8765/ui`.

## The Ingress

- The file sets the class with the annotation `kubernetes.io/ingress.class`. Kubernetes replaced this annotation with the field `spec.ingressClassName`. Use the field if your controller needs it.
- The file turns off the HTTPS redirect for ingress-nginx. Add a `tls` section and remove these annotations to serve HTTPS.
- The WebSocket at `/ws` must pass through the Ingress. ingress-nginx passes WebSockets without more settings.
- To publish Kanchi below a path, read [Behind a proxy](/docs/behind-a-proxy/). The Ingress must then remove the path before it forwards a request.

## Allowed hosts and probes

When you set `ALLOWED_HOSTS`, Kanchi answers only those host names. The probes of the kubelet send the IP address of the pod as the host name. Kanchi then rejects them and Kubernetes restarts the pod.

Add a `Host` header with an allowed name to both probes:

```yaml
livenessProbe:
  httpGet:
    path: /api/health
    port: 8765
    httpHeaders:
      - name: Host
        value: localhost
```

Then include `localhost` in `ALLOWED_HOSTS`. Do the same for `readinessProbe`.
