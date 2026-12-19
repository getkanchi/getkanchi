"""Billing: charge a subscription through the payment gateway."""

import random
import time

from demo_celery import app, flag


class GatewayTimeout(Exception):
    """payments.internal did not answer in time."""


def _gateway_answer_seconds() -> float:
    # While payments.internal is slow it answers in 11.5 to 13.5 s: too late for the default
    # 10 s timeout, in time for a longer one.
    if flag("gateway_slow"):
        return random.uniform(11.5, 13.5)
    return random.lognormvariate(-0.35, 0.35)


@app.task(
    name="billing.tasks.charge_subscription",
    autoretry_for=(GatewayTimeout,),
    max_retries=2,
    default_retry_delay=3,
)
def charge_subscription(account, amount, timeout=10.0, invoices=None):
    """Charges `amount` (in cents) to `account`, settling any open `invoices` with it."""
    answer = _gateway_answer_seconds()
    if answer > timeout:
        time.sleep(timeout)
        raise GatewayTimeout(f"No answer from payments.internal after {timeout:.1f} s")
    time.sleep(answer)
    return {
        "charge": f"ch_{random.randrange(16**10):010x}",
        "account": account,
        "amount": amount,
        "status": "paid",
    }
