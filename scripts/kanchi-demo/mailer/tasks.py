"""Mailer: the receipt after a charge."""

import random
import time

from demo_celery import app


@app.task(name="mailer.tasks.send_receipt")
def send_receipt(invoice, locale="en"):
    time.sleep(random.uniform(0.08, 0.35))
    return {"invoice": invoice, "template": f"receipt.{locale}", "sent": True}
