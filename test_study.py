import csv
import gzip
import json
import unittest
from collections import Counter
from datetime import datetime
from math import isclose

from audit import picks
from fetch import COLUMNS, ROOT, SNAPSHOT
from prepare import POLICIES, WEEK, classify, local, metrics, study


class Dispatch(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = json.loads((ROOT / "web/study.json").read_text())
        cls.rows = cls.data["rows"]
        with gzip.open(SNAPSHOT, "rt") as f:
            cls.raw = list(csv.DictReader(f))

    def test_frozen_input_and_exclusions(self):
        self.assertEqual(list(self.raw[0]), COLUMNS)
        self.assertEqual(Counter(r["created_date"][:7] for r in self.raw),
                         {"2025-01": 16592, "2025-02": 17830, "2025-03": 19140,
                          "2025-04": 18167, "2025-05": 19177})
        total = sum(self.data[k]["n"] for k in ("train", "test"))
        self.assertEqual(total + sum(self.data["excluded"].values()), len(self.raw))

    def test_deterministic_refit(self):
        self.assertEqual(study(), self.data)

    def test_label_maturity_and_timezones(self):
        created = self.raw[0]["created_date"]
        threshold = local(created).timestamp() + WEEK
        self.assertEqual(classify(created, "", threshold - 1), "immature")
        self.assertEqual(classify(created, "", threshold), (None, 1))
        self.assertEqual(classify("", "", threshold), "missing_creation")
        self.assertEqual(classify(created, "invalid", threshold), "invalid_time")
        self.assertEqual(classify(created, "2025-01-01T00:00:00", threshold), "impossible_closure")
        self.assertEqual(classify(created, "2025-01-08T00:02:00", threshold), (168, 0))
        self.assertEqual(classify("2025-03-08T03:00:00", "2025-03-15T03:00:00",
                                  local("2025-04-01").timestamp()), (167, 0))

    def test_split_and_order(self):
        self.assertLess(local(self.data["train"]["end"]).timestamp() + WEEK,
                        local(self.data["test"]["start"]).timestamp())
        times = [r[0] for r in self.rows]
        self.assertEqual(times, sorted(times))
        self.assertEqual(len({t[:10] for t in times}), 61)

    def test_exported_labels_against_source(self):
        # April and May have constant UTC offset across every seven-day label window.
        expected = []
        for r in self.raw:
            created = datetime.fromisoformat(r["created_date"])
            if created.month < 4:
                continue
            closed = datetime.fromisoformat(r["closed_date"]) if r["closed_date"] else None
            if closed is None or closed >= created:
                expected.append((r["created_date"][:19], r["complaint_type"], r["borough"].title(),
                                 int(closed is None or (closed-created).total_seconds() > WEEK)))
        self.assertEqual(expected, [(r[0], self.data["categories"][r[1]], self.data["boroughs"][r[2]],
                                     r[4]) for r in self.rows])

    def test_scores_independent_of_outcomes(self):
        scores = {}
        for created, problem, borough, _, _, *predictions in self.rows:
            stamp = datetime.fromisoformat(created)
            features = (problem, borough, stamp.weekday(), stamp.hour // 4)
            self.assertEqual(scores.setdefault(features, predictions), predictions)
            self.assertTrue(all(0 <= p <= 1 for p in predictions))

    def test_capacity_and_ties(self):
        for key, index in POLICIES.items():
            for limit in (1, 50, 200, 2000):
                chosen = picks(self.rows, index, limit)
                actual = metrics(self.rows, index, limit)
                self.assertEqual(len(chosen), actual["selected"])
                self.assertEqual(sum(self.rows[i][4] for i in chosen), actual["hits"])
            self.assertEqual(metrics(self.rows, index), self.data["metrics"][key])
            self.assertEqual(metrics(self.rows, index, 0)["precision"], None)

    def test_calibration_and_drift(self):
        for key, index in POLICIES.items():
            result = self.data["metrics"][key]
            if index is None:
                self.assertIsNone(result["brier"])
                continue
            self.assertEqual(sum(b["n"] for b in result["bins"]), len(self.rows))
            self.assertAlmostEqual(sum(b["n"] * (b["actual"] or 0) for b in result["bins"]),
                                   self.data["test"]["late"])
            self.assertTrue(isclose(sum((r[4]-r[index])**2 for r in self.rows)/len(self.rows),
                                    result["brier"]))
        for sample in ("train", "test"):
            self.assertAlmostEqual(sum(d[sample] for d in self.data["drift"]), 1)
