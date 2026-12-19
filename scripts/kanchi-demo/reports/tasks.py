"""Reports: the export the data team reads every morning."""

import random
import time

from demo_celery import app


@app.task(name="reports.tasks.build_nightly_export")
def build_nightly_export(day, tables=("orders", "charges", "refunds")):
    time.sleep(random.uniform(2.5, 4.0))
    return {"day": day, "tables": len(tables), "rows": random.randint(180_000, 260_000)}
