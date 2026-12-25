# Dispatch

![Dispatch interface](docs/focus.jpg)

A retrospective review queue for [New York City 311](https://data.cityofnewyork.us/d/erm2-nwe9/) transportation requests. See the [plan](PLAN.md), [architecture](DESIGN.md) and [study notes](DATA.md).

## Run locally

From this directory run `python3 -m http.server 3015 --bind 127.0.0.1 --directory web` and open [Dispatch](http://127.0.0.1:3015/). Stop with Control-C.

## Reproduce

Run from the dispatch directory on Python 3.11 or newer with system timezone data. The shipped study works offline. No installation needed.

- Use `python3 prepare.py` to train and score the bundled extract.
- Use `python3 -m unittest -v` to test the calculations.
- Use `python3 fetch.py` only to check the original monthly extracts against NYC Open Data. The public source may have changed. A mismatch stops the refresh and leaves the study intact.
- Use `python3 audit.py` to recompute the month and problem breakdown, calibration, missing-date sensitivity and leakage ceiling directly from the saved study.
- The raw study data lives in `data/dot.csv.gz` and the browser reads `web/study.json`. Neither file contains exact locations, service request keys or submitter information.

Run `node --test queue.test.mjs` to check the client ranking against the offline study and verify exports.

## Key finding

At 50 reviews per day, logistic regression identified 1,992 delayed cases on the held-out requests. FIFO identified 565. The higher precision came with a coverage gap. Logistic selected no street condition cases even though 1,838 of them had delays. Read the [results and limitations](DATA.md#results-at-50-reviews-per-day) before using the ranking. This independent historical study cannot establish that prioritization reduces delays.

## Open the review desk

Open [Dispatch.html](Dispatch.html) directly in a current desktop browser. It contains the frozen study, client, font and [font license](web/geist.LICENSE.txt). It makes no requests when opened. The source under web/ reads study.json when served. The standalone copy reflects the packaged snapshot.

1. Compare **Logistic regression** and **Oldest first** at the same daily review limit. Compare precision with recall. Try raising capacity to 100.
2. Select a day using the chart or the arrow keys on the day slider. Each square represents one review slot in rank order. Inspect the estimated risk beside the historical outcome. Filter the table by outcome. The export always includes all days and outcomes for the selected policy and limit.
3. Open **Model audit** to inspect calibration and missed cases. Click a policy name to switch. The final column compares each problem's share of intake between training and evaluation, in percentage points.

## Browser verification

The [review desk](docs/desk.jpg) showed 29 of 152 delayed requests on April 16 compared with nine for oldest first. The browser displayed all four policies, the [model audit](docs/audit.jpg) and the [phone layout](docs/mobile.jpg). Changing the review limit to ten and navigating to May 31 selected eight delayed requests. The downloaded default CSV matched all 3,050 selections and 1,992 delays from an independent ranking of the frozen observations.

## Explore the city

In the [map](docs/focus.jpg) select Queens and change Reviews to Missed delays. At 50 reviews per day with logistic regression the group accounts for 1,149 reviews and 2,775 missed delays. Change the limit to see the map and regional comparison update. The [phone view](docs/focus-phone.jpg) includes a keyboard-accessible list. All figures are historical.

## Interface checks

[Desktop](docs/focus.jpg) · [Phone](docs/focus-phone.jpg) · [Earlier interaction](docs/atlas-action.jpg)
