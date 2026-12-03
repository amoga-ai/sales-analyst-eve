# agent/python/order_facts.py: Reads a JSON list of orders from standard input and prints the fixed order facts as JSON.
import json
import sys

import pandas as pd

orders = pd.DataFrame(json.loads(sys.stdin.read()))
done = orders[orders["status"] == "completed"]
proc = orders[orders["status"] == "processing"]

facts = {
    "order_count": int(len(orders)),
    "total": round(float(orders["total"].sum()), 2),
    "average": round(float(orders["total"].mean()), 2),
    "highest": round(float(orders["total"].max()), 2),
    "lowest": round(float(orders["total"].min()), 2),
    "completed_count": int(len(done)),
    "completed_total": round(float(done["total"].sum()), 2),
    "processing_count": int(len(proc)),
    "processing_total": round(float(proc["total"].sum()), 2),
    "over_500_count": int((orders["total"] > 500).sum()),
}
print(json.dumps(facts))