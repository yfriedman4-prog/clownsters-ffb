# Active Season Integration — Phase 5 audit

Start: `f7885a0514cbb428ab38abe10e943054f2bfe85e` on `feature/active-season-integration`. Fetched `origin/main` at `89d38106e9d43d82f27a298bb04df07660b4cf44`; no newer imports were present. Canonical data remains 2026 through Week 10.

## Scoring metric eligibility and denominators

| Existing metric | Eligibility | Calculation / denominator |
| --- | --- | --- |
| Annual league scoring trend / raw league PPG | Completed regular-season games | Sum of both teams' PF divided by team-game observations; two observations per physical matchup. |
| Manager annual raw PPG | Completed regular-season games | Manager PF divided by that manager's games in the selected season. |
| Annual relative scoring | Same game observations | Manager PPG / same-year league PPG × 100. A zero league baseline leaves relative scoring unknown, not a fabricated percentage. |
| Manager pooled scoring summary | Same eligible games across selected years | Total PF / total manager games. Relative summary is total PF / Σ(manager games in year × that year's league PPG) × 100. Neither uses an unweighted mean of manager-year PPG. |
| Distribution min, Q1, median, Q3, max | Same completed regular-season games; optional canonical manager filter | One score per team-game. Existing linearly interpolated quantiles use position `(n−1) × p`. No future placeholder or zero filtering. |
| Heatmap cells | Same annual manager / league scoring baseline | Manager PPG relative to annual league PPG. Blank cells mean no eligible observations. |
| Heatmap performance ordering | Eligible manager games in selected years | Total manager PF / Σ(manager games × annual league PPG). Existing name tiebreak unchanged. |
| Top Scoring Seasons: Highest PPG | Completed regular seasons within shared inclusion/range eligibility | PF / actual completed manager games. |
| Top Scoring Seasons: Most Total PF | Completed regular seasons within shared inclusion/range eligibility | Actual PF sum, no pace or extrapolation. |
| Top Scoring Seasons: Best Relative to League | Completed regular seasons within shared inclusion/range eligibility | Manager regular-season PPG / annual league regular-season PPG × 100; excludes undefined ratios. |
| Completed-week context | Fully observed completed regular weeks | Unified `fullyObservedRegularSeasonWeeks` count, separate from matchup and team-game counts. Incomplete weeks may contribute valid played games but cannot count as fully observed weeks. |

No standalone weekly scoring-trend or additional consistency metric exists on the inspected Scoring Analytics page. Its existing yearly distribution and parity/era spread metrics are integrated; no new weekly chart or analytics category is introduced.

Top scoring seasons become eligible after verified regular-season completion even while postseason is pending. A final-week cutoff alone does not verify completion. The inclusion preference cannot bypass this requirement; when disabled, an active postseason-pending season is excluded. Finalized seasons remain eligible independently of the active preference.

The first scoring checkpoint necessarily includes the leaderboard guard so that enabling active trends cannot briefly expose unfinished-season leaderboards. The following protection checkpoint locks that contract with lifecycle/ranking regression tests and this denominator audit.
