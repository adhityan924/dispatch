# Study notes

The [city data dictionary](https://data.cityofnewyork.us/Social-Services/311-Service-Requests-from-2020-to-Present/erm2-nwe9/data) defines creation and agency closure dates as floating timestamps. We interpret both in New York local time. [The city renamed Complaint Type to Problem](https://www.nyc.gov/opendata/news/all-news/311-Service-Requests-Updates). The API field remains complaint_type. This independent historical study has no city endorsement.

## Snapshot and exclusions

[fetch.py](fetch.py) selected requests assigned to DOT and created from January 1 through May 31, 2025 inclusive. The extract was collected December 23, 2026 UTC. For each month the script checks an independent count query against the returned rows and checks service keys for uniqueness. Requests are ordered by creation timestamp then public key. The key is discarded. [The frozen CSV](data/dot.csv.gz) contains only the two dates, problem and borough. The script checks the SHA-256 of the uncompressed CSV before replacing the local snapshot. Refreshes can fail as public records change.

| Intake period | Requests used | Delayed | Missing closure |
| --- | ---: | ---: | ---: |
| Jan 1 to Mar 24, training | 49,272 | 10,901 | 695 |
| Apr 1 to May 31, held out | 37,202 | 10,282 | 1,062 |

Of 90,906 requests, 506 had impossible closure times and one had an invalid local timestamp. The seven-day gap from March 25 through March 31 then removed 3,925 usable records. This ensures that every training label had a full observation window before April 1. A missing creation time, invalid timestamp or insufficient follow-up cannot become a negative label.

Delay means no closure recorded within 168 elapsed hours. A closure exactly at the threshold counts as timely. Missing closures count as delayed once the observation window has passed. This is an administrative proxy. A missing date may reflect reporting gaps. The snapshot cannot reconstruct every reopening, reassignment or later correction to problem and borough. These are plausible intake fields, but historical values at creation are unverified. Scores are retrospective and unsuitable for automated decisions.

## How the comparison works

[prepare.py](prepare.py) splits first. [models.py](models.py) fits all models once using only the training rows. Each distinct feature combination is aggregated into counts for fitting. Scores are rounded to seven decimal places before ranking. The UI and default metrics use those same scores.

- FIFO takes the earliest arrivals from each calendar day.
- Group uses the training delay rate by problem, with 20 observations' worth of shrinkage toward the global training rate. Unknown problems receive that global rate.
- Logistic regression uses problem, borough, weekday and four-hour intake window as categorical terms. It starts at the training log odds and runs 16 blockwise Newton passes with a penalty of 5 on each coefficient. Unknown categories contribute zero.
- Boosting fits 40 depth-two classification trees to logistic residuals with second-order weights. Each split compares one category against the rest. Minimum leaf size is 50 requests, regularization is 5 and the learning rate is 0.2.

Closure date, duration, disposition and future demand are excluded from the inputs. No test labels update the fitted models. A daily batch ranks everyone who arrived that day as if scored at arrival. It includes requests closed later that day. This is a ranking comparison with the day's arrivals known, not a simulation of a continuously staffed queue. The study measures neither time saved nor the causal effect of a review.

## Results at 50 reviews per day

Each policy selected 3,050 cases over 61 days. Precision is the fraction of selected cases with delay. Recall is the fraction of all 10,282 delayed cases selected. Brier score is mean squared probability error over the full holdout. Lower is better. FIFO has no probabilities.

| Policy | Delayed cases flagged | Precision | Recall | Brier |
| --- | ---: | ---: | ---: | ---: |
| FIFO | 565 | 18.52% | 5.50% | n/a |
| Group | 1,909 | 62.59% | 18.57% | 0.16130 |
| Logistic | 1,992 | 65.31% | 19.37% | 0.16135 |
| Boosted trees | 1,923 | 63.05% | 18.70% | 0.15865 |

Logistic regression identified 1,427 more delayed cases than FIFO at this staffing limit. In April it identified 996 among 1,500 selections. In May it identified 996 among 1,550. Boosting gave the lowest overall probability error. These measurements come from one historical window. Ranking the models on that same window leaves uncertainty about future performance.

[The audit](audit.py) independently selects rows and examines the following failure modes.

- **Leakage.** Ranking on the actual future delay label would flag 3,050 of 3,050 selected cases. This impossible upper bound is confined to the audit. It has no role in deployment or model fitting.
- **Missing closure dates.** Among logistic selections, 22 have no recorded closure. Counting all 22 as timely lowers precision from 65.31% to 64.59% with selections held fixed. FIFO falls to 15.90%. This sensitivity check changes the evaluation labels only.
- **Coverage.** Logistic selected 1,482 of 1,497 curb condition requests and zero of 14,108 street condition requests. It missed all 1,838 delays in that second group. The audit slices the global selections after ranking. It never grants a fresh capacity budget to each subgroup.
- **Drift.** Traffic signal requests fell from 28.14% to 19.52% of the mix. Outdoor dining delay prevalence rose from 19.86% to 85.67%. Among the 871 cases with logistic probabilities from 10% up to 20%, 78.07% were delayed. This is a severe calibration error.

Use the ranking as an investigation tool. Before a pilot, collect timestamped intake snapshots, validate on a later period, review low-coverage groups and compare a policy that reserves some capacity for manual review. A prospective study would need to measure whether review improves resolution.

## Map provenance

The five generalized outlines are derived from [NYC Department of City Planning borough boundaries](https://data.cityofnewyork.us/d/gthc-hcne), retrieved from [NYC Open Data GeoJSON](https://data.cityofnewyork.us/resource/gthc-hcne.geojson). These are geographic context for a historical study. They have no role in fitting. Project longitude and latitude to a local SVG grid with x = 43 + 1280 × (longitude + 74.2556) and y = 58 + 995 × (40.916 - latitude). Reduce each ring with a 0.65-unit Douglas-Peucker tolerance. Omit collapsed rings. Labels use guide points, never request coordinates. Data rights remain with the source.

Reviews count all selections in the 61 days. Missed delays equal total delays less delays selected for that borough. The inspector compares found delays with an oldest-first queue at identical capacity. The unspecified group stays visible in the totals and list.
