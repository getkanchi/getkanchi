#!/usr/bin/env python3
"""Data for the website's screenshots of Kanchi; scripts/capture-kanchi-screenshots.mjs runs it.

Run it with the Kanchi checkout's Python (`$KANCHI_DIR/agent/.venv/bin/python`), which has
Kanchi's dependencies and Celery. The shop it describes is the Celery app in scripts/kanchi-demo/:
eight workers (`billing-1@pod` ... `sync-3@pod`) and the tasks below.

Steps, in the order the capture runs them:

  history    A back-dated week of runs (8 days) at the rates the live traffic keeps, written into
             the capture's scratch database through Kanchi's own ingest (EventHandler.process_batch),
             so the Dashboard has the earlier days it draws its usual range from.
  traffic    Sends the workers the same work, live, until it is stopped.
  workflows  Slack webhooks (to the capture's mock receiver) and four workflows, through the API.
  send       One-off work: export runs, a burst of CRM rate limits, charges, charges whose
             arguments Celery cuts off, the order batch the capture strands on sync-3.
  flag       Switch the demo tasks' behaviour (see FLAGS in kanchi-demo/demo_celery.py).
  spike      charge_subscription's GatewayTimeout failures of the last 40 minutes, back-dated
             through the same ingest code as `history`.
  consumers  Stop or start the sync queue on sync-1 and sync-2 (Celery remote control).

Every step prints one line of JSON on stdout. Nothing here names this machine or a person.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import random
import signal
import string
import sys
import time
import urllib.error
import urllib.request
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
DEMO_DIR = HERE / "kanchi-demo"
POD = "pod"

# ---------------------------------------------------------------------------------------------
# The shop: what runs, where, how often and for how long. The live tasks in kanchi-demo/ sleep
# for the same times; keep the two in step.
# ---------------------------------------------------------------------------------------------

WORKERS = {
    "billing-1": ["billing"],
    "billing-2": ["billing"],
    "jobs-1": ["mailer", "cleanup", "reports"],
    "media-1": ["media"],
    "search-1": ["search"],
    "sync-1": ["sync"],
    "sync-2": ["sync"],
    "sync-3": ["sync"],
}


def _ref(prefix: str, n: int = 6) -> str:
    return prefix + "".join(random.choices(string.ascii_letters + string.digits, k=n))


# Monthly prices in cents, and how many accounts are on each plan.
PLANS = {1900: 5, 4900: 4, 12900: 2}


def charge_args() -> tuple[list, dict]:
    amount = random.choices(list(PLANS), weights=list(PLANS.values()))[0]
    return [_ref("cus_"), amount], {"timeout": 10.0}


def charge_result(args: list) -> dict:
    return {
        "charge": f"ch_{random.randrange(16**10):010x}",
        "account": args[0],
        "amount": args[1],
        "status": "paid",
    }


@dataclass
class Task:
    name: str
    queue: str
    # Runs a minute at the busiest time of day.
    per_minute: float
    runtime: Callable[[], float]
    args: Callable[[], tuple[list, dict]]
    result: Callable[[list, dict], Any]
    failure: float = 0.0
    error: tuple[str, str, str] | None = None  # module, class, message
    hosts: list[str] = field(default_factory=list)


TASKS = [
    Task(
        "billing.tasks.charge_subscription",
        "billing",
        2.5,
        lambda: random.lognormvariate(-0.35, 0.35),
        charge_args,
        lambda a, k: charge_result(a),
    ),
    Task(
        "mailer.tasks.send_receipt",
        "mailer",
        2.5,
        lambda: random.uniform(0.08, 0.35),
        lambda: ([_ref("in_", 8)], {"locale": random.choice(["en", "en", "de", "fr", "nl"])}),
        lambda a, k: {"invoice": a[0], "template": f"receipt.{k['locale']}", "sent": True},
    ),
    Task(
        "media.tasks.render_thumbnail",
        "media",
        7.0,
        lambda: random.lognormvariate(-0.3, 0.45),
        lambda: ([f"img_{random.randrange(16**8):08x}"], {"sizes": [128, 512]}),
        lambda a, k: {"image": a[0], "variants": 2, "bytes": random.randint(18_000, 96_000)},
    ),
    Task(
        "search.tasks.reindex_catalogue",
        "search",
        0.8,
        lambda: random.uniform(1.8, 4.5),
        lambda: ([f"products-{random.randrange(8)}"], {"full": False}),
        lambda a, k: {"shard": a[0], "documents": random.randint(800, 2400)},
        failure=0.03,
        error=("builtins", "ConnectionError", "Connection refused by search.internal:9200"),
    ),
    Task(
        "sync.tasks.push_order_updates",
        "sync",
        3.5,
        lambda: random.uniform(0.4, 1.8),
        lambda: ([f"ob_{random.randrange(10**6):06d}"], {}),
        lambda a, k: {"batch": a[0], "orders": random.randint(12, 60)},
    ),
    Task(
        "sync.tasks.pull_crm_contacts",
        "sync",
        1.6,
        lambda: random.uniform(0.3, 1.2),
        lambda: ([random.randint(1, 40)], {}),
        lambda a, k: {"page": a[0], "contacts": random.randint(40, 200)},
        failure=0.06,
        error=("sync.tasks", "RateLimited", "CRM answered 429, retry after 30 s"),
    ),
]
for _task in TASKS:
    _task.hosts = [f"{w}@{POD}" for w, queues in WORKERS.items() if _task.queue in queues]

CLEANUP = Task(
    "cleanup.tasks.expire_old_sessions",
    "cleanup",
    0.0,
    lambda: random.uniform(0.2, 0.9),
    lambda: ([], {"older_than_days": 30}),
    lambda a, k: {"expired": random.randint(120, 900)},
    hosts=[f"jobs-1@{POD}"],
)
EXPORT = Task(
    "reports.tasks.build_nightly_export",
    "reports",
    0.0,
    lambda: random.uniform(2.5, 4.0),
    lambda: ([(datetime.now().date() - timedelta(days=1)).isoformat()], {}),
    lambda a, k: {"day": a[0], "tables": 3, "rows": random.randint(180_000, 260_000)},
    hosts=[f"jobs-1@{POD}"],
)
CHARGE = TASKS[0]


def busy(at: datetime) -> float:
    """How busy the shop is at this local time of day, 0.3 at night to 1 mid-afternoon."""
    local = at.astimezone()
    hour = local.hour + local.minute / 60
    return 0.3 + 0.7 * math.exp(-(((hour - 14.5) / 5.0) ** 2))


def poisson(lam: float) -> int:
    if lam <= 0:
        return 0
    limit, k, p = math.exp(-lam), 0, 1.0
    while True:
        p *= random.random()
        if p <= limit:
            return k
        k += 1


# ---------------------------------------------------------------------------------------------
# Tracebacks as the workers report them (Celery 5's tracer around the task's own frame).
# ---------------------------------------------------------------------------------------------


def _line_of(path: Path, needle: str) -> int:
    for number, line in enumerate(path.read_text().splitlines(), start=1):
        if needle in line:
            return number
    return 1


def _celery_dir() -> str:
    import celery

    return str(Path(celery.__file__).resolve().parent)


def traceback_text(task: str, error: tuple[str, str, str], retried: bool = False) -> str:
    module, cls, message = error
    celery_dir = _celery_dir()
    package = task.split(".")[0]
    source = DEMO_DIR / package / "tasks.py"
    function = task.rsplit(".", 1)[1]
    raise_line = _line_of(source, f"raise {cls}")
    code = source.read_text().splitlines()[raise_line - 1].strip()
    frames = [
        (f"{celery_dir}/app/trace.py", 564, "trace_task", "R = retval = fun(*args, **kwargs)"),
        (
            f"{celery_dir}/app/trace.py",
            883,
            "__protected_call__",
            "return self.run(*args, **kwargs)",
        ),
    ]
    if retried:
        frames += [
            (
                f"{celery_dir}/app/autoretry.py",
                60,
                "run",
                "ret = task.retry(exc=exc, **retry_kwargs_for_attempt)",
            ),
            (f"{celery_dir}/app/task.py", 942, "retry", "raise_with_context(exc)"),
            (f"{celery_dir}/app/autoretry.py", 38, "run", "return task._orig_run(*args, **kwargs)"),
        ]
    frames.append((str(source), raise_line, function, code))
    lines = ["Traceback (most recent call last):"]
    for path, line, func, text in frames:
        lines.append(f'  File "{path}", line {line}, in {func}')
        lines.append(f"    {text}")
    qualified = cls if module == "builtins" else f"{module}.{cls}"
    lines.append(f"{qualified}: {message}")
    return "\n".join(lines) + "\n"


def exception_repr(error: tuple[str, str, str]) -> str:
    return f"{error[1]}({error[2]!r})"


GATEWAY_TIMEOUT = (
    "billing.tasks",
    "GatewayTimeout",
    "No answer from payments.internal after 10.0 s",
)


# ---------------------------------------------------------------------------------------------
# Writing back-dated runs through Kanchi's ingest
# ---------------------------------------------------------------------------------------------


class _Quiet:
    """Stands in for the WebSocket connection manager: nobody is connected to this process."""

    def __getattr__(self, name: str) -> Callable[..., None]:
        return lambda *args, **kwargs: None


def kanchi(kanchi_dir: str, database_url: str):
    """Kanchi's EventHandler on the scratch database (migrated), and its TaskEvent model."""
    agent = Path(kanchi_dir).resolve() / "agent"
    if not (agent / "app.py").exists():
        raise SystemExit(f"Not a Kanchi checkout: {agent} has no app.py")
    os.environ["DATABASE_URL"] = database_url
    os.chdir(agent)
    sys.path.insert(0, str(agent))
    import logging

    logging.disable(logging.WARNING)
    from database import DatabaseManager  # type: ignore[import-not-found]
    from event_handler import EventHandler  # type: ignore[import-not-found]
    from models import TaskEvent  # type: ignore[import-not-found]

    db = DatabaseManager(database_url)
    db.run_migrations()
    return EventHandler(db, _Quiet()), TaskEvent


class Writer:
    """Collects events and hands them to EventHandler.process_batch in time order."""

    def __init__(self, handler, task_event, batch: int = 2000):
        self.handler = handler
        self.TaskEvent = task_event
        self.batch = batch
        self.pending: list[Any] = []
        self.written = 0

    def add(self, **fields: Any) -> None:
        self.pending.append(self.TaskEvent(**fields))

    def flush(self) -> None:
        self.pending.sort(key=lambda e: e.timestamp)
        for start in range(0, len(self.pending), self.batch):
            self.written += self.handler.process_batch(self.pending[start : start + self.batch])
        self.pending = []


def add_run(
    w: Writer,
    task: Task,
    at: datetime,
    *,
    host: str | None = None,
    fail: bool | None = None,
    fail_scale: float = 1.0,
    pace: float = 1.0,
    started: bool = True,
) -> None:
    """One run that finished: received at `at`, then started and succeeded or failed."""
    args, kwargs = task.args()
    host = host or random.choice(task.hosts)
    task_id = str(uuid.uuid4())
    runtime = task.runtime() * pace
    wait = random.uniform(0.004, 0.06)
    common = {"task_id": task_id, "task_name": task.name, "hostname": host}
    w.add(
        **common,
        event_type="task-received",
        timestamp=at,
        args=repr(args),
        kwargs=repr(kwargs),
        queue=task.queue,
        routing_key=task.queue,
        root_id=task_id,
    )
    if started:
        w.add(**common, event_type="task-started", timestamp=at + timedelta(seconds=wait))
    end = at + timedelta(seconds=wait + runtime)
    failed = (random.random() < task.failure * fail_scale) if fail is None else fail
    if failed and task.error:
        w.add(
            **common,
            event_type="task-failed",
            timestamp=end,
            exception=exception_repr(task.error),
            traceback=traceback_text(task.name, task.error),
        )
    else:
        w.add(
            **common,
            event_type="task-succeeded",
            timestamp=end,
            runtime=runtime,
            result=repr(task.result(args, kwargs)),
        )


def add_timeout_run(w: Writer, at: datetime, host: str) -> datetime:
    """A charge that timed out three times (Celery retried it twice, 3 s apart). Returns its end."""
    args, kwargs = charge_args()
    task_id = str(uuid.uuid4())
    common = {"task_id": task_id, "task_name": CHARGE.name, "hostname": host}
    route = {"queue": CHARGE.queue, "routing_key": CHARGE.queue, "root_id": task_id}
    error = exception_repr(GATEWAY_TIMEOUT)
    t = at
    for attempt in range(3):
        received = {"args": repr(args if attempt == 0 else tuple(args)), "kwargs": repr(kwargs)}
        eta = (t + timedelta(seconds=3)).isoformat() if attempt else None
        w.add(
            **common,
            **route,
            **received,
            event_type="task-received",
            timestamp=t,
            retries=attempt,
            eta=eta,
        )
        start = t + timedelta(seconds=(3.0 if attempt else 0.0) + random.uniform(0.002, 0.02))
        w.add(**common, event_type="task-started", timestamp=start, retries=attempt)
        end = start + timedelta(seconds=10.0 + random.uniform(0.001, 0.012))
        if attempt < 2:
            w.add(
                **common,
                event_type="task-retried",
                timestamp=end,
                retries=attempt,
                exception=error,
                traceback=traceback_text(CHARGE.name, GATEWAY_TIMEOUT, retried=True),
            )
            t = end + timedelta(seconds=0.003)
        else:
            w.add(
                **common,
                event_type="task-failed",
                timestamp=end,
                retries=attempt,
                exception=error,
                traceback=traceback_text(CHARGE.name, GATEWAY_TIMEOUT, retried=True),
            )
    return end


def cmd_history(opts: argparse.Namespace) -> dict:
    handler, task_event = kanchi(opts.kanchi_dir, opts.database_url)
    w = Writer(handler, task_event)
    random.seed(opts.seed)
    end = datetime.now(UTC).replace(microsecond=0)
    start = end - timedelta(days=opts.days)
    # The Dashboard compares the last hours with the same hours of each of the last 7 days and
    # says so when they hold more failures, or a slower p95 runtime, than any of them. Drawn
    # alike, today would be the worst of the eight days one time in eight, and the calm picture
    # would not be calm. So each earlier day has its own load and pace, and the last day and a
    # bit is an ordinary one: the middle load, a pace below most days, half the failures.
    calm_since = end - timedelta(hours=30)
    days: dict[str, tuple[float, float]] = {}
    t = start
    minutes = 0
    while t < end:
        if t > calm_since:
            load, pace, fail_scale = 1.0, 0.97, 0.5
        else:
            day = t.astimezone().date().isoformat()
            load, pace = days.setdefault(
                day, (random.uniform(0.92, 1.08), random.uniform(0.95, 1.08))
            )
            fail_scale = 1.0
        level = busy(t) * load
        for task in TASKS:
            for _ in range(poisson(task.per_minute * level)):
                at = t + timedelta(seconds=random.uniform(0, 59.9))
                if at < end - timedelta(seconds=10):
                    add_run(w, task, at, fail_scale=fail_scale, pace=pace)
        local = t.astimezone()
        if local.minute % 5 == 0:
            add_run(w, CLEANUP, t + timedelta(seconds=random.uniform(0.0, 0.4)))
        if local.hour == 2 and local.minute == 0:
            add_run(w, EXPORT, t + timedelta(seconds=random.uniform(0.0, 0.4)))
        t += timedelta(minutes=1)
        minutes += 1
        if minutes % 240 == 0:
            w.flush()
    w.flush()
    return {
        "step": "history",
        "events": w.written,
        "from": start.isoformat(),
        "to": end.isoformat(),
    }


def cmd_spike(opts: argparse.Namespace) -> dict:
    """GatewayTimeout failures from `minutes` ago until a minute ago, denser towards now."""
    handler, task_event = kanchi(opts.kanchi_dir, opts.database_url)
    w = Writer(handler, task_event)
    now = datetime.now(UTC)
    first = now - timedelta(minutes=opts.minutes)
    last = now - timedelta(seconds=45)
    span = (last - first).total_seconds() - 40
    hosts = CHARGE.hosts
    ends = []
    for i in range(opts.count):
        # Starts spread with a density that rises towards now (u ** 0.7 puts more near the end).
        u = random.random() ** 0.7
        at = first + timedelta(seconds=u * span)
        ends.append(add_timeout_run(w, at, hosts[i % len(hosts)]))
    w.flush()
    return {"step": "spike", "failures": opts.count, "events": w.written, "from": first.isoformat()}


# ---------------------------------------------------------------------------------------------
# Live work for the workers
# ---------------------------------------------------------------------------------------------


def demo_app(broker_url: str):
    os.environ["CELERY_BROKER_URL"] = broker_url
    sys.path.insert(0, str(DEMO_DIR))
    import demo_celery  # type: ignore[import-not-found]

    return demo_celery


def send(app, task: Task, args=None, kwargs=None) -> str:
    if args is None:
        args, kwargs = task.args()
    return app.send_task(task.name, args=args, kwargs=kwargs or {}).id


PAUSE_SYNC = "kanchi-demo:pause-sync"


def cmd_traffic(opts: argparse.Namespace) -> dict:
    """Sends work at the history's rates until SIGTERM (or SIGINT)."""
    demo = demo_app(opts.broker_url)
    app = demo.app
    import redis

    flags = redis.Redis.from_url(opts.broker_url)
    stopping = False

    def stop(*_: Any) -> None:
        nonlocal stopping
        stopping = True

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    tick = 0.25
    sent = 0
    last_cleanup = None
    print(json.dumps({"step": "traffic", "state": "started"}), flush=True)
    while not stopping:
        now = datetime.now(UTC)
        level = busy(now) * opts.scale
        paused_sync = bool(flags.exists(PAUSE_SYNC))
        for task in TASKS:
            if paused_sync and task.queue == "sync":
                continue
            if random.random() < task.per_minute * level * tick / 60:
                send(app, task)
                sent += 1
        local = now.astimezone()
        if local.minute % 5 == 0 and last_cleanup != (local.hour, local.minute):
            last_cleanup = (local.hour, local.minute)
            send(app, CLEANUP)
        time.sleep(tick)
    return {"step": "traffic", "state": "stopped", "sent": sent}


def cmd_send(opts: argparse.Namespace) -> dict:
    demo = demo_app(opts.broker_url)
    app = demo.app
    ids: list[str] = []
    if opts.what == "exports":
        for _ in range(opts.count):
            ids.append(send(app, EXPORT))
    elif opts.what == "charges":
        for _ in range(opts.count):
            ids.append(send(app, CHARGE))
            time.sleep(opts.gap)
    elif opts.what == "cut-off-charge":
        # A charge that settles a long run of open invoices: Celery reports keyword arguments
        # cut at 1,024 characters (kwargsrepr_maxsize), so Kanchi cannot send them again whole.
        # Every one is 4900 cents, so the cut falls in the same place each run: inside the 16th
        # invoice's id, which Kanchi reads as cut off. (With 12900 it falls inside a key, and
        # Kanchi f959b2cf calls the same cut "unreadable".)
        for _ in range(opts.count):
            args, kwargs = [_ref("cus_"), 4900], {"timeout": 10.0}
            today = datetime.now().date()
            kwargs["invoices"] = [
                {
                    "invoice": _ref("in_", 8),
                    "amount": args[1],
                    "due": (today - timedelta(days=30 * (i + 1))).isoformat(),
                }
                for i in range(30)
            ]
            ids.append(send(app, CHARGE, args, kwargs))
            time.sleep(opts.gap)
    elif opts.what == "rate-limits":
        import redis

        flags = redis.Redis.from_url(opts.broker_url)
        flags.set(demo.FLAGS["crm_limited"], 1, ex=60)
        task = next(t for t in TASKS if t.name.endswith("pull_crm_contacts"))
        for _ in range(opts.count):
            ids.append(send(app, task))
        time.sleep(opts.hold)
        flags.delete(demo.FLAGS["crm_limited"])
    elif opts.what == "stranded-batch":
        # The ERP stops answering while sync-3 alone takes from the sync queue: the batch it
        # takes runs until sync-3 is stopped.
        task = next(t for t in TASKS if t.name.endswith("push_order_updates"))
        ids.append(send(app, task))
    else:
        raise SystemExit(f"Unknown: {opts.what}")
    return {"step": "send", "what": opts.what, "ids": ids}


def cmd_flag(opts: argparse.Namespace) -> dict:
    demo = demo_app(opts.broker_url)
    import redis

    flags = redis.Redis.from_url(opts.broker_url)
    key = PAUSE_SYNC if opts.name == "pause_sync" else demo.FLAGS[opts.name]
    if opts.state == "on":
        flags.set(key, 1)
    else:
        flags.delete(key)
    return {"step": "flag", "name": opts.name, "state": opts.state}


def cmd_consumers(opts: argparse.Namespace) -> dict:
    demo = demo_app(opts.broker_url)
    nodes = [f"{n}@{POD}" for n in opts.workers.split(",")]
    control = demo.app.control
    if opts.action == "stop":
        replies = control.cancel_consumer("sync", destination=nodes, reply=True, timeout=3)
    else:
        replies = control.add_consumer("sync", destination=nodes, reply=True, timeout=3)
    return {"step": "consumers", "action": opts.action, "replies": len(replies or [])}


# ---------------------------------------------------------------------------------------------
# Workflows, through Kanchi's API
# ---------------------------------------------------------------------------------------------


def api(base: str, method: str, path: str, body: Any = None) -> Any:
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(
        base.rstrip("/") + path,
        data=data,
        method=method,
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            text = response.read().decode()
    except urllib.error.HTTPError as error:
        raise SystemExit(f"{method} {path}: {error.code} {error.read().decode()[:400]}") from error
    return json.loads(text) if text else None


def cmd_workflows(opts: argparse.Namespace) -> dict:
    base = opts.api_url
    if opts.switch_off:
        for workflow in api(base, "GET", "/api/workflows"):
            if workflow["name"] == opts.switch_off:
                workflow["enabled"] = False
                api(base, "PUT", f"/api/workflows/{workflow['id']}", {"enabled": False})
        return {"step": "workflows", "switched_off": opts.switch_off}

    hooks = {}
    for channel in ["#payments", "#ops", "#data"]:
        config = api(
            base,
            "POST",
            "/api/action-configs",
            {
                "name": channel,
                "action_type": "slack.notify",
                "config": {"webhook_url": f"{opts.slack_url.rstrip('/')}/{channel[1:]}"},
            },
        )
        hooks[channel] = config["id"]

    def slack(channel: str, template: str) -> dict:
        return {
            "type": "slack.notify",
            "params": {"config_id": hooks[channel], "template": template},
        }

    def name_is(task: str) -> dict:
        return {
            "operator": "AND",
            "conditions": [{"field": "task_name", "operator": "equals", "value": task}],
        }

    workflows = [
        {
            "name": "Alert on failed charges",
            "trigger": {"type": "task.failed"},
            "conditions": name_is(CHARGE.name),
            "actions": [slack("#payments", "{{task_name}} failed: {{exception}} {{task_url}}")],
            "max_executions_per_hour": 120,
        },
        {
            "name": "Retry rate-limited syncs",
            "trigger": {"type": "task.failed"},
            "conditions": {
                "operator": "AND",
                "conditions": [
                    {"field": "exception_type", "operator": "equals", "value": "RateLimited"}
                ],
            },
            "actions": [{"type": "task.retry", "params": {"delay_seconds": 30, "max_retries": 3}}],
        },
        {
            "name": "Worker offline",
            "trigger": {"type": "worker.offline"},
            "actions": [slack("#ops", "{{hostname}} went offline")],
        },
        {
            "name": "Nightly export check",
            "trigger": {"type": "task.succeeded"},
            "conditions": name_is(EXPORT.name),
            "actions": [slack("#data", "The nightly export is ready {{task_url}}")],
        },
    ]
    ids = {}
    # The list shows the newest first: make them in reverse to read them in this order.
    for workflow in reversed(workflows):
        ids[workflow["name"]] = api(base, "POST", "/api/workflows", workflow)["id"]
    return {"step": "workflows", "workflows": ids, "slack": hooks}


# ---------------------------------------------------------------------------------------------


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    sub = parser.add_subparsers(dest="step", required=True)

    def db_args(p: argparse.ArgumentParser) -> None:
        p.add_argument("--kanchi-dir", required=True)
        p.add_argument("--database-url", required=True)

    def broker(p: argparse.ArgumentParser) -> None:
        p.add_argument("--broker-url", required=True)

    p = sub.add_parser("history")
    db_args(p)
    p.add_argument("--days", type=float, default=8.0)
    p.add_argument("--seed", type=int, default=7)
    p.set_defaults(run=cmd_history)

    p = sub.add_parser("spike")
    db_args(p)
    p.add_argument("--minutes", type=float, default=40)
    p.add_argument("--count", type=int, default=96)
    p.set_defaults(run=cmd_spike)

    p = sub.add_parser("traffic")
    broker(p)
    p.add_argument("--scale", type=float, default=1.0)
    p.set_defaults(run=cmd_traffic)

    p = sub.add_parser("send")
    broker(p)
    p.add_argument(
        "what", choices=["exports", "charges", "cut-off-charge", "rate-limits", "stranded-batch"]
    )
    p.add_argument("--count", type=int, default=1)
    p.add_argument("--gap", type=float, default=0.5)
    p.add_argument("--hold", type=float, default=4.0)
    p.set_defaults(run=cmd_send)

    p = sub.add_parser("flag")
    broker(p)
    p.add_argument("name", choices=["gateway_slow", "erp_slow", "crm_limited", "pause_sync"])
    p.add_argument("state", choices=["on", "off"])
    p.set_defaults(run=cmd_flag)

    p = sub.add_parser("consumers")
    broker(p)
    p.add_argument("action", choices=["stop", "start"])
    p.add_argument("--workers", default="sync-1,sync-2")
    p.set_defaults(run=cmd_consumers)

    p = sub.add_parser("workflows")
    p.add_argument("--api-url", required=True)
    p.add_argument("--slack-url")
    p.add_argument("--switch-off")
    p.set_defaults(run=cmd_workflows)

    opts = parser.parse_args()
    print(json.dumps(opts.run(opts)), flush=True)


if __name__ == "__main__":
    main()
