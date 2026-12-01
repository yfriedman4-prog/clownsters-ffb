# Season contract v2

Implemented foundation: Phase 6A `/workspace/artifacts/phase6a/lifecycle-contract.md`; approved by the Phase 6B request. Structural schema: `src/config/seasonContract.schema.json`. Runtime semantic validation: `seasonContract.js`. Existing selectors remain in `historyScopes.js`; this is not a second analytics pipeline.

## Lifecycle and eligibility

| State | Persisted phase | Required evidence | Eligibility |
| --- | --- | --- | --- |
| Initialized (derived, no games) | regular_season | Configuration, complete expected regular schedule, canonical roster | Inventory/timeframes only; no fictitious games, PPG or achievements |
| Regular play | regular_season | Completion evidence for each completed game; reconciled W–L–T/PF/PA | Played games; weekly awards only for fully observed weeks |
| Certified regular season | postseason_pending | Every expected result completed; current schedule/results certificate | Completed regular-season records; verified qualification; placements stay pending unless independently verified |
| Postseason play | postseason | Regular certificate and verified postseason-start evidence | Same regular statistics plus separate postseason inventory; no podium achievements |
| Explicitly finalized | finalized | Full verified qualification, required completed/classified postseason outcomes, champion/runner-up, applicable third-place policy and placement evidence, finalization assertion | Finalized-season counts, verified podiums/titles and completed-league denominators |

Flags derive from phase and must agree; `seasonStatus` remains an agreeing compatibility alias. Cutoff alone, podium presence and dates never certify/finalize v2. Zero active seasons is valid. More than one active season is rejected before publication. No annual History analytics changes are necessary for a new validated year.

## Schema and evidence

The JSON schema enumerates every property, rejects unknown fields, requires finite numeric completed scores and validates all required nested structures. Main fields:

- `schemaVersion: 2`, positive `season` and `revision`, descriptive `source`.
- Verified regular boundaries and `competition` configuration: teamCount, berths, bye seeds, divisions, playoff weeks, standings ordering, unresolved rules and third-place policy. Unknown playoff configuration may be null during initialization. 2026 retains its confirmed 12-team, 14-week, six-berth/two-bye/no-divisions, wins/PF, Weeks 15–17 configuration.
- `seasonTeams`: stable registry IDs and season-specific descriptive names. Expected pairing inventory is attested by `scheduleEvidenceId`; `weeklyParticipants` declares regular byes when needed. Every expected week must have its scheduled fixtures, even when results are incomplete.
- `matchups`: stable ID `season:week:sorted-manager-ids`, week, home/away IDs and scores, explicit status scheduled/in_progress/completed, completionEvidenceId. A real completed 0–0 tie is eligible. An unplayed numerical placeholder/live score is never a result.
- `standings`: exactly one row per roster ID, W/L/T/games/PF/PA, and provisional or independently verified rank. Totals are recomputed from completed regular results; missing source values are never converted to zero. No exact-tie winner is chosen by ID/name.
- `lifecycle`: one of the existing four phases, consistent completion flags, regular/postseason/finalization evidence references (nullable before applicable).
- `regularStandingsVerification`: verified flag, evidence reference, unresolved groups with rank ranges. Statistical completion can coexist with unresolved seeding.
- `playoffQualification`: per-manager qualified/not_qualified/unknown, verified flag and evidenceId. Unknown means pending, not eliminated. Complete verified participant counts must agree with configured berths.
- `postseasonPlan`: verified rounds and required matchup IDs; `postseasonByes`: verified advances without fake scores/opponents/games. Brackets distinguish championship/consolation/placement/unknown, independently from round roles. Unknown legacy classification stays unknown.
- `podium` and `postseasonResults`: only actual verified applicable results/placements. Champion, runner-up and third place all require league finalization before achievements count. A third-place game, if required in the plan, must agree with its placement; a tied final/placement requires explicit authoritative adjudication evidence.
- `evidence`: source type file/manual/yahoo, archived artifact reference, real SHA-256, source revision, captured timestamp, and **structured assertions** `{kind,digest}`. Manual evidence additionally requires approvedBy/approvedAt. Apply verifies artifact bytes; browser scopes verify structural and dependency assertions. No Yahoo authentication or API request is implemented.

Assertion facts are exported by `seasonContract.js`: configurationFacts, scheduleFacts, resultFacts, regularResultFacts, qualificationFacts, planFacts, classificationFacts, placementFacts, finalizationFacts. Use `digest(facts)` to produce an assertion. Assertions attest to facts after an authorized source/reviewer has verified them; computing a hash is not itself verification. The source-neutral validator cannot authenticate a commissioner or a Yahoo server: the operator must review authoritative archived data and retain its review record. Arbitrary incoming `verified:true` without the correct evidence/dependency assertions fails.

Required assertion kinds are configuration, schedule, completion, regular_results, regular_standings (when final ranks verified), qualification, postseason_plan, classification, bye, postseason_started, placements, finalization, and conditional placement_exception/tied_final_adjudication/tied_placement_adjudication. Regular certificates bind schedule plus completed result facts. Finalization binds all relevant configuration, schedule, results, qualification, bracket, bye and placement facts; stale corrections invalidate dependencies. Source decimals are summed without selecting a new official rounding policy. Existing analytics display rounding and historical era averaging conventions remain intact.

## Scope behavior and achievements

V2 status is authoritative. The contiguous cutoff is derived from fully completed weeks starting at regularSeasonStartWeek; a completed game beyond a gap counts once in game, scoring and H2H scopes, without advancing the prefix. A partially observed week receives no weekly award. A later fully observed week can be eligible on its own even while an earlier gap remains; the prefix still stops at that gap. `completionBySeason` exposes v2 schedule/game/week/cutoff distinctions without changing legacy result shapes.

Verified nonlegacy playoff appearances require certified regular completion, not league finalization. Overview, Directory/Profile and Record Book use the same policy. Unknown qualification stays out of the qualification-rate denominator; finalized participation counts stay separate. All podium helpers and consumers require league completion. Regular scoring/season records unlock independently; exact-tie final placement records do not. Optional third place renders only if present; unavailable evidence never generates credit.

## Compatibility and deliberate implementation details

- All 18 legacy years retain their existing interpretation and outputs. Existing unversioned 2026 retains cutoff semantics. New canonical seasons must be v2. The raw early runner-up helper expectation was tightened from true to false in the existing lifecycle test, as explicitly approved; the test was retained, not removed.
- Structured assertion objects refine Phase 6A's illustrative textual assertions, enabling dependency checks.
- Numeric scheduled placeholders are permitted, rather than forcing null, to preserve the existing 2026 future 0–0 scores exactly. Explicit status always excludes them. New scheduled results may use null.
- Existing 2026 `rank: 0` values are retained solely as **unverified imported source sentinels**. All verified ranks must be positive and resolved. Other new seasons cannot use rank zero. This avoids fabricating ranks or altering the migration's standings values.
- Historical FRB replays may validate unchanged snapshots, but changed legacy snapshots are blocked pending separate historical migration/review. No legacy files or mappings were changed by this implementation.
- The migration preview archives the existing canonical snapshot and confirmed configuration. Its provenance does not claim possession of the original FRB export, invented qualifications, classified postseason, or finalization. Mutable publication targets cannot also serve as apply-time evidence artifacts.
- Current Season preserves supported 2026 inputs and statistics. Future configurations, zero active/zero games, noncontiguous completion, inconsistent labels or unsupported schedules show unavailable states instead of switching years or filling missing scores. Supported 2026 forecasts receive regular-season-only inputs and still use their original validator/math. Completed ties are gated from legacy Current Season record presentation and forecasts pending a supported verified tie policy; History retains legitimate ties. Other solver-unsupported inputs produce an unavailable forecast. The frozen 2026 Week 7 report remains independent.
- Broad Current Season sparse-week/all-play/identity refactoring and new-year forecast configurations remain future work. No actual 2027 data, 2026 certification/finalization or canonical migration is applied here.

See `import-runbook.md` for the reviewed command and recovery workflow. All 215 historical postseason rows remain unclassified without new evidence. The 2012 historical tie omission, legacy inferred qualification, equal-year era averages, validated 2025 implementation and unresolved league rules remain unchanged.

## Precision and post-migration maintenance

Nonlegacy PF/PA calculations retain the base-ten values represented by source
JSON numbers. Decimal sums use scaled BigInt arithmetic and convert once at the
numeric API boundary; no epsilon, assumed scoring precision or extra standings
tiebreaker is used. Formatting/rate displays may round. Existing legacy output
contracts stay frozen. JSON numbers still have JavaScript Number's finite range
and significant-digit limits: precision already lost before ingestion cannot be
reconstructed; arbitrary-precision source strings need a future schema version.

Successful publications retain exact snapshots and reviewed hash-chain records
outside canonical data. A deterministic migration identity binds both original
and migrated bytes. Supported `rollback_migration` restores those original bytes
only when the verified migration remains the last publication, the registry and
current content match, and the original migrated revision/hash are supplied.
Repeat rollback against its exact restored state is a no-op. Any later import,
amendment or evidence revision blocks reverse migration. Records and external
configuration/provenance archives remain available after rollback. Combined
canonical/audit publication is journaled but not multi-file atomic; interrupted
rollback recovery restores the pre-rollback migrated state. See the runbook for
exact dry-run, review, apply and recovery commands and integrity limitations.

Identical migration replay requires the full reviewed candidate and current bytes
to match the last durable migration record. It performs no publication/revision
change. Any later revision invalidates replay. After exact rollback, separately
reviewed reapplication creates a new audit transaction at v2 revision 1, retaining
all earlier records; migration identity remains a deterministic byte-pair identity,
not a substitute for the current audit head or authorization.

Evidence is part of replay equality. A real evidence-only revision persists at
previous revision +1 under normal review/artifact/assertion checks; identical
content is a no-op and keeps the previous revision. Publication records retain
both snapshots and classify the change. Verified qualification changes remain
lifecycle evidence, not score changes. Contradictory/missing-authority evidence
rejects, and finalized provenance changes require `amend_finalized` with reason.
No evidence revision implicitly certifies/finalizes or grants podium eligibility.
Any such later publication blocks an old migration replay or reverse migration.

## Corrective regression scope

Phase 7A.1 keeps the fixed Week 10 numeric fixtures and all 137 synchronized
baseline tests. Higher-precision fixtures exercise provisional wins/PF ordering,
exact equal totals, multi-game decimal accumulation, corrections, raw career
PF/PA, synthetic migration and exact rollback. An isolated hypothetical final
and amendment fixture tests rollback/replay invalidation; its placement policy
and scores are synthetic assertions, not evidence about actual 2026 league rules.
No real Week 13 results, actual qualification or postseason evidence are created.
The unmigrated Week 12 solver/What-If outputs must remain exactly equal to the
Phase 7A.0 production reference. Simulation scoring/draw/ranking math is unchanged.

Publication records are durable local operational state, not a replacement for
Git, external backups, operator authorization or authenticated source evidence.
Carry `.season-import-audit` and reviewed archives into any workspace expected to
perform rollback; without the original chain/snapshots reverse migration rejects.
Keep review/command/recovery diagnostics for aborted attempts too. Successful
migration and rollback records are never deleted by recovery; uncommitted records
from an interrupted attempt are rolled back with its canonical write. No force
route exists. Independent corrective audit and explicit approval remain required
before canonical migration.

## Phase 7A.3 numeric admission contract (application, not league rules)

Canonical numeric fields stay JSON numbers. Supported source decimal tokens must
be finite and mathematically identical to the shortest base-ten representation
of their Number value. Trailing zeros, signs and equivalent exponent spelling
are normalized for that check. Raw JSON and FRB tokens are checked BEFORE Number
conversion; a lossy literal such as 100.000000000000001, overflow/underflow or a
non-decimal token rejects. Numeric tokens are limited to 1024 characters as a
parser resource bound, not a scoring precision rule. Strings are not numbers.
Vite's pre-transform validates raw historical JSON before its JSON loader; all
lifecycle CLI reads use the same guard, including manifests and restored bytes.
A caller supplying an already-created JS object supplies its canonical Number
values; original tokens erased outside these entry points cannot be recovered.
Such callers must use parseNumericJSON/decimalNumber at their source boundary.

PF/PA accumulate complete score collections as scaled BigInt coefficient/scale
values, with no intermediate Number conversion. A complete total is returned
only if it too passes the exact decimal round-trip check; otherwise the operation
rejects explicitly. This admission check is injective and order-preserving for
accepted totals, so numeric comparisons cannot silently merge distinct accepted
PFs or split equal totals. No epsilon or extra tiebreaker is used. The collection
[100,5e-15,5e-15] in any order yields 100.00000000000001. An unrepresentable final
subtotal such as [100,5e-15] rejects rather than rounding. Consumers requiring
other unrepresentable aggregation ranges must handle rejection, not guess a
precision. Arbitrary-precision totals/decimal strings require a future contract;
this correction does not introduce one. Rates, charts and modeled random draws
remain presentation/approximate calculations, not authoritative PF equality.
Legacy completed-output conventions are frozen; active source totals are exact.

Phase 7A.3 approvals, audit records and migration identity v2 bind the effective
live playoff configuration (deterministic literal values and source-byte hash).
The supported dependency closure is the standalone rules module; new imports or
computed configuration are rejected pending an explicit dependency-binding
extension. Registry hashes remain separately bound. Configuration is verified at
planning, apply, rollback/replay and publication boundaries; old unbound records
cannot authorize rollback/replay. Offline exclusion of readers/config editors is
an operator obligation, not enforced by the importer lock. Checks protect the
reviewed source used by fresh app builds, not already running cached bundles.
No live file is replaced with an archive, and no new league rules are inferred.

All changed canonical files and the approved audit receipt are resolved before
the full-write-set offline check. writeSetIdentity binds canonical paths/hashes
and the receipt's deterministic reservation, without a circular self-hash. The
resolved receipt filename/content depend on the filled review. Non-noop writes
require offline:true; no-ops have no committed or staging writes. Both migration
and rollback use the same rule, as do imports and amendments. Lock/journal/backups
and per-file temporary paths are reported separately as operational staging.
Offline maintenance is an operator attestation and multiple renames are not an
atomic transaction; process-exit recovery tests do not prove power-loss durability.

## Independent reproduction and review limits

The Phase 7A.2 collections [100,5e-15,5e-15] and [5e-15,5e-15,100]
produce identical admitted PF/PA totals and unresolved equal-win seed ranges.
Different admitted totals remain distinct, including 100.123 versus 100.124.
Input admission is not closed under every possible sum: an otherwise valid score
collection whose required final numeric total cannot be represented losslessly
is explicitly unsupported for that operation. No intermediate total is projected
merely to continue accumulation. The source JSON boundary, complete arithmetic
boundary and model/presentation approximations are separate contracts.

Corrective tests and isolated CLI rehearsals cover source rejection, reviewed
precise imports/corrections/amendments, configuration drift, missing/false offline
attestations and both committed-file interruption boundaries. They preserve the
fixed Week 10 fixtures and complete Week 12 production forecast/What-If reference.
These are implementation QA, not independent Phase 7A.4 approval or evidence of
power-loss durability. Canonical migration requires later explicit authorization.
