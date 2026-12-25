# Dispatch architecture

```mermaid
flowchart LR
  A[NYC Open Data DOT] --> B[Monthly query and validation]
  B --> C[Sanitized frozen observations]
  C --> D[Label after 168 hours]
  D --> E[Training through March 24]
  D --> F[Holdout April and May]
  E --> G[Fit three risk models]
  G --> H[Score unseen requests]
  F --> H
  H --> I[Static study and daily FIFO comparison]
  I --> J[Local browser capacity replay]
```

Keep the public feed outside the browser. Only the optional retrieval step uses the network. Fit once and keep the held-out scores fixed across replay settings. Show every ranking against the same daily arrivals. Preserve original order to break score ties. Each request is evaluated on its intake day. No carryover and no assumption that reviewing a case changes its closure date.

## Data contract

[The study](web/study.json) stores each held-out observation as an array in chronological order. Positions 0 through 7 are local creation timestamp, problem index, borough index, closure hours or null, delay indicator, group score, logistic score and boosted score. Indices refer to the top-level categories and boroughs arrays. Scores, precision, recall and mix shares use fractions from zero to one. Each model has ten calibration bins of width 0.1. Empty bins use null means. Missing durations never mean zero. [Study notes](DATA.md) describe limitations and the independent audit.

## Reading the interface

The daily plot, selected slots and ranked table share a day index. The study-wide metrics and CSV depend on policy and review capacity only. The table filter scopes the detail table. The audit highlights the category with the greatest count of missed delays. Calibration includes all held-out cases. It is independent of the daily limit.

[queue.mjs](web/queue.mjs) validates observations, sorts four stable queues per day, applies capacity and aggregates results. [app.mjs](web/app.mjs) handles interaction, ranking comparisons and export. [Tests](queue.test.mjs) compare the client with the independently computed Python statistics.

The dashed line follows the chosen day. The borough bars use that day's selected queue as their denominator. The six counts sum to all selections, including any without a specified borough. Filtering the table does not change them. The warm stock, traffic orange accents and green charts distinguish this civic study from the technical workspaces.

## Dashboard interaction

Choosing a review slot or table row also highlights the associated borough in the day summary. The selected slot keeps a white outline while keyboard focus is gold. A cream and green ledger treatment groups the retrospective counts without changing the chart scales.

## Geographic view

The map aggregates the entire holdout. The time slider below it changes only the daily review desk. The member counts in each group use borough at intake. All policies share the same daily cap as the oldest-first comparison. Changing the active group selects its inspector, without filtering the audit. Bright edging marks the selected shape. For keyboard access, the list gives the exact values for all six groups.

\`\`\`mermaid
flowchart LR
  A[Requests by intake day] --> B[Rank by policy]
  B --> C[Apply daily limit]
  C --> D[Daily review slots]
  C --> E[Group by borough across holdout]
  A --> F[Oldest first at same limit]
  F --> E
  E --> G[Map and list]
  G --> H[Coverage versus oldest first]
\`\`\`

## Studio pass

Lift the selected borough above a stack of paper outlines, then settle it on the map. Keep the legend and shares linked to the active policy. Make the geographic view feel like an engraved street atlas. Check Queens, missed delays and the unspecified row. Use existing native controls, local assets and the same action from touch and keyboard. Keep the target readable if an effect is cancelled. Reduced motion shows the final state directly.
