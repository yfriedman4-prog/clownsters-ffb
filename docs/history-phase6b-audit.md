# Active Season Integration — Phase 6B audit

Branch: `feature/active-season-integration`. Start: `fd85ce420d8e7757f3a8bd480c6aab59bb77fb2d`. Phase 6A artifacts were present and read. Fetched `origin/main` at `89d38106e9d43d82f27a298bb04df07660b4cf44`; no newer weekly imports. Implementation and QA only: no push, merge, deployment, real 2026 migration/certification/finalization, real 2027 initialization or historical data/mapping change.

## Implemented contract and operations

The strict schema is `src/config/seasonContract.schema.json`; `season-lifecycle-contract.md` contains the final state/eligibility matrix and exact field/evidence semantics. `import-runbook.md` contains CLI examples, review requirements, publication/recovery, and source-neutral file/FRB workflows.

- Same four lifecycle phases, independent regular certification/qualification/finalization, derived zero-game initialization, zero or one active season.
- Explicit v2 completed games, whole observed weeks, noncontiguous observations and derived contiguous prefix. Old cutoff behavior preserved for unversioned 2026; all 18 legacy seasons retain compatibility.
- Strict canonical IDs, full expected regular schedule, unique matchup identities, score/status validation, legitimate completed ties, W–L–T/PF/PA reconciliation, structured source/digest assertions and revision-checked operations.
- Source-neutral candidate path and FRB CSV path share complete-candidate validation. Dry run is default; apply needs exact reviewed hashes/revision. Normal result replays are no-ops. Missing/conflicting source results are reported/rejected or explicitly handled as reviewed partial input. No max-W+L completion inference or podium-based automatic finalization.
- Explicit regular certification, postseason start, finalization and reasoned finalized amendments; new manager additions only through reviewed initialization, retaining all existing registry entries and mappings.
- Consistent qualification credit after regular certification; all podium helper/consumer credits wait for league finalization. Optional/required/unknown/approved-unavailable third place are distinct. Byes never become games. Unknown historical brackets remain unknown.
- Same-directory single-file staged replacement, writer lock, hash-checked journal/backups and recovery. Registry-plus-season updates explicitly require offline maintenance and are not described as atomic multi-file transactions. Publication verifies archived evidence and refuses using a mutable publication target as its own evidence artifact.
- Minimal Current Season guards rather than a broad refactor. Supported 2026 inputs are unchanged; other years, zero active/zero games, noncontiguous results, unsupported labels/schedules and unsupported tie presentation do not produce misleading current calculations. Playoffs receives only supported regular inputs and retains its existing validator, seed, model and What-If mathematics.

AJV supplies structural JSON-schema validation and @noble/hashes supplies browser/Node SHA-256. Fact serialization/order is locale-independent. This avoids introducing a custom crypto algorithm or a replacement analytics pipeline. No Yahoo calls/authentication work is included.

## Deliberate details relative to Phase 6A

1. Structured `{kind,digest}` assertions implement the evidence binding that textual example assertions only described.
2. V2 scheduled numeric placeholders are permitted so migration preserves existing future 0–0 values. Explicit status controls eligibility; null is also allowed for unplayed scores.
3. Existing 2026 `rank: 0` values remain unverified imported sentinels. Verified ranks must be positive/resolved, and other new seasons cannot use zero. No standings order was invented or changed.
4. Historical unchanged FRB replays validate; changed legacy snapshots require separate historical migration/review rather than silently overwriting frozen compatibility data.
5. New-year and sparse-week Current Season features are gated, not generalized. No broad sparse-week/all-play or new-year forecast refactor was attempted.
6. The existing raw helper test's runner-up expectation was tightened from true to false under the explicitly approved uniform-finalization policy. All 106 original test cases remain; no test or fixture was removed or weakened.

## Actual data and migration

Machine-readable actual report: `/workspace/artifacts/phase6b/actual-reconciliation.json`.

| Check | Result |
| --- | --- |
| Available / completed league / active seasons | 19 / 18 / 1 |
| 2026 scheduled regular / completed / unplayed | 84 / 60 / 24 |
| Active team-game observations | 120 |
| Active W–L–T totals | 60–60–0 |
| Active PF and PA | 15,862.98 each |
| Fully observed active weeks / contiguous cutoff | 10 / 10 |
| Active pooled PPG | 132.1915 |
| Couchpotatoes | 9–1–0, 10 games, 1,444.30 PF, 144.43 PPG, 90% wins |
| Legacy unclassified postseason rows | 215, unchanged |

The migration preview lives under `/workspace/artifacts/phase6b/migration/`: `2026.candidate.json`, `canonical.diff`, reconciliation Markdown/JSON, unapproved review template, validator JSON and immutable archived evidence/before images. Canonical 2026 remains unversioned and byte-unchanged. The candidate preserves all original roster IDs, names, game scores/schedule, standings fields and cutoff; it adds explicit completion, reconciled ties/games, v2 lifecycle metadata and honest archived snapshot/configuration provenance. It does not fabricate qualification, postseason classifications or completion/finalization evidence.

Migration regression compares the unrestricted on/off eligible Overview manager/leader aggregates, every Manager Profile, Record Book, all scoring families, Era Comparisons, full H2H matrix and every rivalry, with exact equality. It also verifies supported Current Season/solver inputs. Existing completed-only production fixtures and validated 2025 output remain exact. No historical fixture was regenerated.

## Synthetic results and publication QA

Actual computed synthetic eligibility: `/workspace/artifacts/phase6b/synthetic-eligibility.json`.

| Scenario | Expected and verified result |
| --- | --- |
| Initialized | Active inventory; zero played/scoring/H2H/weekly/achievement observations |
| Partial completed 0–0 beyond gap | One physical game, two team-games, explicit ties; no week award or prefix advancement |
| Fully observed later week behind gap | Its results/week eligible, while contiguous prefix remains before the gap |
| All regular results without certificate | Game statistics available; no completed-season record unlock |
| Regular certificate, unresolved ranks/qualification | Completed regular records available; no inferred appearances or podium |
| Verified qualification after certification | Profile/Overview/Record Book credit agrees; unknown outcomes remain pending/excluded from qualification-rate denominator |
| Championship received before finalization | Verified received result can be stored; all podium achievements stay locked |
| Explicit finalized optional podium | Verified champion/runner-up and finalized counts unlock; no invented third place |
| Required third-place / approved unavailable / unknown | Actual required result supported; explicit exception remains no-credit; unresolved requirements block finalization |
| Postseason classification/byes | Championship/consolation/placement/unknown distinguished; bye is an advance, not a game or win |
| Replayed imports | No revision/data/award duplication |
| Scoring correction / finalized amendment | Reason, review, revision and all dependent assertions required; no duplicate title credits |
| Missing/duplicate/conflicting/unknown IDs | Actionable rejection before publication |
| Stale snapshot/review/artifact | Apply rejects; canonical bytes unchanged |
| Failed single-/multi-file publication | Rollback restores previous files; multi-file requires offline review |
| Process crash and leftover temp file | Durable journal enables explicit stopped-publisher recovery; external changes block unsafe recovery |
| Offseason / future year / zero games / unsupported sparse completion | No active-season substitution or crash; guarded Current Season; History remains usable |
| Multiple active seasons | Complete candidate rejected |

CLI tests run initialize, certification, finalization and reviewed amendment on isolated temporary repositories, including dry-run/no-review/stale failures. No lifecycle action was applied to the real canonical repository. All 19 existing canonical seasons also pass the improved eligible-score validator.

## Automated, lint, build and browser QA

**132 automated tests pass** (106 existing retained, 26 added). Full suite: `node --test tests/*.test.mjs`. Targeted lint passes for the changed analytics/contract/control and import scripts. App retains exactly its five pre-existing unused-variable findings from approved Phase 5; saved comparison: `/workspace/artifacts/phase6b/app-lint-comparison.json`. Production build passes with Vite's large-bundle warning.

Browser checks:

- Existing `activeHistory.mjs`, `activeHistoryRecords.mjs`, and `activeHistoryScoring.mjs` all pass at 1920, 1440, 1366, 768, 390 and 320px.
- New `seasonLifecycle.mjs` intercepts the season response **in memory**, never writes fixtures into canonical data, and tests initialized, certified, postseason, finalized optional podium, noncontiguous and supported migration states at all six widths. No page/console errors or document overflow.
- New `currentSeasonRegression.mjs` checks actual 2026 at all six widths, all 12 W/L/PF/PA rows, 10 completed weeks versus scheduled Week 11, team profiles, analytics and frozen Week 7 report. No errors.
- Existing Playoff Matchup Views and What-If browser runners pass: conditional display/ranking, three views, no simulation reruns on view switching, presets/reset, exact totals, worker cancellation/stale messages and desktop/mobile behavior. Their tested widths remain those in the existing runners (320,390,768,1440); the broader History/current/lifecycle suites cover all six requested widths.

Reports/screenshots are under `/workspace/artifacts/phase6b/browser/`, `/workspace/artifacts/phase6b/playoff-smoke/`, `/workspace/artifacts/phase6b/playoff-views/`, plus the existing History browser report locations. Synthetic screenshots are explicitly fixtures, not real 2027 league data.

## Checkpoints and remaining release decisions

1. `ed05155` — add versioned season lifecycle contract and validation.
2. `6d26488` — explicit completion in history scopes.
3. `62de9b9` — validated lifecycle-aware import workflow.
4. `e524f1e` — certification and finalization commands.
5. `9e0a797` — unified qualification and podium gating.
6. `8861cad` — initialization and compatibility guards.
7. `test: validate season lifecycle transitions and migration` — final QA/provenance/recovery refinements, documentation and migration preview tooling; ending SHA is provided in the final task report.

Unresolved league rules remain exact-PF tie resolution, official matchup-tie treatment, score precision/rounding, postseason reseeding and actual third-place/required-outcome policy. No value was invented. Current Season still intentionally supports only the validated 2026 dense regular schedule and consistent team-name adapter; History is dynamic, but a real future season needs separately reviewed Current Season/forecast generalization. A multi-file live publication service is not implemented; offline maintenance is required. Approval metadata records a human review rather than authenticating a commissioner's identity; authoritative source review remains an operator responsibility.

Recommended Phase 7: review this code and dry-run candidate; separately approve any canonical migration; rehearse apply/recovery on a clone with archived evidence; rerun exact analytics/current/forecast QA on the reviewed candidate; only then separately authorize push/PR/merge/deployment. Future weekly imports and explicit completion/finalization must use their own reviewed evidence. Do not bundle actual 2026 certification/finalization or speculative 2027 setup into release approval.

## File inventory

- `.gitignore`
- `docs/history-eligibility.md`
- `docs/history-phase6b-audit.md`
- `docs/import-runbook.md`
- `docs/season-lifecycle-contract.md`
- `package-lock.json`
- `package.json`
- `scripts/history/cli-options.mjs`
- `scripts/history/frb-candidate.mjs`
- `scripts/history/import-frb.mjs`
- `scripts/history/import-transaction.mjs`
- `scripts/history/migrate-season.mjs`
- `scripts/history/transition-season.mjs`
- `scripts/history/validate-season.mjs`
- `src/App.jsx`
- `src/components/history/HistoryInclusionControl.jsx`
- `src/config/seasonContract.schema.json`
- `src/pages/history/SeasonHistory.jsx`
- `src/utils/currentSeasonAdapter.js`
- `src/utils/eraComparisons.js`
- `src/utils/headToHeadAnalytics.js`
- `src/utils/historyIntegration.js`
- `src/utils/historyScopes.js`
- `src/utils/managerAnalytics.js`
- `src/utils/scoringAnalytics.js`
- `src/utils/seasonContract.js`
- `src/utils/seasonTransitions.js`
- `src/utils/seasonValidation.js`
- `tests/achievementLifecycle.test.mjs`
- `tests/browser/currentSeasonRegression.mjs`
- `tests/browser/seasonLifecycle.mjs`
- `tests/currentSeasonCompatibility.test.mjs`
- `tests/frbImport.test.mjs`
- `tests/helpers/importFixtures.mjs`
- `tests/helpers/lifecycleFixtures.mjs`
- `tests/helpers/phase6bReport.mjs`
- `tests/historyScopes.test.mjs`
- `tests/importTransactions.test.mjs`
- `tests/lifecycleCommands.test.mjs`
- `tests/lifecycleMigration.test.mjs`
- `tests/seasonContract.test.mjs`
- `tests/seasonLifecycleTransitions.test.mjs`
- `tests/versionedHistoryScopes.test.mjs`
