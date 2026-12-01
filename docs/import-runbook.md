# Reviewed season imports and lifecycle actions

All commands default to **dry run**. Apply requires a separately completed review file binding operation, season, expected revision, base/candidate byte hashes, registry base/proposed hashes, approving actor/time and relevant correction/maintenance decisions. Generating a preview or a review template is not approval. Never insert a fictitious approving actor.

## Validate and preview

```sh
node scripts/history/validate-season.mjs 2026
node scripts/history/validate-season.mjs 2025
node scripts/history/validate-season.mjs --candidate /tmp/candidate.json --artifacts-root /tmp/archived-source
node scripts/history/import-frb.mjs --candidate /tmp/candidate.json --artifacts-root /tmp/archived-source --out /tmp/import-review
```

Outputs distinguish scheduled regular rows, completed games, unplayed fixtures, postseason completion, team-games, observed weeks, prefix and W–L–T/PF/PA. Current Week 10 must report 84 scheduled / 60 completed / 24 unplayed, not 84 completed games. The full repository candidate is checked for canonical IDs, duplicate/conflicting games and multiple active seasons.

Each preview contains candidate JSON, `canonical.diff`, `reconciliation.md`, `reconciliation.json`, an unapproved `review.template.json`, and immutable hash-named before-image JSON for rollback. Reports include before/after reconciliation, every changed completed result, missing source rows, provenance and expected hashes. Review artifacts cannot be written under `src`, where Vite might import them as canonical data. Retain each reviewed artifact directory; use unique `--out` locations per proposed change.

Existing file-based entry point and positional year/source-year remain:

```sh
node scripts/history/import-frb.mjs 2026 2026 --source-dir /tmp/frb-export --out /tmp/week-review
```

The compatibility path takes boundaries and prior completion from the existing canonical snapshot, not max W+L. Advancing an unversioned 2026 cutoff requires explicit reviewed `--through-week 11` and every corresponding source result. Standings must reconcile; no podium row finalizes the season. Legacy unchanged file replays are supported; historical changes require separate migration/review.

V2 FRB imports use a source-neutral manifest with a complete base `season` (v2 metadata/evidence and schedule), plus `statuses: {"matchup-id": {"status":"completed", "completionEvidenceId":"source-evidence-id"}}`. CSV supplies actual scores and source standings; verified completion is not inferred from scores. The manifest must contain genuine source evidence with hashes for the archived files. CSV parsing supports quoted commas/newlines, distinguishes blanks from zero, and rejects ambiguous files, headers, identity mappings, duplicate results and contradictory totals. A complete source snapshot is the default; `--partial` explicitly accepts a reviewed subset while preserving the full expected schedule and reporting missing source rows.

```sh
node scripts/history/import-frb.mjs 2027 --manifest /tmp/frb-manifest.json --source-dir /tmp/frb-export --artifacts-root /tmp/archive --out /tmp/week-review
```

This is command syntax, **not authorization to initialize or import real 2027 data**. Human review must bind the FRB source artifact manifest hash from the generated template, and apply rechecks those source bytes. A normalized manual/file/Yahoo-export candidate can use `--candidate` through the same transaction validator; no network provider integration exists.

## Explicit transitions

```sh
node scripts/history/transition-season.mjs initialize 2027 --candidate /tmp/new-season.json --out /tmp/init-review
node scripts/history/transition-season.mjs certify_regular 2027 --manifest /tmp/certificate-action.json --out /tmp/cert-review
node scripts/history/transition-season.mjs start_postseason 2027 --manifest /tmp/start-action.json --out /tmp/post-review
node scripts/history/transition-season.mjs finalize 2027 --manifest /tmp/final-action.json --out /tmp/final-review
node scripts/history/transition-season.mjs amend_finalized 2027 --manifest /tmp/amend-action.json --out /tmp/amend-review
```

Except initialize, an action manifest has `expectedRevision`, `evidenceId`, optional `reason`, optional replacement `regularSeasonEvidenceId`/`postseasonEvidenceId` references when renewing dependent certificates, and `patch` containing actual evidence/results/qualification/placement data. Ordinary lifecycle fields/revisions cannot be overwritten through patch. A minimum regular-certification example:

```json
{
  "expectedRevision": 4,
  "evidenceId": "regular-certificate",
  "patch": {
    "evidence": {
      "regular-certificate": {
        "sourceType": "manual",
        "artifactRef": "evidence/reviewed-regular-results.json",
        "artifactSha256": "REPLACE_WITH_ACTUAL_SHA256",
        "sourceRevision": "authoritative-source-revision",
        "capturedAt": "2027-01-01T00:00:00Z",
        "approvedBy": "ACTUAL_REVIEWER",
        "approvedAt": "2027-01-01T00:00:00Z",
        "assertions": [{"kind": "regular_results", "digest": "REPLACE_WITH_DIGEST_OF_SCHEDULE_AND_COMPLETED_RESULTS"}]
      }
    }
  }
}
```

The placeholders intentionally do not validate. Follow `seasonContract.js` fact functions and actual archived evidence; copying an example is not approval. Initialization requires a complete scheduled v2 season at revision 1 with zero completed games. New manager registry entries may be supplied via `--registry-candidate`, only with initialization; existing entries/aliases cannot change.

Regular certification requires every expected game complete and reconciled, but unresolved exact wins/PF seeding can remain pending. Verified playoff qualification is independent evidence; do not derive it from current top six or simulations. Postseason completion, round classification, byes and required outcomes use explicit evidence. Unknown third-place requirements block finalization. Required third place needs its actual verified result; not-awarded and approved-unavailable are distinct, and neither creates a third-place award.

Finalized data only changes through `amend_finalized` with a reason, expected revision, reviewed corrections and renewed dependent certificates. Never reopen an old finalized season casually while another is active. An invalidated finalization that cannot be recertified blocks the amendment; handle any withdrawal/reopen as a separately reviewed maintenance migration.

## Apply after review

Copy the generated template to a separate review file, inspect the candidate/diff/reconciliation/evidence, fill in real approval metadata and required decisions, then rerun the **same command** with:

```sh
# Only after explicit review and authorization for the particular canonical change:
node scripts/history/import-frb.mjs --candidate /tmp/candidate.json --artifacts-root /tmp/archive --out /tmp/import-review --apply --review /tmp/approved-review.json
```

Use the same `--apply --review` flags with lifecycle commands. Retroactive result changes require `allowCorrections: true` and a recorded reason. An amendment reason must match the reviewed request. Stale revision, canonical/registry byte changes, altered artifacts, mismatched hashes or changed candidate bytes reject before publication. Identical result replays do not increment revision or produce duplicate achievements. Source/configuration/regular pairing/identity changes cannot silently replace the established season contract.

The commands never commit, push, merge or deploy. Inspect the resulting Git diff and run tests, validator, lint/build and relevant browser checks before separately authorized release actions. Approval metadata is a review record, not an authentication subsystem; authorized operators are responsible for source authority.

## Publication, crashes and rollback

A repository writer lock prevents concurrent commands. Validation, source verification, revision checks and complete-repository scopes run before any canonical write. For a single season file, bytes are staged in a same-directory exclusive temporary file, flushed, then renamed and its parent flushed. A publication journal holds hash-checked backups and review/action metadata before the canonical write begins.

A registry-plus-season update uses several renames and **is not filesystem atomic**. Such a review must explicitly set `offline: true`; stop Vite/live consumers while applying. Stage and review the complete candidate tree, then restart only after validation or rollback. A live multi-file publication mechanism is not implemented.

Ordinary caught write errors attempt full rollback from the journal. An abruptly terminated publisher leaves `.season-import-transaction/manifest.json` and a lock. Stop consumers, ensure the old publisher is gone, inspect the journal/reports, then explicitly recover:

```sh
node scripts/history/import-frb.mjs --root /path/to/repository --recover --apply
```

Recovery refuses a still-running publisher or canonical bytes that match neither recorded before nor candidate hash. It verifies all backup hashes before restoring, removes known interrupted temporary files, restores old bytes (or removes a newly initialized file), and clears the journal/lock. A crash after all renames but before journal cleanup can therefore roll back to the prior snapshot; reimporting later is safe. Never blindly delete an unexplained journal or external changes. If a crash occurred before any valid manifest was persisted, no canonical publication has begun; verify recorded base hashes with consumers stopped, archive diagnostics, then explicitly remove abandoned staging/lock/temp files. Do not treat deletion as recovery of an unknown state.

For an already successful publication, rollback is a new reviewed revision/amendment, not blindly copying an old file over current data. Retain immutable before images, canonical diff, review and provenance. Validate the rollback's complete repository and expected current hashes. A finalized amendment remains finalized while replaced, preventing a second active season. Git provides version history only when the operator separately chooses to commit; the import tools do not do so automatically.

## 2026 migration checkpoint — preview only

```sh
node scripts/history/migrate-season.mjs --out /workspace/artifacts/phase6b/migration
node scripts/history/validate-season.mjs --candidate /workspace/artifacts/phase6b/migration/2026.candidate.json --artifacts-root /workspace/artifacts/phase6b/migration
```

The migration command rejects `--apply`. Its candidate keeps existing IDs, names, schedule, scores (including unplayed zero placeholders), standings and cutoff. It adds explicit completion, independent lifecycle flags, reconciled ties/games and real archived snapshot/configuration provenance. Rank-zero source sentinels remain unverified; qualification, postseason classifications, regular certification and finalization are not fabricated. Evidence archives are immutable and outside publication targets, so later approved migration cannot destroy its own provenance.

No actual canonical migration, certification, finalization or 2027 initialization is part of Phase 6B. Applying a reviewed migration later requires separate approval and the generic reviewed transaction route with operation migrate; do not mistake code availability for that approval.

## Supported successful migration rollback (Phase 7A.1)

Every successful publication now retains a hash-chained, append-only record under
`.season-import-audit/SEASON/`. Records contain the exact before/after bytes,
registry hash, review, revisions and deterministic migration identity. Back up
this directory with the source/review bundle; it is ignored by Git and never
loaded by Vite. Hashes detect corruption, not an adversary who can replace all
operator records. Review identity/source authority remains an operator duty.

Current migration identity is SHA-256 of canonical `{kind:'season-schema-migration-v2',
season,beforeHash,afterHash,configurationIdentity}`. Historical v1 byte-pair
identities remain readable evidence but cannot authorize current replay/rollback. Preview reconciliation and review templates expose
`migrationId` and `auditHead`; a completed review must bind both in addition to
all existing fields. Old reviews missing these bindings reject. A new
publication records its parent audit hash, exact snapshots and the review;
canonical and audit publication share the recovery journal. The season rename
is atomic, but the combined canonical/audit file sequence is **not filesystem
atomic**. Do not run consumers during migration/rollback maintenance.

Only the first migrated state can roll back to its original unversioned schema.
Use the identity and candidate SHA from that migration, and original migrated
revision 1 (do not use the current revision after a subsequent import):

```sh
node scripts/history/rollback-migration.mjs --root /path/to/repo --migration-id MIGRATION_ID --expected-revision 1 --current-sha256 MIGRATED_SHA256 --out /tmp/rollback-review
# Inspect candidate bytes, canonical.diff, reconciliation.json and source audit.
# Copy review.template.json to a separate file and enter real approval metadata.
node scripts/history/rollback-migration.mjs --root /path/to/repo --migration-id MIGRATION_ID --expected-revision 1 --current-sha256 MIGRATED_SHA256 --out /tmp/rollback-review --apply --review /tmp/approved-rollback.json
```

Placeholders intentionally do not execute. Dry-run returns `dryRun:true` and
writes review artifacts only. Apply returns `applied:true`; exact original
canonical bytes are restored, including formatting. A repeated rollback request
against that exact restored state returns `noop:true`; it adds no revision or
publication record. Incorrect identities, missing/corrupted records/snapshots,
wrong expected revision/hash, changed registry/canonical bytes or **any** later
published revision (including an import, amendment or evidence update) reject
with exit 1. No force override exists. The audit head is checked again under the
writer lock, so old reviews/plans cannot bypass a later transaction.

External configuration and source provenance archives were never changed by
migration: retain them, the original migration record and the new rollback
record. They remain historical evidence, not active data; rollback deletes none
of them. The only restored production file is the season snapshot. A stale
migration/rollback must never erase later legitimate results. Such changes need
a separately reviewed forward amendment/maintenance plan.

Interrupted rollback uses the **same explicit recovery command** as interrupted
import: `node scripts/history/import-frb.mjs --root /path/to/repo --recover --apply`.
With the publisher stopped, recovery verifies all canonical/audit before/after
hashes and backups, restores the pre-rollback migrated snapshot, removes any
partially published audit record, and retains prior history. Recovery is not a
successful-publication rollback. In-process errors also recover from the journal.
Pre-manifest abandoned staging still requires the documented inspection steps.

### Identical migration replay

Rerun the same reviewed `import-frb --operation migrate --candidate ...` command
with a fresh preview/review. If the full candidate bytes match the latest durable
migration record and current canonical bytes exactly, it returns a successful
`noop:true`: no season write, revision increment, new source archive, provenance
entry or publication record. Validation still checks the candidate/source bytes.
A schema-v2 file without a matching latest migration record is not proof of a
completed migration. Conflicting candidates, modified bytes and requests after
any later revision reject. The audit head/review binding is rechecked under lock.

After rollback, the restored unversioned snapshot can be migrated again, but this
is a **new reviewed transaction**, not a no-op. It starts v2 revision 1 again,
keeps the same deterministic migration identity for the same source/target
bytes, and records a new parent-linked publication. The old review cannot be
reused because the audit head changed. Prior migration/rollback records remain.

### Evidence-only revisions

Replay equality includes **all evidence**, excluding only the revision counter.
Preview `changeKind` distinguishes statistical, lifecycle, evidence_only,
metadata and identical requests; schema migrations have their own schema_migration label (not a statistical correction). Changed sourceRevision, artifact/provenance or
assertions under existing evidence IDs are not silently discarded. Any real
change requires the next revision; a truly identical request (including a
proposed +1 revision with unchanged content) remains a no-op at the old revision.
A no-op preview emits review diagnostics but creates no before-image archive;
no-op apply creates no canonical write, audit record or provenance entry.

A normalized evidence-only candidate follows the same reviewed import commands
and actual artifact verification as result imports. Missing manual approvals,
stale/mismatched assertion facts, altered source bytes, unbound reviews and stale
revisions reject. A valid matching digest is not independent authorization: the
operator still reviews authoritative evidence and fills the separate real review.
For finalized seasons use `amend_finalized` with a reason and renewed dependent
evidence when applicable; ordinary imports, even provenance updates, cannot
bypass that workflow. Qualification changes need matching verified qualification
assertions; appearances still require regular certification. Evidence updates
alone do not change lifecycle flags, certify/finalize seasons or grant podiums.
Every applied evidence revision retains the old and new bytes and review in the
audit chain, and invalidates a prior migration's rollback/replay eligibility.

### Phase 7A.3 precision admission

Use parseNumericJSON for external JSON and decimalNumber for external CSV numeric
tokens; native JSON.parse/Number at an ingress can already have lost information.
The supported domain and 1024-character token limit are defined in the lifecycle
contract. JSON/FRB inputs that cannot round-trip without changing decimal value
reject before normalization. Complete source PF/PA sums are accumulated exactly;
unrepresentable final totals reject instead of rounding. Keep canonical files
unchanged and use reviewed corrections only with supported values. The Vite raw
history-JSON pre-transform enforces the same boundary for dev/build imports.
This application limit is not evidence of Yahoo's official scoring precision.

### Phase 7A.3 effective configuration binding

Every preview/review now includes configurationIdentity and the deterministic
configuration snapshot (effective values plus SHA-256 of src/config/playoffs2026.js).
Migration identity v2 also binds configurationIdentity; registry hashes remain
separately mandatory approval fields. The current live dependency closure is one
standalone data-only `export const playoffRules = Object.freeze({...})` module.
The importer parses its literal values without executing JS. Imports, reexports,
computed values, prototype keys or other dependencies reject explicitly; future
module dependencies require a separately supported binding extension, not silent
omission. Candidate 2026 rules must agree with both this live source and the
already verified 2026 contract. A fresh review can accept valid formatting/comment
changes; it cannot authorize an unsupported league-rule change by itself.

The live snapshot is re-read before apply, under the writer lock, immediately
before/after each rename, and before journal cleanup. Rollback and replay require
the original configuration binding too. Old records without such a binding remain
historical evidence but cannot authorize new reverse/replay operations. No live
configuration is overwritten with archived configuration. Any drift rejects;
restore the actual reviewed source offline or regenerate/inspect a fresh preview
and obtain a fresh approval. Never edit an approval hash to match new source.

Offline maintenance MUST stop app/Vite/worker readers, configuration editors and
all noncooperating writers. The lock excludes cooperating importer writers only;
it is not an OS-wide lock on config files or proof that readers are stopped.
Source checks detect observed drift, not all transient ABA changes by arbitrary
processes. An existing built bundle or module cache must be restarted/rebuilt from
the reviewed source; no claim of remote-process introspection is made. A detected
in-process drift rolls back canonical/audit writes without touching the changed
config. Explicit crash recovery refuses mismatched live configuration; restore
reviewed config offline first, then run the documented --recover --apply command.

### Phase 7A.3 complete write set and offline attestation

A preview now binds writeSetIdentity: exact changed canonical/registry paths and
before/after hashes, the audit namespace/sequence/parent reservation, and staging
policy. The audit basename is the hash of the filled approved receipt; its exact
name cannot be placed inside its own hash. resolvePublicationWrites and
 describePublicationWriteSet deterministically resolve that name from the filled
review BEFORE offline approval or any lock/journal/publication write. The latter
also lists the lock, journal, numbered backups and same-directory temporary files.
Use these exported functions for an exact filled-review dry-run inspection.
Changing the planned write set after review rejects. There is no supported
late-added committed artifact outside that bound plan.

Every non-noop publication writes at least a season file AND an audit receipt.
Consequently migration, ordinary imports, amendments, evidence revisions and
rollback require literal boolean `offline: true`. Missing, false or string values
reject before canonical/audit/lock/journal writes. No-op replay has an empty
committed and staging write set, needs no offline attestation and creates no
transaction/receipt/archive. Preview files/source archives are separate review
artifacts outside the live consistency boundary, not additional hidden apply
writes. The generated template is still unapproved with offline false; the
operator must fill both the new write-set binding and offline attestation.

Offline is an operator attestation, not proof enforced against arbitrary readers
or configuration editors. Stop them and other writers during publication/recovery.
Each committed file is separately staged/fsynced/renamed; this is NOT multi-file
atomic publication. The journal provides explicit rollback for tested caught
errors/process exits after either canonical or receipt rename. Those tests do
not establish power-loss, storage-failure or filesystem-wide crash durability.
Recover only after the publisher is gone and reviewed config/source hashes match;
retain review/diagnostic evidence. Prior committed audit history is retained.
