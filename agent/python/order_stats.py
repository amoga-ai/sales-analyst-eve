# agent/python/order_stats.py: Reads a Woo orders CSV from the data folder and prints order stats as JSON.
import json
import os
import sys

import pandas as pd

# The file name arrives as a plain argument, so it needs no JSON quoting on Windows.
file_name = sys.argv[1]
# Only files in the data folder can be read.
path = os.path.join("data", os.path.basename(file_name))
df = pd.read_csv(path)

result = {
    "order_count": int(len(df)),
    "total_sales": round(float(df["total"].sum()), 2),
    "average_order_value": round(float(df["total"].mean()), 2),
    "pending_count": int((df["status"] == "pending").sum()),
}
print(json.dumps(result))