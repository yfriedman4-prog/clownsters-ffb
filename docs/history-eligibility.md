# Historical eligibility foundation (Phase 2)

Phases 3–5 connect this foundation to every League History view through metric-specific adapters: Overview, Seasons, Directory/Profile, standalone and embedded H2H/Rivalries, Record Book, Scoring Analytics and Era Comparisons. The App owns one shared inclusion preference. The regression fixture was captured before production edits at main `89d38106e9d43d82f27a298bb04df07660b4cf44`. `node --test tests/historyRegression.test.mjs` recomputes the existing analytics and compares their outputs. `tests/helpers/historyBaseline.mjs` contains the explicit capture adapter; fixture changes require deliberate review, never automatic test-time regeneration. Large H2H matrices and game logs use SHA-256 digests in addition to per-pair statistics/streaks. Fixtures contain computed outputs, not a replacement season source.

## Known behavior intentionally frozen

- Legacy analytics infer playoff appearances from top-six regular-season results. This is not verified qualification evidence.
- Era Comparisons omits the derived 2012 tie when the standings omit a ties field.
- Era PPG averages season averages equally; career PPG is game-weighted.
- The existing 2025 comparison script compares full names to legacy short labels and reports 27 failures. Fixture validation separately protects both canonical 2025 game statistics and the legacy dashboard standings.
- Historical scoring formats are not normalized by this work.
- Production historical filters, minimum-season thresholds and layouts remain unchanged.

## Scope API and validation

`buildHistoryScopes(history, { managerIds, includeCurrentSeason = true })` takes the canonical season collection and IDs from the existing manager registry. It never discovers identities from team names. Returned containers and derived snapshots are deeply frozen; caller-owned inputs are neither mutated nor frozen. One cloned season snapshot is shared across season scopes. No replacement canonical data files are introduced.

Returns:

- `allAvailableSeasons`, `completedLeagueSeasons`, `completedRegularSeasons`, `activeSeason` (object or null), and `gameEligibleSeasons`.
- `completedRegularSeasonMatchups`, `completedPostseasonMatchups`, and `fullyObservedRegularSeasonWeeks` obey active-game inclusion.
- `unplayedMatchups` and `unclassifiedMatchups` are inventory/diagnostic scopes and remain available when inclusion is off.
- `lifecycles`, `validationWarnings`, `canonicalManagerIds`, and the resolved inclusion option.

Every returned matchup has `season`, stable `identity`, `completion`, and `classification`. All post-regular-season games, including completed historical export rows, retain `classification: 'unknown'` unless explicit bracket verification is supplied. They must not be used as championship-bracket evidence merely because they are in `completedPostseasonMatchups`.

Duplicate unordered season/week/participant identities (including reversed home/away, exact duplicates and conflicting scores), duplicate source IDs, repeated regular-season participants, unknown managers, bad boundaries, and nonfinite completed scores throw validation errors. Zero scores are valid completed results. Scores in future fixtures never establish completion. Missing fixtures cause a warning and suppress weekly awards; they do not erase the remaining valid observed games. A declaration of regular-season completion with missing full weeks is rejected.

`eligibleForCompletedRegularStatistics(scopes, year)` uses independently certified regular-season completion. `eligibleForPostseasonAchievement(scopes, year, place)` requires verified result evidence; all podium achievements require league finalization (uniformly enforced in Phase 6B). The explicit legacy catalog accepts existing imported podium evidence. `getPlayoffQualification` returns `qualified`, `not_qualified` or `unknown`, and treats legacy inference as unknown, leaving existing legacy analytics untouched. `getParticipation` distinguishes all selected played seasons, completed league participation, and completed regular-season participation. `meetsMinimumSeasonThreshold` accepts the existing caller's minimum; it does not replace the fixed three-season Record Book rule or the Overview's adaptive rule.

Season completion scopes are lifecycle inventories, independent of the active-game switch. Consumers choose the metric's scope and explicit timeframe rather than globally substituting one collection.

## Lifecycle compatibility and proposed future schema

Only the exact 18 years in `LEGACY_COMPLETED_SEASONS` are recognized as `legacy_completed` when lifecycle/status fields are absent. These require their imported podiums and fully observed regular-season weeks. A new season with missing lifecycle/status is `unknown`, excluded from game eligibility, and exposed in `allAvailableSeasons`/diagnostic matchup scopes. Missing status never generally means completed.

The existing `seasonStatus: 'in_progress'` schema requires a bounded `completedThroughWeek`. It identifies completed regular fixtures only. Reaching the final week does not by itself certify final standings or a finalized league season. Existing production imports are unchanged.

Proposed future declaration:

```json
{
  "season": 2030,
  "regularSeasonStartWeek": 1,
  "regularSeasonEndWeek": 14,
  "regularSeasonWeeks": 14,
  "completedThroughWeek": 14,
  "lifecycle": {
    "phase": "postseason_pending",
    "regularSeasonComplete": true,
    "leagueSeasonComplete": false
  }
}
```

Allowed phases map to distinct normalized states:

| Phase | Normalized state | Regular complete | League complete |
| --- | --- | --- | --- |
| `regular_season` | `active_regular_season` | false | false |
| `postseason_pending` | `regular_season_complete` | true | false |
| `postseason` | `postseason_in_progress` | true | false |
| `finalized` | `finalized` | true | true |

Flags, phase, completion marker and any legacy `seasonStatus` must agree. Explicit `seasonStatus: 'complete'` is accepted only with a final regular-season marker and complete observed schedule. It does not independently verify a podium. Zero active seasons is valid; more than one nonfinalized explicit lifecycle is an error. Dates/calendar years play no role.

Regular fixtures are completed according to the regular-season cutoff (including genuine 0–0 ties); explicit per-game statuses must agree. Postseason fixtures require `status: 'completed'`, `scheduled`, or `in_progress` in new schemas. Absent completion is `unknown`, even if scores are nonzero. Verified bracket classification uses `bracket: 'championship' | 'consolation'` plus `bracketVerified: true`; otherwise classification remains unknown. `postseasonResults: { verified: true }` accompanies the existing `podium` result fields. Verified playoff evidence uses `playoffQualification: { managerId: { status: 'qualified' | 'not_qualified' | 'unknown', verified: true } }`; standings and simulations are never evidence.

The default weekly schedule expects each rostered manager once per regular week. An explicit `weeklyParticipants: { "week": ["managerId", "..."] }` can represent scheduled byes; incomplete weeks do not earn weekly awards. Doubleheaders and preseason fixtures are outside this contract and require a deliberate extension, not heuristic classification.

## Future shared inclusion preference (not activated)

- Storage key: `clownsters-history-preferences-v1`, independent of `clownsters-navigation-v1`.
- Value: `{ "version": 1, "includeCurrentSeason": true }`; absent, invalid or inaccessible storage resolves to enabled.
- One preference applies to relevant League History game-based metrics, including H2H and Rivalries. Disabling it excludes active game statistics consistently, including the active-inclusive H2H views that currently behave differently.
- It never certifies full-season records, playoff qualification or championship results.
- Explicit year ranges remain explicit. All Time/Modern upper bounds resolve from the chosen eligibility scope; fixed historical eras do not move.
- No storage access, visible control, page connection or navigation change is implemented in Phase 2.

## Dynamic era API (not activated)

`resolveLeagueEras(seasonCollection, { startSeason?, endSeason? })` in `src/config/leagueEras.js` consumes an already chosen scope, such as `completedLeagueSeasons`, `completedRegularSeasons`, or `gameEligibleSeasons`. The resolver does not choose metric eligibility on behalf of consumers. It returns frozen `{ id, label, start, end, years }` records. High School and Revival definitions remain 2006–2009 and 2012–2017. Modern ends at the latest eligible year; All Time begins/ends at eligible extents. Explicit ranges intersect definitions without widening. An empty intersection returns null bounds and no years. `years` is the actual available-year list, so missing 2010/2011 never become slider entries. Existing production era controls have not been replaced.

## Phase 3 integration recommendation

1. Add a nonvisual adapter consuming these scopes, preserving the completed-only baselines and existing minimum-season rules. Unknown lifecycle or bracket data must remain explicit.
2. Migrate game-based careers, H2H and game records first; then migrate fully observed weekly awards and scoring trends. Keep full-season records on `completedRegularSeasons`.
3. Separate verified qualification and finalized achievements from legacy inference. Do not silently alter historical inference, the 2012 era tie discrepancy, or equal-year era scoring weights; any correction needs its own approved migration and baseline review.
4. Connect one shared inclusion preference, dynamic timeframe controls and partial-season labels only after those metric-level adapters pass toggle-on/off fixtures. Keep explicit selected ranges stable.
5. Extend importer/finalization behavior in a separately approved task. Required confirmations include bracket provenance, verified qualification/result evidence, and any future doubleheader/preseason formats. The preference and lifecycle contract documented here is a foundation, not a claim that existing imports emit these fields.

`gameEligibleSeasons` retains canonical full schedules for inventory/timeframe resolution. It is **not** a safe replacement prop for old analytics that scan every matchup. Phase 3 must consume the completed-matchup and metric-specific scopes, not pass raw active seasons into those utilities.


## Phase 3 integration

One App-owned preference uses the independent history storage key and defaults on. Overview exposes the compact switch directly below its existing slider; Seasons, Directory and Profile expose the same shared preference once per page. Explicit custom year ranges survive inclusion changes. Presets resolve their bounds from the current scope. An excluded active-only range shows an empty state instead of silently changing years. Season History alone falls back to the latest eligible completed year when its selected active season is excluded.

`aggregateHistory(..., { scopes })` and `getManagerProfile(..., { scopes })` use `historyIntegration.js`. Their existing no-options paths are intentionally unchanged so Phase 2 output fixtures remain exact. Legacy completed totals/inferred appearances remain the historical baseline; nonlegacy rows derive from completed regular-season games. Game-weighted career rates include active games. Completed participation and playoff-rate denominators exclude unknown active-season outcomes. Active-season rows have pending qualification and no final placement. Their PPG uses two decimals; historical formatting is retained.

`integratedSeason` feeds provisional standings/all-play with completed games only; weekly awards additionally require the fully observed week scope. Final podiums and regular-season awards are separately gated. `embeddedH2HSeasons` provides only eligible completed regular-season matches, preserving the established meeting-streak semantics and exact completed-only/active-inclusive baseline results. At the Phase 3 checkpoint, standalone RivalryDetail and the Managers H2H Matrix retained their earlier behavior; Phase 4 connects them as described below.

Historical season records and all legacy result inference, the 2012 Era Comparisons tie discrepancy, era weighting and 2025 comparator name mismatch are not corrected here. Phase 4 should integrate standalone H2H/Rivalries, then game records/weekly wins and scoring trends; full-season record eligibility must remain distinct. Schema/import/finalization changes require their own approval.

## Phase 4 — H2H, Rivalries and Record Book

Standalone H2H, embedded profile H2H and rivalry detail now consume the same `embeddedH2HSeasons(historyScopes)` projection. This adapter reuses the unified completed-regular-matchup selector; it does not infer completion from nonzero scores. The matrix's default endpoints follow eligible years. Once explicitly selected, endpoints survive inclusion changes, including an empty active-only range. Meeting streaks remain chronological across seasons and ties break them. Canonical manager IDs, opponent sorting and historical era boundaries are unchanged.

Record Book calls `buildRecordBook(history, {scopes, startSeason, endSeason})`. Each lifecycle scope is independently intersected with its selected era and shared inclusion preference. `completedRegularSeasons` remains an inventory; it cannot bypass the preference for a still-active postseason-pending season. Dynamic All Time and Modern bounds come from `resolveLeagueEras`.

| Existing record category | Eligibility and compatibility |
| --- | --- |
| Highest game score; lowest game score | Completed regular-season games; includes a legitimate completed 0–0 tie. Two manager observations per physical matchup. |
| Largest victory; closest victory | Same completed-game scope, with strictly positive margin. Ties are not victories. |
| Career wins; career PF | Historical imported season totals retain compatibility. Nonlegacy season contributions derive from completed regular games, including W/L/T, games and PA. |
| Career win percentage; career PPG | Same career game totals, weighted by games. Existing minimum of three **completed league-season participations** remains; active participation cannot satisfy it. |
| Career weekly high scores | Fully observed completed regular-season weeks within the selected range. One credit for each tied weekly high scorer; not fractional credit. |
| Season wins; win percentage; PF; PPG | Completed regular seasons, independently of postseason finalization. No pace/projection data. |
| Season lowest PF; highest PA; lowest PA (record cards in the analytics output) | Completed regular seasons; same historical imported-total compatibility. |
| Season weekly high scores | Fully observed weekly awards, restricted to completed regular seasons for full-season comparison. |
| Career championships; podiums | Finalized league seasons, verified nonlegacy podium results. No active podium credit, including postseason-pending fixtures with an unfinalized podium object. |
| Career playoff appearances | Historical inferred top-six results remain unchanged. Nonlegacy results require verified qualification and completed regular-season eligibility; current rank never implies qualification. |
| Career streaks | No standalone career streak record category exists in Record Book. Existing rivalry longest/current meeting streaks are preserved, including cross-season continuation and tie resets. |

All record cards and expanded leaderboards share these policies. Ranking direction, tied-cutoff inclusion, season/week/identity presentation order and competition ranks are unchanged. Season rows remain excluded while regular-season completion is unverified, even at a final-week cutoff. Unclassified postseason/consolation results are excluded from regular records.

The unscoped record API retains its historical compatibility path, including the original weekly-high test's exclusion of an unverified in-progress fixture. Production Record Book always supplies unified scopes. New scoped tests exercise fully observed active weeks, shared awards, partial weeks and retroactive score changes; no original test or fixture assertion was weakened.

Phase 4 QA and actual on/off record changes are documented in `history-phase4-audit.md`. At the Phase 4 checkpoint, Scoring Analytics and Era Comparisons retained their previous completed-only behavior. Phase 5 connects them with the same fixture protections; see `history-phase5-audit.md` for the complete scoring/era eligibility and denominator matrix.


## Phase 5 — Scoring Analytics and Era Comparisons

Both final History pages consume the App-owned preference and unified scopes. Their optional scoped APIs reuse `embeddedH2HSeasons` for completed regular games; default unscoped calls preserve historical compatibility. Explicit scoring ranges survive inclusion changes, while All Time/Modern follow dynamic endpoints. Empty active-only ranges do not substitute unrelated years.

Trend, distribution and heatmap rows identify partial regular seasons with `partialSeason`, actual matchup/team-game counts, completed-week counts and the canonical cutoff. Labels, starred year ticks and tooltips derive from these values. Valid completed zero scores remain observations; undefined relative ratios against a zero league baseline are not fabricated.

`buildTopScoringSeasons` and Era Comparisons' highest/lowest team-season PPG require completed regular seasons intersected with the shared inclusion/range scope. Era averages retain equal-year weighting, and legacy win-credit rows retain the documented 2012 tie omission; nonlegacy win rates count actual completed ties as half a win. Championship counts and finalized-season context exclude unfinished seasons. No scoring normalization, historical inference changes or finalization workflow is introduced.

Every History view now uses the shared preference. No hard-coded active-year/end-year label remains under `src/pages/history`; the explicit legacy year catalog, canonical files and protected Current Season configuration retain their intentional year references. Phase 6 should first audit and design finalization evidence (without assuming an import cutoff proves completion), then implement an explicitly approved lifecycle/import workflow. Historical tie correction, optional alternative era weighting, verified historical qualification and scoring-format metadata should be separately reviewed migrations, not silent changes.


## Phase 6B — versioned lifecycle and imports

`schemaVersion: 2` is implemented with the same lifecycle phases, explicit per-game completion, strict evidence/dependency assertions and contiguous-week summaries. Legacy catalogs and unversioned 2026 cutoffs remain compatible. The actual canonical 2026 file is **not migrated**; the candidate is review-only. Verified nonlegacy playoff appearances now consistently require regular certification across Profile, Overview and Record Book. All podium helpers wait for finalization. Optional third-place slots do not invent achievements.

See `season-lifecycle-contract.md` for the implemented schema, eligibility/state matrix and deliberate compatibility details; `import-runbook.md` for dry-run/apply, certification/finalization/amendment, initialization, source evidence and recovery procedures; and `history-phase6b-audit.md` for actual-data, synthetic and browser QA. Current Season uses minimal compatibility guards; simulation mathematics, navigation, historical data and frozen Week 7 output remain unchanged.
