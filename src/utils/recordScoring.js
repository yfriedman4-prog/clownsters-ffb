import { eligibleForCareerPPG, rankRows } from './recordAnalytics.js'
import {
  buildManagerCareerScoring, buildManagerSeasonScoring, leagueScoringAverage, normalizationMultiplier,
} from './scoringAnalytics.js'

export function formatRelativeScore(value) {
  if (!Number.isFinite(value)) return '—'
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return sign + Math.abs(value).toFixed(1) + '%'
}

function adjustedRows(rows, summaries, key) {
  const byKey = new Map(summaries.map(row => [key(row), row]))
  const result = []
  for (const row of rows) {
    const summary = byKey.get(key(row))
    // Never rank a partial career, or silently remove an uncalibrated contender.
    if (summary?.games !== row.games || !Number.isFinite(summary?.adjustedPPG)) return null
    result.push({ ...row, adjustedPPG: summary.adjustedPPG })
  }
  return result
}

// Raw populations already reflect the selected period and lifecycle rules.
// Only complete regular seasons can supply an annual denominator.
export function buildScoringRecords({ gameRows, careerRows, seasonRows, regularSeasons }, limit = 10) {
  const annual = new Map()
  for (const game of gameRows) {
    if (!annual.has(game.season)) annual.set(game.season, [])
    annual.get(game.season).push(game)
  }
  const games = []
  const relative = []
  const pendingYears = []
  for (const [year, rows] of annual) {
    const leaguePPG = regularSeasons[year] ? leagueScoringAverage(rows) : null
    if (leaguePPG === null) pendingYears.push(year)
    const multiplier = normalizationMultiplier(year)
    for (const row of rows) {
      games.push({ ...row, leaguePPG, multiplier })
      if (leaguePPG !== null) relative.push({ ...row, leaguePPG, relativePercent: (row.score / leaguePPG - 1) * 100 })
    }
  }

  const eligible = careerRows.filter(row => eligibleForCareerPPG(row.games))
  const careers = adjustedRows(eligible, buildManagerCareerScoring(games), row => row.managerId)
  const seasons = adjustedRows(seasonRows, buildManagerSeasonScoring(games), row => row.season + ':' + row.managerId)
  function board(rows, field, direction = 'max') {
    if (!rows) return { field, pending: true, holders: [], leaderboard: [] }
    const leaderboard = rankRows(rows, field, direction, limit)
    const holders = leaderboard.filter(row => row[field] === leaderboard[0][field])
    return { field, holders, leaderboard }
  }
  function relativeBoard(direction) {
    const rows = relative.length ? relative : null
    return { ...board(rows, 'relativePercent', direction), pendingYears }
  }
  return {
    career: { pointsPerGame: board(careers, 'adjustedPPG') },
    season: { pointsPerGame: board(seasons, 'adjustedPPG') },
    game: {
      highestScore: relativeBoard('max'),
      lowestScore: relativeBoard('min'),
    },
  }
}
