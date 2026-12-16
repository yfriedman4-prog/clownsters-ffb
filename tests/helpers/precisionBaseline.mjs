import fs from 'node:fs'

// Keep the archived fixture intact. Derive only the affected fields from its
// original totals and annual observations, without calling production selectors.
export function precisionBaseline() {
  const fixture = JSON.parse(fs.readFileSync(new URL('../fixtures/history-baseline.json', import.meta.url)))
  function restoreRates(row) {
    if (!row || typeof row !== 'object') return
    if ('pointsPerGame' in row && row.games > 0) row.pointsPerGame = row.pointsFor / row.games
    for (const child of Object.values(row)) restoreRates(child)
  }
  restoreRates(fixture)
  for (const board of [fixture.leaderboards, fixture.recordBook.leaderboards.career, fixture.recordBook.leaderboards.season]) {
    board.pointsPerGame.sort((a, b) => b.pointsPerGame - a.pointsPerGame)
  }
  for (const era of fixture.eras) {
    const rates = era.scoring.flatMap(year => year.teamPpg.map(team => team.ppg))
    era.highest = Math.max(...rates)
    era.lowest = Math.min(...rates)
    era.ppg = era.scoring.reduce((sum, year) => sum + year.leagueAverage, 0) / era.scoring.length
    era.spread = era.scoring.reduce((sum, year) => sum + year.spread, 0) / era.scoring.length
  }
  for (const row of fixture.validated2025.legacyDashboardStandings) {
    row.averagePF = row.pointsFor / row.gamesPlayed
    row.averagePA = row.pointsAgainst / row.gamesPlayed
    row.averageMargin = row.pointDifferential / row.gamesPlayed
  }
  return fixture
}
