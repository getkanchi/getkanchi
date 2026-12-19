"""Sync: orders out to the ERP, contacts in from the CRM."""

import random
import time

from demo_celery import app, flag


class RateLimited(Exception):
    """The CRM answered 429."""


@app.task(name="sync.tasks.push_order_updates")
def push_order_updates(batch):
    time.sleep(900 if flag("erp_slow") else random.uniform(0.4, 1.8))
    return {"batch": batch, "orders": random.randint(12, 60)}


@app.task(name="sync.tasks.pull_crm_contacts")
def pull_crm_contacts(page, since=None):
    time.sleep(random.uniform(0.3, 1.2))
    if flag("crm_limited") or random.random() < 0.06:
        raise RateLimited("CRM answered 429, retry after 30 s")
    return {"page": page, "contacts": random.randint(40, 200)}
