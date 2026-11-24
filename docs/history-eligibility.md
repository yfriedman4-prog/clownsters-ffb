# Historical eligibility foundation (Phase 2)

This foundation is not connected to production pages. The regression fixture was captured before production edits at main `89d38106e9d43d82f27a298bb04df07660b4cf44`. `node --test tests/historyRegression.test.mjs` recomputes the existing analytics and compares their outputs. `tests/helpers/historyBaseline.mjs` contains the explicit capture adapter; fixture changes require deliberate review, never automatic test-time regeneration. Large H2H matrices and game logs use SHA-256 digests in addition to per-pair statistics/streaks. Fixtures contain computed outputs, not a replacement season source.

## Known behavior intentionally frozen

- Legacy analytics infer playoff appearances from top-six regular-season results. This is not verified qualification evidence.
- Era Comparisons omits the derived 2012 tie when the standings omit a ties field.
- Era PPG averages season averages equally; career PPG is game-weighted.
- The existing 2025 comparison script compares full names to legacy short labels and reports 27 failures. Fixture validation separately protects both canonical 2025 game statistics and the legacy dashboard standings.
- Historical scoring formats are not normalized by this work.
- Production historical filters, minimum-season thresholds and layouts remain unchanged.
