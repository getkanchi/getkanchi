"""The Celery app behind the website's screenshots: a small shop's workers.

`pnpm capture:kanchi` starts eight workers of this app against a Redis it runs in Docker
(`celery -A demo_celery worker -n billing-1@pod -Q billing -E ...`), and
`kanchi-marketing-seed.py traffic` sends them work. The tasks sleep for a believable time and
return or raise what such tasks would. What they do can be switched at run time through keys in
the broker's Redis (see FLAGS), so one capture can show a calm hour and then a payment gateway
that stops answering.

Workers and senders report node names such as `billing-1@pod`, never this machine's name: the
pictures are published.
"""

import os
import socket

# Celery names a process that sends tasks `gen<pid>@<hostname>` (in task-sent events and the
# message's origin header). Pin the host part so the pictures never show the machine's name:
# before Celery is imported for a sender, and in Celery's own copy for a worker, whose command
# line imported Celery first.
socket.gethostname = lambda: "pod"

import celery.utils.nodenames  # noqa: E402
from celery import Celery  # noqa: E402

celery.utils.nodenames.gethostname = socket.gethostname

BROKER_URL = os.environ.get("CELERY_BROKER_URL", "redis://127.0.0.1:6379/0")

app = Celery(
    "shop",
    broker=BROKER_URL,
    include=[
        "billing.tasks",
        "cleanup.tasks",
        "mailer.tasks",
        "media.tasks",
        "reports.tasks",
        "search.tasks",
        "sync.tasks",
    ],
)
app.conf.update(
    # Kanchi reads these events; task-sent carries the queue.
    worker_send_task_events=True,
    task_send_sent_event=True,
    task_routes={
        "billing.tasks.*": {"queue": "billing"},
        "cleanup.tasks.*": {"queue": "cleanup"},
        "mailer.tasks.*": {"queue": "mailer"},
        "media.tasks.*": {"queue": "media"},
        "reports.tasks.*": {"queue": "reports"},
        "search.tasks.*": {"queue": "search"},
        "sync.tasks.*": {"queue": "sync"},
    },
    task_default_queue="default",
    worker_prefetch_multiplier=1,
    broker_connection_retry_on_startup=True,
    result_backend=None,
    task_ignore_result=True,
    timezone="UTC",
)

# Switches the capture script sets in Redis while the workers run.
FLAGS = {
    # payments.internal answers every charge after about 12 s, so a charge with the usual 10 s
    # timeout fails with GatewayTimeout (after two retries) and one with 30 s goes through.
    "gateway_slow": "kanchi-demo:gateway-slow",
    # The ERP takes an order batch and does not answer: push_order_updates runs for 15 minutes.
    "erp_slow": "kanchi-demo:erp-slow",
    # The CRM answers 429 to every page.
    "crm_limited": "kanchi-demo:crm-limited",
}

_redis = None


def flag(name: str) -> bool:
    """Whether one of FLAGS is set in the broker's Redis."""
    global _redis
    if _redis is None:
        import redis

        _redis = redis.Redis.from_url(BROKER_URL)
    try:
        return bool(_redis.exists(FLAGS[name]))
    except Exception:  # noqa: BLE001 - a demo task carries on without its switch
        return False
