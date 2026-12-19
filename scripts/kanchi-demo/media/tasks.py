"""Media: thumbnails for uploaded product images."""

import random
import time

from demo_celery import app


@app.task(name="media.tasks.render_thumbnail")
def render_thumbnail(image, sizes=(128, 512)):
    time.sleep(random.lognormvariate(-0.3, 0.45))
    return {"image": image, "variants": len(sizes), "bytes": random.randint(18_000, 96_000)}
