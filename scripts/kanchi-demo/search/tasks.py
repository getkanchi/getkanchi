"""Search: keep the catalogue index current."""

import random
import time

from demo_celery import app


@app.task(name="search.tasks.reindex_catalogue")
def reindex_catalogue(shard, full=False):
    time.sleep(random.uniform(1.8, 4.5))
    if random.random() < 0.03:
        raise ConnectionError("Connection refused by search.internal:9200")
    return {"shard": shard, "documents": random.randint(800, 2400)}
