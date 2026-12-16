import { buildGameRecordRows } from './recordAnalytics.js'
import { buildHistoryScopes } from './historyScopes.js'
import {addScores,sumScores} from './scoringCents.js'
import { embeddedH2HSeasons } from './historyIntegration.js'

// Reuse the unified completed-game projection; unscoped callers retain legacy behavior.
function scoringSeasons(history, startYear, endYear, scopes, completedRegularOnly = false) {
  return Object.values(scopes ? embeddedH2HSeasons(scopes) : history)
    .filter(s => (scopes || s.seasonStatus !== 'in_progress') && s.season >= startYear && s.season <= endYear)
    .filter(s => !completedRegularOnly || !scopes || scopes.completedRegularSeasons[s.season])
    .sort((a,b) => a.season - b.season)
}
function observationMetadata(scopes, season) {
  if (!scopes || scopes.lifecycles[season.season].legacy) return {}
  const games = scopes.completedRegularSeasonMatchups.filter(g => g.season === season.season)
  return {
    partialSeason: !scopes.lifecycles[season.season].regularSeasonComplete,
    completedThroughWeek: season.completedThroughWeek,
    physicalMatchups: games.length,
    teamGames: games.length * 2,
    completedWeeks: scopes.fullyObservedRegularSeasonWeeks.filter(w => w.season === season.season).length,
  }
}
export function scoringSeasonStatus(row) {
  return row.partialSeason ? `${row.season} · In progress · Through Week ${row.completedThroughWeek}` : String(row.season)
}

export function buildScoringTrends(historicalSeasons, startYear, endYear, {scopes} = {}) {
  return scoringSeasons(historicalSeasons, startYear, endYear, scopes)
    .map((season) => {
      const precise=scopes && !scopes.lifecycles[season.season].legacy
      const totals = new Map()
      for (const game of season.matchups ?? []) {
        if (game.week < season.regularSeasonStartWeek || game.week > season.regularSeasonEndWeek) continue
        for (const side of [game.home, game.away]) {
          if (!side?.managerId || !Number.isFinite(side.score)) continue
          const previous = totals.get(side.managerId) ?? { points: 0, games: 0 }
          totals.set(side.managerId, { points: precise?addScores(previous.points,side.score):previous.points + side.score, games: previous.games + 1 })
        }
      }
      const all = [...totals.values()]
      const leaguePoints = precise?sumScores(all.map(entry=>entry.points)):all.reduce((sum, entry) => sum + entry.points, 0)
      const leagueGames = all.reduce((sum, entry) => sum + entry.games, 0)
      if (scopes && !leagueGames) return null
      const leagueAverage = leagueGames ? leaguePoints / leagueGames : null
      return {
        season: season.season,
        ...observationMetadata(scopes, season),
        leagueAverage,
        managers: Object.fromEntries([...totals].map(([id, entry]) => [id, {
          games: entry.games,
          points: entry.points,
          ppg: entry.points / entry.games,
          relative: leagueAverage ? (entry.points / entry.games / leagueAverage) * 100 : null,
        }])),
      }
    }).filter(Boolean)
}

// One observation per team's completed regular-season matchup (not one per matchup).
export function buildScoringDistributions(historicalSeasons, startYear, endYear, managerId = 'all', {scopes} = {}) {
  const quantile = (sorted, p) => {
    const position = (sorted.length - 1) * p
    const lo = Math.floor(position), hi = Math.ceil(position)
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (position - lo)
  }
  return scoringSeasons(historicalSeasons, startYear, endYear, scopes)
    .map((season) => {
      const scores = []
      for (const game of season.matchups ?? []) {
        if (game.week < season.regularSeasonStartWeek || game.week > season.regularSeasonEndWeek) continue
        for (const side of [game.home, game.away]) {
          if (side?.managerId && Number.isFinite(side.score) && (managerId === 'all' || side.managerId === managerId)) scores.push(side.score)
        }
      }
      if (!scores.length) return null
      scores.sort((a, b) => a - b)
      return { season: season.season, ...observationMetadata(scopes, season), count: scores.length, min: scores[0], q1: quantile(scores, .25), median: quantile(scores, .5), q3: quantile(scores, .75), max: scores[scores.length - 1] }
    })
    .filter(Boolean)
}

// Individual manager-season scoring performances; completed regular seasons only.
export function buildTopScoringSeasons(historicalSeasons, startYear, endYear, {scopes} = {}) {
  const eligible = Object.fromEntries(scoringSeasons(historicalSeasons, startYear, endYear, scopes, true).map(s => [s.season,s]))
  return buildScoringTrends(historicalSeasons, startYear, endYear, {scopes}).filter(row => eligible[row.season]).flatMap((row) => {
    const season = Object.values(historicalSeasons).find((s) => s.season === row.season)
    return Object.entries(row.managers).map(([managerId, stats]) => ({
      managerId, season: row.season, teamName: season?.seasonTeams?.find((t) => t.managerId === managerId)?.teamName ?? '—',
      ...stats, leagueAverage: row.leagueAverage,
      aboveLeague: row.leagueAverage == null ? null : stats.ppg - row.leagueAverage,
    }))
  }).filter((entry) => entry.games > 0 && Number.isFinite(entry.ppg))
}

// Matrix cells use the same completed regular-season scoring baseline as trends.
export function buildScoringHeatmap(historicalSeasons, startYear, endYear, {scopes} = {}) {
  return buildScoringTrends(historicalSeasons, startYear, endYear, {scopes}).map((row) => {
    const seasonData = Object.values(historicalSeasons).find((season) => season.season === row.season)
    return { ...row, teamNames: Object.fromEntries((seasonData?.seasonTeams ?? []).map((team) => [team.managerId, team.teamName])) }
  })
}

// Fixed 2018–2025 team-game mean. Never rebase when a new season is added.
export const REFERENCE_PPG = 132.171559633
export const MIN_ADJUSTED_CAREER_GAMES = 50

export function normalizationMultiplier(leaguePPG) {
  if (!Number.isFinite(leaguePPG) || leaguePPG <= 0) throw new RangeError('Expected positive league PPG')
  return REFERENCE_PPG / leaguePPG
}

export function adjustedGameScore(score, multiplier) {
  if (!Number.isFinite(score) || !Number.isFinite(multiplier) || multiplier <= 0) {
    throw new RangeError('Invalid game score or multiplier')
  }
  return score * multiplier
}

export function ppgPlus(adjustedPPG) {
  if (!Number.isFinite(adjustedPPG)) throw new RangeError('Invalid adjusted PPG')
  return adjustedPPG / REFERENCE_PPG * 100
}

export function eligibleForAdjustedCareer(games) {
  return Number.isInteger(games) && games >= MIN_ADJUSTED_CAREER_GAMES
}

export function buildAdjustedLeaderboard(careers) {
  return careers.filter(row => eligibleForAdjustedCareer(row.games))
    .sort((a, b) => b.adjustedPPG - a.adjustedPPG)
}

function summarizeScores(rows) {
  const games = rows.length
  const points = sumScores(rows.map(row => row.score))
  const adjustedPoints = rows.reduce((sum, row) => sum + row.adjustedScore, 0)
  const adjustedPPG = adjustedPoints / games
  return { games, points, rawPPG: points / games, adjustedPoints, adjustedPPG, ppgPlus: ppgPlus(adjustedPPG) }
}

// Group the same team-game observations for both scopes so a short season
// contributes only its actual games, even when a manager changed team names.
function managerScoring(rows, bySeason) {
  const groups = new Map()
  for (const row of rows) {
    const key = bySeason ? `${row.season}:${row.managerId}` : row.managerId
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row)
  }
  return Array.from(groups.values(), games => {
    const { managerId, season, teamName } = games[0]
    const identity = bySeason ? { managerId, season, teamName } : { managerId }
    return { ...identity, ...summarizeScores(games) }
  })
}

export function buildManagerSeasonScoring(games) {
  return managerScoring(games, true)
}

export function buildManagerCareerScoring(games) {
  return managerScoring(games, false)
}

export function leagueScoringAverage(rows) {
  if (!rows.length) throw new RangeError('No team-game scores')
  return sumScores(rows.map(row => row.score)) / rows.length
}

/** Pass canonical history and permanent IDs from managers.json. No settings or live scores are needed. */
export function buildScoringNormalization(history, managerIds, { includeCurrentSeason = false } = {}) {
  return normalizeScoringScopes(buildHistoryScopes(history, { managerIds, includeCurrentSeason }))
}

// Coverage follows the history switch. Certification remains independent of it.
// buildHistoryScopes validates every expected participant and completed score.
export function normalizeScoringScopes(scopes) {
  const games = []
  const seasons = []
  for (const season of Object.values(scopes.gameEligibleSeasons)) {
    if (!scopes.completedRegularSeasons[season.season]) continue
    const rows = buildGameRecordRows([season])
    const leaguePPG = leagueScoringAverage(rows)
    const multiplier = normalizationMultiplier(leaguePPG)
    seasons.push({ season: season.season, games: rows.length, leaguePPG, multiplier })
    for (const row of rows) {
      games.push({ ...row, adjustedScore: adjustedGameScore(row.score, multiplier) })
    }
  }
  const managerSeasons = buildManagerSeasonScoring(games)
  const careers = buildManagerCareerScoring(games)
  return { seasons, games, managerSeasons, careers, leaderboard: buildAdjustedLeaderboard(careers) }
}
