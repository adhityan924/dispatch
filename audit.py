"""Independently rank the exported rows, then slice the global selections."""
import json
from collections import defaultdict
from pathlib import Path

from prepare import load

SCORES = {"FIFO": None, "Group": 5, "Logit": 6, "Boost": 7, "Oracle": 4}


def picks(rows, column, capacity=50):
    days = defaultdict(list)
    for i, row in enumerate(rows):
        days[row[0][:10]].append(i)
    priority = (lambda i: i) if column is None else (lambda i: (-rows[i][column], i))
    return {i for day in days.values() for i in sorted(day, key=priority)[:capacity]}


def main():
    data = json.loads(Path("web/study.json").read_text())
    rows = data["rows"]
    chosen = {name: picks(rows, column) for name, column in SCORES.items()}
    print("All days at 50 slots per day")
    for name, indices in chosen.items():
        hits = sum(rows[i][4] for i in indices)
        missing = sum(rows[i][3] is None for i in indices)
        print(name, "selected", len(indices), "hits", hits, "missing", missing,
              "conservative precision", round((hits-missing)/len(indices), 4))
    print("Logistic regression by month and problem")
    segments = defaultdict(list)
    for i, row in enumerate(rows):
        segments[row[0][:7]].append(i)
        segments[data["categories"][row[1]]].append(i)
    for name, indices in sorted(segments.items(), key=lambda p: -len(p[1])):
        selected = chosen["Logit"].intersection(indices)
        hits = sum(rows[i][4] for i in selected)
        print(name, "n", len(indices), "delayed", sum(rows[i][4] for i in indices),
              "selected", len(selected), "hits", hits)
    print("Logistic regression calibration, score bins of width 0.1")
    for i in range(10):
        group = [row for row in rows if min(9, int(row[6]*10)) == i]
        if group:
            print(i/10, len(group), *(round(sum(r[j] for r in group)/len(group), 4) for j in (6, 4)))
    print("Largest category mix changes")
    for item in sorted(data["drift"], key=lambda d: -abs(d["train"]-d["test"]))[:4]:
        print(item["name"], round(item["train"], 4), round(item["test"], 4))

    print("Historical and holdout delay rates for high-volume problems")
    train, test, _ = load()
    for name in data["categories"]:
        before = [r[3] for r in train if r[1][0] == name]
        after = [r[3] for r in test if r[1][0] == name]
        if len(before) >= 500 and len(after) >= 500:
            print(name, round(sum(before)/len(before), 4), round(sum(after)/len(after), 4))


if __name__ == "__main__":
    main()
