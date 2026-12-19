"""Cleanup: expire sessions nobody used for a while."""

import random
import time

from demo_celery import app


@app.task(name="cleanup.tasks.expire_old_sessions")
def expire_old_sessions(older_than_days=30):
    time.sleep(random.uniform(0.2, 0.9))
    return {"expired": random.randint(120, 900)}
