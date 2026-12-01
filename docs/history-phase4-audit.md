# Active Season Integration — Phase 4 audit

Started at approved Phase 3 `2fb1de02978a994fccc765ea1d8084f14d1e54f9` on `feature/active-season-integration`. Fetched `origin/main` at `89d38106e9d43d82f27a298bb04df07660b4cf44`; no new import was present. Canonical active data remains 2026 through Week 10.

## Reconciliation and compatibility

- Active inclusion adds 60 unique regular-season matchups, 120 team-game observations, 60 wins, 60 losses, zero ties, 15,862.98 PF and 15,862.98 PA. All 24 unplayed matchups are excluded.
- H2H meetings increase from 1,401 to 1,461. Directional matrix observations increase from 2,802 to 2,922. Both matrix digests and every rivalry's summaries, game-log digests and cumulative-series digests equal the stored completed-only/active-inclusive baselines.
- Ten fully observed active weeks award ten weekly-high credits: Yaakov four, Hasten two, Max one, Halpert one, Kotsias one, Reoven one. No tied highs occur in these actual ten weeks; synthetic tests retain shared full-credit awards.
- Toggle-off Record Book exactly equals the Phase 2 fixture, including object shape and every record/leaderboard. All original 82 tests remain unchanged.
- Completed-season record/leaderboard tables remain exactly unchanged with inclusion on. Championship, podium and playoff-appearance counts and ranking remain unchanged. Career rows accompanying achievements may display updated game totals and participation; the achievement values do not change.

See `history-eligibility.md` for the category-by-category eligibility matrix.

## Actual Record Book impact

### Game records

None of the four all-time top-ten game leaderboards gains a 2026 entry; no all-time game record was broken. In Modern (2018 onward), active data changes the existing expanded leaderboards:

| Category | Before inclusion | After inclusion | Source |
| --- | --- | --- | --- |
| Lowest score | 2026 observations absent; old top-ten cutoff 72.10 | Alex 69.14, rank 6; Jeremy 69.84, rank 9 | 2026 Week 3: Likely Injured 69.14–130.62 Cee Deez Nuts; Team Sandwich Club 69.84–133.70 Da Bears |
| Closest victory | 2026 observations absent; old top-ten cutoff 1.22 | Yaron 0.72, rank 6; Kotsias 1.10, rank 10 | 2026 Week 6: ZDAWG 138.36–137.64 mongrel; Week 7: The Dearborn Squad 119.70–118.60 Da Bears |
| Highest score / largest victory | Existing Modern leaders | Unchanged entries | No active entry reaches these top-ten cutoffs |

### Career records

Representative all-time changes, using completed 2026 Weeks 1–10 only:

| Category | Completed-only | Active-inclusive |
| --- | --- | --- |
| Most wins — Yaakov | 141 | 150 (nine active wins) |
| Most PF — Yaakov | 30,110.14 | 31,554.44 (+1,444.30 active PF) |
| Best win percentage — leader | Halpert 59.9%; Yaakov 59.2% | Yaakov 60.5%; Halpert 60.4% |
| Best PPG — leader | Halpert 133.6; Reoven 133.2 | Reoven 134.5; Halpert 134.1 |
| Weekly highs — Yaakov | 21, third | 25, tied second with Halpert |
| Weekly highs — Hasten | 9, tenth | 11, tied eighth with Reoven |

Other credited career weekly-high totals: Halpert 24→25, Kotsias 14→15, Max 14→15, Reoven 10→11. Full-season weekly-high records do not change. `tests/helpers/phase4Impact.mjs` regenerates all changed career leaderboard values, entries, award counts and rivalry streaks in an external `record-impact.json` artifact (null previous values mean outside the old displayed cutoff).

### Streaks and protected records

No career streak table exists in Record Book. Existing rivalry streak calculations remain unchanged. For Max versus Yaakov, Yaakov's current meeting-win streak extends from two to three with the 2026 Week 10 result (Couchpotatoes 193.52–137.90 mongrel); the longest streak stays five (2006 Week 9 through 2012 Week 2). Ties continue to break streaks. No projected record categories were added.

All full-season record categories, championships, podiums and historical inferred playoff appearances retain their completed-only values. A synthetic 2030 regular-season-complete/postseason-pending season enables full-season statistics but awards no championship or podium, even if an unfinalized podium object is present. Nonlegacy playoff appearances require verified evidence.

## QA

Automated coverage includes exact historical comparisons, both H2H fixtures, unique versus directional meetings, cross-season/tie streaks, future and unknown postseason exclusion, genuine 0–0 ties, game-weighted career reconciliation, completed-participation thresholds, complete/incomplete/shared weekly awards, retroactive scoring corrections, input immutability, explicit era bounds and future lifecycle transitions.

Final validation: 93 automated tests pass (all original 82 unchanged, 11 added). Targeted lint passes for all changed analytics and History components. App retains exactly the same five pre-existing unused-variable lint findings as Phase 3; no new findings. Production build passes with the existing large-chunk warning.

Browser runner: `tests/browser/activeHistoryRecords.mjs`. Requested widths: 1920, 1440, 1366, 768, 390 and 320. Checks include matrix keyboard scrolling, manager/rivalry navigation, synchronized preference and refresh persistence, active-only empty range, Record Book period filters/leader expansion, active Modern entries' source year, protected season tables, keyboard/touch input, no document overflow and no console/page errors. Phase 3's browser runner also passes at all six widths, covering Overview, Season History, Directory, Profile, embedded H2H and Current Season navigation. A server-rendered synthetic 2030 fixture verifies dynamic control labels, matrix year options and Record Book era/source labels.

No canonical data, manager mappings, import scripts, navigation structure, Current Season, playoff/What-If calculations, frozen report, Scoring Analytics or Era Comparisons implementation was changed. Historical unscoped compatibility behavior is intentional. Build's existing large-chunk warning is unrelated. Phase 5 recommendation: Scoring Analytics first (game-weighted trends/distributions/heatmaps), then Era Comparisons with explicit completed-season denominators; keep unrelated historical fixes separately reviewable.
