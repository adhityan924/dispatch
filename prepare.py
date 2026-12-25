"""Reproduce the held-out DOT queue from the frozen public export."""
import csv
import gzip
import json
from collections import Counter
from datetime import datetime
from hashlib import sha256
from itertools import groupby
from statistics import fmean
from zoneinfo import ZoneInfo

from fetch import COLUMNS, DIGEST, ROOT, SNAPSHOT
from models import fit

LOCAL = ZoneInfo("America/New_York")
EXTRACTED = "2026-12-23"
PURGE, TEST = "2025-03-25", "2025-04-01"
WEEK = 168 * 3600
POLICIES = {"fifo": None, "group": 5, "logit": 6, "boost": 7}


def local(value):
    stamp = datetime.fromisoformat(value)
    if stamp.tzinfo:
        raise ValueError("Expected a floating timestamp")
    stamp = stamp.replace(tzinfo=LOCAL)
    if datetime.fromtimestamp(stamp.timestamp(), LOCAL) != stamp:
        raise ValueError("Nonexistent local timestamp")
    return stamp


def classify(created, closed, as_of):
    if not created:
        return "missing_creation"
    try:
        start = local(created).timestamp()
        stop = local(closed).timestamp() if closed else None
    except ValueError:
        return "invalid_time"
    if start + WEEK > as_of:
        return "immature"
    if stop is not None and (stop < start or stop > as_of):
        return "impossible_closure"
    if PURGE <= created < TEST:
        return "purged"
    seconds = stop - start if stop is not None else None
    return (None if seconds is None else round(seconds / 3600, 6),
            int(seconds is None or seconds > WEEK))


def load():
    data = gzip.decompress(SNAPSHOT.read_bytes())
    if sha256(data).hexdigest() != DIGEST:
        raise ValueError("Snapshot differs from the pinned source")
    source = csv.reader(data.decode().splitlines())
    if next(source) != COLUMNS:
        raise ValueError("Unexpected fields")
    train, test, excluded = [], [], Counter()
    as_of = datetime.fromisoformat(EXTRACTED + "T00:00:00+00:00").timestamp()
    for created, closed, problem, borough in source:
        outcome = classify(created, closed, as_of)
        if isinstance(outcome, str):
            excluded[outcome] += 1
            continue
        stamp = local(created)
        features = (problem or "Unspecified", borough.title() or "Unspecified",
                    stamp.weekday(), stamp.hour // 4)
        sample = (stamp.isoformat()[:19], features, *outcome)
        (train if created < TEST else test).append(sample)
    return train, test, dict(excluded)


def summary(samples):
    return dict(start=samples[0][0][:10], end=samples[-1][0][:10], n=len(samples),
                late=sum(s[3] for s in samples), missing=sum(s[2] is None for s in samples))


def metrics(rows, column, capacity=50):
    chosen = []
    for _, day in groupby(rows, key=lambda r: r[0][:10]):
        queue = list(day)
        if column is not None:
            queue.sort(key=lambda r: -r[column])
        chosen.extend(queue[:capacity])
    hits = sum(r[4] for r in chosen)
    bins, brier = [], None
    if column is not None:
        brier = fmean((r[4] - r[column])**2 for r in rows)
        buckets = [[] for _ in range(10)]
        for r in rows:
            buckets[min(9, int(10 * r[column]))].append(r)
        for items in buckets:
            bins.append(dict(n=len(items), predicted=fmean(r[column] for r in items) if items else None,
                             actual=fmean(r[4] for r in items) if items else None))
    late = sum(r[4] for r in rows)
    return dict(selected=len(chosen), hits=hits, precision=hits/len(chosen) if chosen else None,
                recall=hits/late if late else None, brier=brier, bins=bins)


def study():
    train, test, excluded = load()
    predict = fit((x, late) for _, x, _, late in train)
    categories = sorted({x[0] for _, x, _, _ in train + test})
    boroughs = sorted({x[1] for _, x, _, _ in train + test})
    probabilities = {x: predict(x) for x in {row[1] for row in test}}
    rows = [[when, categories.index(x[0]), boroughs.index(x[1]), hours, late, *probabilities[x]]
            for when, x, hours, late in test]
    original = Counter(x[0] for _, x, _, _ in train)
    observed = Counter(x[0] for _, x, _, _ in test)
    drift = [dict(name=k, train=original[k]/len(train), test=observed[k]/len(test)) for k in categories]
    results = {k: metrics(rows, v) for k, v in POLICIES.items()}
    return dict(agency="DOT", source="https://data.cityofnewyork.us/d/erm2-nwe9/",
                extracted=EXTRACTED, train=summary(train), test=summary(test), excluded=excluded,
                categories=categories, boroughs=boroughs, rows=rows, metrics=results, drift=drift)


if __name__ == "__main__":
    result = study()
    print(result["train"], result["test"], result["excluded"])
    for name, values in result["metrics"].items():
        print(name, {k: v for k, v in values.items() if k != "bins"})
    output = ROOT / "web/study.json"
    output.with_suffix(".tmp").write_text(json.dumps(result, allow_nan=False, separators=(",", ":"))+"\n")
    output.with_suffix(".tmp").replace(output)
