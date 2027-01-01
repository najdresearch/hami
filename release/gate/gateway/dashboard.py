"""Process-local counters only. No client identifiers, prompts, aliases or event logs."""

import time
from collections import Counter
from threading import Lock


class Stats:
    def __init__(self):
        self.counts = Counter()
        self.lock = Lock()

    def record(self, start, status, mode, aliases=0, metrics=None):
        with self.lock:
            self.counts.update(
                {
                    "Requests": 1,
                    status: 1,
                    mode: 1,
                    "Elapsed ms": round(1000 * (time.monotonic() - start)),
                    "Reversible aliases": aliases,
                }
            )
            if metrics:
                self.counts.update(
                    {
                        "Exact matches": metrics["correct"],
                        "Aliases returned": metrics["returned"],
                    }
                )

    def html(self):
        with self.lock:
            c = self.counts.copy()
        avg = round(c["Elapsed ms"] / max(1, c["Requests"]))
        rows = {
            "Requests": c["Requests"],
            "Completed": c["Completed"],
            "Guard blocks": c["Guard blocks"],
            "Rejected": c["Rejected"],
            "Failed": c["Failed"],
            "Average latency": f"{avg} ms",
            "Reversible aliases": c["Reversible aliases"],
            "Masked runs": c["Mask"],
            "Spoofed runs": c["Spoof"],
        }
        body = "".join(
            f"<article>{key}<strong>{value}</strong></article>"
            for key, value in rows.items()
        )
        return f"""<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><meta http-equiv=refresh content=5>
<title>Hami Gate dashboard</title><style>body{{background:#f3f6f3;color:#123832;font:16px system-ui;max-width:900px;margin:6vh auto;padding:18px}}main{{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}}article{{background:white;padding:24px;border:1px solid #dbe4df;border-radius:16px}}strong{{display:block;font-size:34px;margin-top:10px}}</style>
<h1>Hami Gate dashboard</h1><p>Since startup · Refreshes every five seconds · One request per comparison branch</p>
<main>{body}</main><p>Playground exact restorations among returned aliases · {c["Exact matches"]} / {c["Aliases returned"]}</p>
<p>In-memory totals only. No prompt or response content is recorded here.</p></html>""".encode()
