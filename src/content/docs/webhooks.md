---
title: Webhooks
description: What Kanchi sends to a webhook receiver, how to check the signature, which addresses Kanchi refuses, and what happens when a delivery fails.
group: Use
order: 8
---

The **Webhook** action of a workflow sends an event to a URL as JSON. This page is for the person who writes the receiver. [Workflows](/docs/automate/) tells you how to add the action.

## The request

Kanchi sends one `POST` request for each run of the action. The request has these headers:

| Header | Value |
| --- | --- |
| `Content-Type` | `application/json` |
| `User-Agent` | `Kanchi-Webhook/1` |
| `X-Kanchi-Event` | The trigger, for example `task.failed` |
| `X-Kanchi-Delivery` | A UUID, different for each request |
| `X-Kanchi-Timestamp` | The time of the request, in Unix seconds |
| `X-Kanchi-Signature` | `v1=` and a hexadecimal HMAC. Only when the endpoint has a signing secret. |

The body is one JSON object. This is the body of a **New Issue** workflow:

```json
{
  "version": 1,
  "delivery_id": "4d29052a-bab8-4863-bbe4-452e14f69242",
  "test": false,
  "trigger": "issue.new",
  "event_type": "kanchi-issue-new",
  "occurred_at": "2026-12-02T09:00:48.901976+00:00",
  "sent_at": "2026-12-02T09:00:48.950211Z",
  "workflow": {"id": "fd58e484-c300-4790-944e-62ebb3e1ca52", "name": "New issue to receiver"},
  "task": null,
  "worker": null,
  "issue": {
    "id": 1,
    "url": "https://kanchi.example.com/ui/issues/1",
    "kind": "failure",
    "state": "open",
    "task_name": "proj.charge",
    "exception_type": "GatewayTimeout",
    "message": "Gateway timed out after <n> for order <n>",
    "sample_exception": "GatewayTimeout('Gateway timed out after 30s for order 4711')",
    "culprit": "celeryapp/proj.py in charge",
    "count": 3,
    "first_seen": "2026-12-02T09:00:48.901976+00:00",
    "last_seen": "2026-12-02T09:00:48.904793+00:00",
    "regressed_at": null,
    "regression_count": 0,
    "sample_task_id": "522df5df-4b8d-4aa8-851d-0520ae9c02c5",
    "sample_task_url": "https://kanchi.example.com/ui/tasks/522df5df-4b8d-4aa8-851d-0520ae9c02c5"
  }
}
```

The members that each body has:

| Member | Content |
| --- | --- |
| `version` | `1`, the version of the body format |
| `delivery_id` | The same UUID as `X-Kanchi-Delivery` |
| `test` | `true` when a person sent the request with **Send test** or a workflow test |
| `trigger` | The trigger, the same as `X-Kanchi-Event` |
| `event_type` | The event behind the trigger, for example `task-failed` |
| `occurred_at` | When the event happened |
| `sent_at` | When Kanchi made the request |
| `workflow` | The `id` and the `name` of the workflow |
| `task` | The task, for task triggers and **Task Stuck**. Otherwise `null`. |
| `worker` | `{"hostname": ...}` for worker triggers. Otherwise `null`. |

Some triggers add one more member:

| Trigger | Member | Content |
| --- | --- | --- |
| New Issue, Issue Came Back | `issue` | The issue, as in the example above |
| Task Stuck | `stuck` | `stuck_reason`, `stuck_seconds`, `threshold_seconds`, `threshold_basis`, `p95_runtime`, `since`, `eta` and `hint` |
| Queue Backlog, Queue Backlog Cleared | `queue` | `queue`, `state`, `depth`, `peak_depth`, `threshold`, `clear_below`, `for_minutes`, `above_since`, `backlog_seconds`, `consumers`, `unacked` and `oldest_age_seconds` |

The `task` member has these fields:

```json
{
  "id": "9c3c31e2-0c16-4090-a91e-5b50725c5477",
  "name": "proj.charge",
  "state": "FAILED",
  "exception": "GatewayTimeout('Gateway timed out after 30s for order 4800')",
  "exception_type": "GatewayTimeout",
  "queue": "billing",
  "routing_key": "billing",
  "worker": "w1@docs",
  "root_id": "9c3c31e2-0c16-4090-a91e-5b50725c5477",
  "parent_id": null,
  "retries": 0,
  "runtime": null,
  "url": "https://kanchi.example.com/ui/tasks/9c3c31e2-0c16-4090-a91e-5b50725c5477"
}
```

- With **Include arguments and result**, `task` also has `args`, `kwargs` and `result`.
- With **Include traceback**, `task` also has `traceback`, cut at 8,000 characters.
- When the body is larger than 256 KiB, Kanchi removes `args`, `kwargs`, `result` and `traceback`, and adds `"payload_omitted": "too large"`.
- `queue` and `routing_key` are `null` when Celery did not report them, which is the case without `task-sent` events.
- `url`, `issue.url` and `sample_task_url` are links to Kanchi. They need `KANCHI_PUBLIC_URL` or `OAUTH_REDIRECT_BASE_URL`, or a whole URL in `NUXT_PUBLIC_FRONTEND_URL`. Without any of these, they are `null`.

Ignore members that you do not know, so that a later version of Kanchi can add members.

## Check the signature

Give the endpoint a signing secret. Then each request has `X-Kanchi-Signature`. Kanchi computes it as:

```
v1=hex(HMAC-SHA256(secret, timestamp + "." + body))
```

`timestamp` is the value of `X-Kanchi-Timestamp`. `body` is the request body, byte for byte as you receive it. Do not parse the JSON and encode it again before you check it.

To check a request:

1. Read the body as bytes.
2. Reject the request when `X-Kanchi-Timestamp` is more than 5 minutes from your clock. This stops replays.
3. Compute the HMAC with your copy of the secret.
4. Compare it with `X-Kanchi-Signature` in constant time.

This receiver uses only the Python standard library. It listens on port 9000 and prints each event that has a correct signature.

```python
import hashlib
import hmac
import json
import time
from http.server import BaseHTTPRequestHandler, HTTPServer

SECRET = b"replace-with-your-signing-secret"
MAX_AGE_SECONDS = 300


def is_from_kanchi(headers, body):
    timestamp = headers.get("X-Kanchi-Timestamp", "")
    signature = headers.get("X-Kanchi-Signature", "")
    if not timestamp.isdigit() or abs(time.time() - int(timestamp)) > MAX_AGE_SECONDS:
        return False
    signed = timestamp.encode() + b"." + body
    expected = "v1=" + hmac.new(SECRET, signed, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


class Receiver(BaseHTTPRequestHandler):
    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        if not is_from_kanchi(self.headers, body):
            self.send_response(401)
            self.end_headers()
            return
        event = json.loads(body)
        print(event["trigger"], event["delivery_id"], event["test"], flush=True)
        self.send_response(204)
        self.end_headers()


HTTPServer(("127.0.0.1", 9000), Receiver).serve_forever()
```

To try it on your own computer:

1. Save the code as `receiver.py` and run `python3 receiver.py`.
2. Start Kanchi with `WEBHOOK_ALLOW_HTTP=true` and `WEBHOOK_ALLOW_PRIVATE_NETWORKS=true`. Use these settings for tests only.
3. Add an endpoint with the URL `http://127.0.0.1:9000/kanchi` and the secret `replace-with-your-signing-secret`.
4. Click **Send test** in a webhook action. The receiver prints a line such as `task.failed e5d6e282-aa40-430b-b5d8-9a6755580873 True`. For **Task Stuck** and the queue triggers, the test body has sample `stuck` and `queue` members, so you can test those parts of the receiver too.

A request without a secret has no signature. Anybody who knows the URL can then send a request that looks like it comes from Kanchi.

## Delivery

- A request succeeds when the receiver answers with a status from 200 to 299.
- Kanchi does not follow redirects. A 3xx answer is a failure.
- Kanchi waits at most 5 seconds for the connection and 10 seconds for the whole request.
- Kanchi reads only the status code. It never reads or stores the body of the answer.
- **Kanchi does not retry a failed request.** The workflow run shows the action as failed, for example with `Receiver answered HTTP 500`. Answer quickly, and do slow work after you answer.
- Each request has a new `delivery_id`. Two workflows that send the same event make two requests with different IDs.

To see failed requests, open the workflow and read its execution history.

## Which addresses Kanchi refuses

A webhook makes the Kanchi server send a request to an address that a user typed. So Kanchi limits the addresses. The same rules apply to the URLs of the Slack action:

- The URL must use `https`. Set `WEBHOOK_ALLOW_HTTP=true` to allow `http`.
- Kanchi refuses a host that is or resolves to a loopback, private, link-local, shared, multicast, reserved or unspecified address. This includes `localhost` and the cloud metadata address `169.254.169.254`. Set `WEBHOOK_ALLOW_PRIVATE_NETWORKS=true` to allow them.
- The URL cannot contain a user name, a password or a `#` fragment, and can have at most 2,048 characters.
- Kanchi resolves the host name itself and connects only to the addresses that it checked.
- Kanchi ignores the proxy settings of its environment, for example `HTTPS_PROXY`.

Kanchi checks the URL when you save the endpoint and again at each request.

Use `WEBHOOK_ALLOW_PRIVATE_NETWORKS` only for a receiver that you trust in your own network. With it, each user who can edit workflows can make Kanchi send requests into that network.

## The secret and the URL

Each endpoint has a name that no other endpoint has. Saving a name that is taken gets HTTP 409 with a sentence that says so.

Kanchi stores the URL and the secret in its database. After you save them, the API shows the URL only as its scheme, host and last four characters, and never shows the secret. To change one, enter a new value. Leave the field empty to keep the stored value.
