# Active Season History release

This release uses the existing unversioned canonical JSON and reviewed Git changes. Phase1–5 History scopes, pages, preferences and era definitions are retained. The advanced branch remains separately preserved at f98833c; its unresolved infrastructure findings are not declared resolved here.

## Supported scoring

The application supports finite decimal scores and totals with at most two meaningful decimal places, within safe integer-cent bounds. Equivalent spellings such as100.1000 and1.001e2 are accepted. This is observed application support, not an official Yahoo rule. Integer-cent addition is checked for overflow; conversion back to numeric JSON must round-trip. Unsupported precision/magnitude rejects, never rounds. Source CSV/JSON tokens are validated before numeric conversion. Vite guards canonical JSON before its JSON transform. Already-parsed Number inputs cannot recover precision erased outside this boundary: callers must validate original tokens when available. Random simulation scores, ratios and display/legacy averaging conventions retain their existing mathematics; the cents contract applies to observed source data and precision-sensitive totals.

No arbitrary precision arithmetic, schema migration, revisions, configuration parsing, fingerprints, publication transaction, receipt, journal or custom rollback is used. Import/validator depend only on the existing scopes and small scoring utilities; package dependencies and playoff engine remain production versions.

## Weekly FRB workflow

Archive the FRB export outside production data, retain existing aliases/hidden-owner mappings, and inspect Weeks1–current for corrections. The existing positional season/source-year invocation remains; completed cutoff is now mandatory and reviewed. The importer produces an external candidate and NEVER overwrites canonical data:

```bash
node scripts/history/import-frb.mjs 2026 --source-dir /path/to/frb --through-week 13 --out /tmp/2026.candidate.json
node scripts/history/validate-season.mjs 2026 --candidate /tmp/2026.candidate.json
git diff --no-index src/data/history/seasons/2026.json /tmp/2026.candidate.json
```

A correction rejects with before/after scores. After reviewing authoritative evidence, rerun with `--allow-corrections --reason 'Reviewed correction details'`. No missing completed result can advance the cutoff. W/L/T and PF/PA must reconcile. Genuine zero ties are observed only within the explicit cutoff and need explicit tied standings totals. Source team renames resolve through canonical manager IDs, never names alone. Canonical schedule pairings are preserved; unexpected/conflicting source fixtures reject. Future canonical fixtures remain unplayed even when supplied scores are nonzero. Rank alone never establishes qualification; championship CSV presence never finalizes the league. Existing source status/lifecycle/podium is retained, not inferred.

After separately authorizing the data update: review the whole candidate, validate all seasons, replace canonical JSON with the reviewed candidate, run canonical/Current Season regressions, and commit for Git review. This task does not import Week13. Revert an approved import through the established Git review procedure; there is no custom publication/rollback system. Weekly importer is restricted to existing active seasons; historical changes and season transitions remain explicit manual reviews. It does not initialize a new league or certify/finalize a season.

The validator reports total scheduled regular fixtures, completed/unplayed counts, team-game observations, fully observed weeks and completed cutoff, and reconciles only completed results. Legacy seasons keep established metadata and omitted-tie conventions, including2012. All three podium places require explicit finalization; nonlegacy placement evidence must also be verified. Weekly awards require full observed weeks; final-season awards require their existing separate completion gates.

## Remaining2026 operations

- Before regular season ends: focused follow-up to review regular completion, final standings/ties and actual qualification; recognize verified playoff appearances consistently at regular completion. Cutoff14 alone is insufficient. Keep podium closed.
- During playoffs: explicitly mark completed postseason results; preserve regular statistics; do not infer bracket classification/reseeding. Review whether any existing regular-only History view needs postseason presentation before changing it.
- Before finalization: review league completion and authoritative placement evidence; support only verified placements. Optional third place must follow actual league evidence, not assumed rules.
- Before a new season: verify at most one active season and safe zero-game cutoff; add explicit Current Season selection/unavailable handling for unsupported forecast configurations. Existing Current Season remains2026-focused.

No new tiebreaker, matchup tie policy, reseeding, third-place requirement or official scoring precision is asserted. Those remain separate league questions.

## Release QA

Run `node --test tests/*.test.mjs`, all19 `validate-season.mjs` invocations, changed-file lint and `npm run build`. Keep Week10 deterministic tests separate from actual canonical integration tests. Browser QA covers all History views ON/OFF, persistence, explicit ranges, weekly/final eligibility and Current Season/Playoffs/What-If at1920/1440/1366/768/390/320. Forecast at10000/seed202610, baseline and finn-over-yaakov Week13, must retain complete SHA256 `7d724eb87ba4d77dcfa50dc954f431b81a86ebb74b30d7bd5d11cb5e1aa0f778`. Canonical Week12 SHA256 remains `ab83aec5ca46bbc46793f8ca77a93d071606a9e5b77a427c139bb3e8ee4b505d`.

## Completed release verification

Production base:de9236b57c000c8db17a79b6df404783635c0857. All15 Phase1–5 commits were selectively incorporated. Fixed Week10 History expectations remain intact; five separate canonical integration tests validate the actual weekly dataset. The old runner-up-before-finalization assertion was corrected to match the approved rule, with additional positive/negative coverage for all three podium places.

Results:124automated tests pass;19canonical validators pass; changed source/Node/browser lint passes; production build passes. Seven browser suites pass(activeHistory,activeHistoryRecords,activeHistoryScoring,currentSeasonRegression,playoffMatchupViews,playoffWhatIf,twoTierNavigation), supplemented at1920px for Playoffs/What-If. All six requested widths are covered, including ON/OFF, persistence, ranges, protected awards, reset/cancellation/stale results. No page/console errors or horizontal document overflow in passing runs. Desktop/mobile captures are retained outside production paths.

Synthetic import rehearsals pass progression, ties, missing/conflicting results, renamed-team identity, reviewed corrections and replay, unsupported precision and safe bounds. An actual November17 FRB ZIP replay against the fixed Week10 source also passes(60completed/24future,PF=PA15862.98), without writing canonical data. No actual Week13 import was performed.

Week12 remains unversioned:84scheduled/72completed/12future,144team-games,12full weeks,W–L–T72–72–0,PF=PA18958.18. OFF/ON meetings1401/1473;team-games2802/2946;Modern1308/1452. All18legacy seasons,212historical scoring performances,215postseason matches, manager mappings, frozen report,2025 data, playoff engine and package manifests are unchanged. Full baseline+forced forecast bytes retain the reference checksum above.

Unrelated baseline diagnostics remain:18full-tree ESLint errors(12server,5App,1Midseason);27historical2025 comparison failures;existing bundle-size warning. Deferred lifecycle/migration findings remain with the preserved advanced branch; they are not claimed resolved by this release. No push, merge, canonical migration or deployment is part of this verification.
