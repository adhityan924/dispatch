"""Verify a bounded, anonymous snapshot against monthly NYC 311 exports."""
import csv
import gzip
from hashlib import sha256
from io import StringIO
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
SNAPSHOT = ROOT / "data/dot.csv.gz"
DIGEST = "b1f1ffe486ed7abd1a24f7c3f96850d7a7704366ffca4f13473f0d92c7d18b75"
COLUMNS = ["created_date", "closed_date", "complaint_type", "borough"]
ENDPOINT = "https://data.cityofnewyork.us/resource/erm2-nwe9.csv"


def query(fields, where):
    options = {"$where": where, "$select": fields}
    if fields != "count(*)":
        options.update({"$order": "created_date,unique_key", "$limit": 50000})
    with urlopen(ENDPOINT + "?" + urlencode(options), timeout=60) as response:
        text = response.read(15_000_001)
    if len(text) > 15_000_000:
        raise ValueError("Monthly extract too large")
    return csv.reader(StringIO(text.decode("utf-8")))


def fetch():
    output = StringIO()
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow(COLUMNS)
    seen = set()
    for month in range(1, 6):
        start, end = f"2025-{month:02d}-01", f"2025-{month+1:02d}-01"
        where = f"agency = 'DOT' and created_date >= '{start}' and created_date < '{end}'"
        header, (total,) = query("count(*)", where)
        fields = ["unique_key", *COLUMNS]
        rows = query(",".join(fields), where)
        if next(rows) != fields or header != ["count"]:
            raise ValueError("Unexpected NYC 311 schema")
        count = 0
        for key, created, closed, problem, borough in rows:
            if not key or key in seen or not start <= created < end:
                raise ValueError("Invalid key or date range")
            seen.add(key)
            writer.writerow([created, closed, problem, borough])
            count += 1
        if not count or count != int(total):
            raise ValueError("Incomplete monthly extract")
        print(start, count, flush=True)
    return output.getvalue().encode()


if __name__ == "__main__":
    data = fetch()
    print(sha256(data).hexdigest())
    if sha256(data).hexdigest() != DIGEST:
        raise ValueError("Source changed. Review differences before updating the study.")
    SNAPSHOT.write_bytes(gzip.compress(data, mtime=0))
