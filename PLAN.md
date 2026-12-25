# Dispatch plan

Which requests would a team have flagged with 50 review slots each day? Use that limit as an example. Seven days is a study threshold. The experiment cannot measure the effects of intervention.

1. Retrieve NYC 311 Department of Transportation data from January through May 2025. Keep only dates, problem and borough. Check source counts, keys, duplicate requests and missing fields. Freeze the extract.
2. Fit historical problem rates, logistic regression and boosted trees on January through March with a seven-day gap. Compare with oldest first on April and May. Use only creation-time attributes as features, subject to the limitations of a mutable historical export.
3. Compare the first 50 cases per day under each policy. Report precision, recall, score calibration, changes in problem mix and performance by month and category. Allow a manual FIFO comparison. Quantify the effect of a deliberately invalid oracle separately from the selectable models.
4. Publish only historical scores and anonymous rows to the local UI. Change capacity and inspect the queue without retraining. Test numeric results, edge conditions, responsive interaction and export.

## Visual review

Tie review slots to a date cursor and show the distribution of selected cases by borough for that day. Keep keyboard access, native scrolling and a reduced motion mode. Check the narrow and wide layouts.

## Borough comparison

Use the same policy and daily capacity across the map and daily queue. Aggregate holdout counts for review load, total arrivals and missed delays. Preserve the unspecified category separately. Check all four policies at 10, 50 and 200 slots per day.

## Studio pass

Lift the selected borough above a stack of paper outlines, then settle it on the map. Keep the legend and shares linked to the active policy. Make the geographic view feel like an engraved street atlas. Check Queens, missed delays and the unspecified row.
