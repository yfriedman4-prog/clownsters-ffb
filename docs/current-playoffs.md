# Updating the active postseason

Run from the repository root with Node and Info-ZIP `unzip`. Keep the full FRB ZIP outside Git. The five dated CSV filenames supply the export date. The importer selects the requested season and matches the roster by platform owner ID before resolving owner names in the other files.

## Weekly procedure

1. Independently confirm the last **fully completed** week. FRB placeholders and legitimate zeros can look identical. Verify scores and winners against the league before advancing the cutoff.
2. Run a dry run. For the December 23 snapshot use the following command.

   ```sh
   node scripts/history/import-postseason.mjs --season 2026 --archive /path/to/FRB_all_2026-12-23.zip --through-week 15
   ```

3. Inspect added, updated, unchanged, retained and replaced pairings. Repeating this export should show ten unchanged games. For the next completed round, substitute the new archive and `--through-week 16`. Expect six updates and any newly exported Week 17 matches. Check all four Week 15 results and the new semifinal winners and losers against the proposed final and placement pairings.
4. Repeat the reviewed command with `--write` to update only the active JSON. Review `git diff`, run `node --test tests/*.test.mjs` and `npm run build`, and inspect Current Season → Playoffs. Run `tests/browser/currentPlayoffs.mjs` against the December 23 snapshot with Playwright and Chromium. Update the browser snapshot expectations when the verified round changes.

If the next round is independently confirmed underway, add `--in-progress-week 16` with cutoff 15 to retain provisional scores. Otherwise later games remain scheduled with no scores. An adapter can also set status per game. Scheduled games have no score fields. In-progress and completed sides have numeric scores validated at cent precision. Only completed, decisive results advance a team.

## Review and limits

- The importer checks every regular game and standing against the existing active season. Resolve discrepancies at the source. The postseason workflow cannot correct regular results.
- Completed postseason score changes stop the import and print before and after values. Only after reviewing and approving a correction, supply `--correction-reason "review reference"` and review the dry run again. Save the resulting report with the review. A change that contradicts progression still blocks import.
- The supported format has two six-team draws with two byes each, then four, six and four total games across the three weeks. A complete round schedule may replace old scheduled pairings. Omitted results are retained with their prior export date. Missing completed rounds, unresolved ties and contradictory participants require review.
- The active model reads `postseasonMatchups` with week, status and home/away manager IDs, plus `postseasonCompletedThroughWeek` and `postseasonSource`. Another provider can supply this same shape after identity, status and precision checks. Byes and unknown slots exist only in the presentation model. Finalization and archive rollover remain separate decisions.
