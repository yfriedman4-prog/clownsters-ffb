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

## Era metric eligibility and denominators

| Existing metric | Eligibility | Calculation / denominator |
| --- | --- | --- |
| Annual League Average PPG by Season | Completed regular games | Annual total PF / team-game observations, with partial years identified. |
| Era Average Points Per Game; highest-scoring-era takeaway | Same eligible annual scoring observations | **Equal-year weighted** mean of annual league PPG, rounded to one decimal. Observed years, not finalized years, are its denominator. |
| Season-by-Season Scoring Gap | Eligible annual manager scoring | Highest minus lowest manager PPG in the year; null with fewer than two manager averages. Partial years remain provisional observations. |
| Era Average Top-to-Bottom Gap; parity takeaway | Same eligible annual gaps | Equal-year mean of finite annual gaps, rounded to one decimal. No game weighting or normalization. |
| Highest / lowest team-season PPG | Completed regular seasons intersected with shared inclusion | Extreme among manager-season PPG values from completed regular seasons only, rounded to one decimal. Never a partial-season award. |
| Manager Regular-Season Win % | Historical imported standings for legacy compatibility; actual completed regular-game rows for nonlegacy seasons | Win credits / manager games × 100. Win credits include half a win per explicit tie. Legacy 2012 missing-tie behavior remains unchanged. |
| Manager seasons / participation | Eligible observed participation | One participated season per manager-year with the existing legacy standings convention; active games add participation, not completed-season qualification. |
| Era seasons represented | Eligible observed annual scoring rows | Number of represented years. A separate existing-context label shows completed regular or finalized counts when nonlegacy data is included. |
| Championship leaders / champion count | Finalized league seasons and verified nonlegacy championship evidence | Title counts per canonical manager; no partial-year title or enlarged finalized-season denominator. Legacy podium evidence remains compatible. |

Era Comparisons has no existing podium percentage, playoff-qualification table, standalone game distribution, or career streak metric. Those existing History metrics remain protected in their own integrated pages; no replacement feature is introduced here.

## Actual on/off reconciliation and impact

Active data adds exactly 60 physical matchups, 120 team-games, 60 wins, 60 losses, zero ties, 15,862.98 PF, 15,862.98 PA and ten fully observed weeks. All 24 future fixtures are excluded. The active pooled scoring average is **15,862.98 / 120 = 132.1915**, or **132.19 PPG** to two decimals. Combined matchup scoring would use 60 as denominator and is a different statistic.

| Scoring calculation | Inclusion off | Inclusion on | Method and denominator |
| --- | --- | --- | --- |
| All-time pooled scoring PPG | 123.4521199143 | 123.8110266940 | 345,912.84 / 2,802 team-games → 361,775.82 / 2,922 team-games |
| Modern pooled scoring PPG | 132.1715596330 | 132.1732352941 | 172,880.40 / 1,308 team-games → 188,743.38 / 1,428 team-games |
| Modern era PPG, unrounded | 132.2226156136 | 132.2191583232 | Equal mean of 8 → 9 annual league PPG values |
| Modern era displayed PPG | 132.2 | 132.2 | Same equal-year average, rounded to one decimal; no visible value change is claimed |
| Modern average annual PPG gap | 31.7 | 32.4 | Equal mean of 8 → 9 annual highest-minus-lowest manager PPG gaps, rounded to one decimal |

All-time scoring observations grow from 1,401 physical / 2,802 team-games across 18 years to 1,461 / 2,922 across 19 years. Fully observed weeks grow 238→248. Modern grows from 654 physical / 1,308 team-games to 714 / 1,428; fully observed weeks 109→119. Modern represented years increase 8→9, unique participating managers 13→14 (Finn joins this era), and manager-season participations 96→108. Completed regular seasons, finalized seasons and championship counts remain eight for Modern.

A 2026 trend/heatmap column and a 120-observation distribution are added; all earlier yearly trend/distribution rows remain exact. The new distribution has min 69.14, Q1 118.325, median 132.65, Q3 147.68 and max 193.52 using the existing interpolated-quantile convention. Manager filtering uses ten active observations per team. No future zero rows or extra years are filled in.

All **212** completed manager-season scoring performances remain identical, including Highest PPG, Most Total PF and Best Relative to League rankings. Modern completed-team-season extrema remain 159.3 / 109.3 PPG. High School and Revival outputs are unchanged. Modern championship leaders remain Halpert four, Yair two, Yaakov one, Yaron one. Existing Record Book/Profile podiums and historical playoff inference are untouched and covered by retained regressions.

`tests/helpers/phase5Impact.mjs` regenerates the complete numerical report at `/workspace/artifacts/phase5/scoring-era-impact.json`; it derives every value from canonical data and the unified scopes.

## Shared preference and labels audit

| History view | Shared preference usage |
| --- | --- |
| Overview | App-owned scopes, compact switch below existing slider; explicit ranges preserved |
| Seasons | Same scope and switch; provisional/complete lifecycle gating; completed fallback on exclusion |
| Manager Directory | Same scope/control; eligible career observations |
| Manager Profile | Same scope/control; game-weighted totals, protected achievements and pending active qualification |
| Embedded H2H | Profile's eligible completed-regular-game projection |
| Standalone H2H Matrix | Same projection/control; explicit year endpoints preserved |
| Rivalry detail | Same projection/control; chronological meeting streaks retained |
| Record Book | Same preference, separate completed-game/week/regular-season/achievement eligibility |
| Scoring Analytics | Same preference/control; dynamic presets, explicit ranges, partial markers and protected completed-season leaders |
| Era Comparisons | Same preference/control; dynamic Modern end; game participation separate from completed/finalized counts |

One independent history preference storage key remains; no page-specific preference was added. No hard-coded 2025/2026 active-year or endpoint label remains in `src/pages/history`, `scoringAnalytics.js`, `eraComparisons.js`, or the shared History control. Intentional references remain in the explicit legacy-completion year catalog (through 2025), canonical historical data/fixtures, and the protected App Current Season constant (`CURRENT_SEASON = 2026`) and old commented 2025 imports. None is used as a dynamic History endpoint by this phase.

## Compatibility and follow-up

The documented 2012 Era Comparisons tie omission, equal-year-weighted era methodology, inferred historical playoff qualification and absent historical scoring-format metadata are retained. Nonlegacy ties are derived explicitly from completed scores and contribute half-win credits. Unscoped analytics entry points preserve historical completed-only behavior for regression callers; production pages supply validated scopes.

No finalization workflow, scoring normalization, Yahoo access or new analytics category is introduced. Canonical files, identities, imports, navigation structure, Current Season, playoff/What-If engines and frozen Midseason Report are unchanged. A pinned scoring-heatmap detail is re-resolved against the current eligible data, so exclusion cannot leave an active-year popup visible.

Recommended Phase 6 sequence: (1) audit and propose explicit finalization evidence/validation and correction handling; (2) after approval, implement lifecycle transitions and import reconciliation, independently verifying regular-season completion and league finalization; (3) verify newly unlocked season/achievement metrics across all History pages. Keep historical tie fixes, alternative era weighting, historical qualification verification and scoring metadata as separate reviewed migrations.

## Validation

- **106 automated tests pass**: all original 93 are retained unchanged, with 13 added. Exact completed-only scoring/era fixtures, legacy 2025 behavior, Phase 3/4 aggregates, Record Book, H2H/rivalries and existing playoff/What-If tests remain protected. New tests cover team-game denominators, pooled versus equal-year averages, fully observed week context, actual zero scores/ties, no-played-game seasons, future exclusion, incomplete weeks, correction recomputation, immutable inputs, completion/finalization independence, future-year rendering and protected season leaders/championship denominators.
- Targeted lint passes for changed History pages and analytics/scope files. App retains exactly the same five pre-existing unused-variable findings as approved Phase 4; the comparison is saved in `app-lint-comparison.json`. Unused chart imports in the touched pages were removed.
- Production build passes; the existing large-chunk warning remains.
- Phase 5 browser QA runs at 1920, 1440, 1366, 768, 390 and 320px. It checks charts/tooltips, partial-year markers and sample counts, raw/relative and leaderboard metric controls, distribution manager filtering, heatmap interactions, scope changes with a pinned detail, explicit active-only range exclusion/restoration, all era presets, protected season leaders/titles, shared keyboard/touch preference and refresh persistence, no horizontal document overflow, and no page/console errors.
- Both Phase 3 and Phase 4 browser runners also pass at all six widths, covering all earlier History views and Current Season navigation. No protected source/data changes were found in the final diff.
- Desktop/mobile screenshots are saved under `/workspace/artifacts/phase5`: `scoring-on/off-{1440,390,320}.png`, `eras-on/off-{1440,390,320}.png`, and corresponding `*-chart-*` captures. Captures wait for chart animation completion. The browser report is `browser-qa.json`.

Files changed are App's two History consumer bindings; the two Scoring/Era page components and analytics modules; the scope module's stale header comment only; this audit and `history-eligibility.md`; three new automated test files; the Phase 5 browser runner; and the impact-report helper. No existing tests or baseline fixtures were edited.

### Exact file inventory

Modified:

- `src/App.jsx`
- `src/pages/history/ScoringAnalytics.jsx`
- `src/pages/history/EraComparisons.jsx`
- `src/utils/scoringAnalytics.js`
- `src/utils/eraComparisons.js`
- `src/utils/historyScopes.js` (header comment only)
- `docs/history-eligibility.md`

Created:

- `docs/history-phase5-audit.md`
- `tests/historyScoringIntegration.test.mjs`
- `tests/historyEraIntegration.test.mjs`
- `tests/historyScoringPresentation.test.mjs`
- `tests/browser/activeHistoryScoring.mjs`
- `tests/helpers/phase5Impact.mjs`

Repeatable checks: `node --test tests/*.test.mjs`, targeted `npx eslint` for the changed History pages/utilities, `npm run build`, and `PLAYWRIGHT_MODULE=/tmp/playoff-browser/node_modules/playwright/index.mjs node tests/browser/activeHistoryScoring.mjs` against Vite. Existing Phase 3/4 browser runners use the same Playwright override.
