import { scoringMethodology, scoringRegime } from '../config/scoringRegimes.js'
import { buildGameRecordRows } from './recordAnalytics.js'
import { buildHistoryScopes } from './historyScopes.js'
import { addCents, addScores, fromCents, sumScores, toCents } from './scoringCents.js'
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

export const REFERENCE_PPG = scoringMethodology.reference.ppg
export const MIN_ADJUSTED_CAREER_GAMES = 50

function calibrationFor(year, approvedModernSeasons) {
  const regime = scoringRegime(year, approvedModernSeasons)
  const multiplier = regime === null ? null : scoringMethodology.regimes[regime].multiplier
  return { regime, multiplier, normalizationStatus: regime === null ? 'pending' : 'approved' }
}

export function normalizationMultiplier(year, approvedModernSeasons) {
  return calibrationFor(year, approvedModernSeasons).multiplier
}

export function adjustedGameScore(score, multiplier) {
  if (!Number.isFinite(score) || !Number.isFinite(multiplier) || multiplier <= 0) {
    throw new RangeError('Invalid game score or multiplier')
  }
  return score * multiplier
}

export function ppgPlus(score, leaguePPG) {
  if (!Number.isFinite(score)) throw new RangeError('Invalid score')
  if (!Number.isFinite(leaguePPG) || leaguePPG <= 0) throw new RangeError('Expected positive league PPG')
  return score / leaguePPG * 100
}

export function eligibleForAdjustedCareer(games) {
  return Number.isInteger(games) && games >= MIN_ADJUSTED_CAREER_GAMES
}

export function buildAdjustedLeaderboard(careers) {
  const eligible = careers.filter(row => eligibleForAdjustedCareer(row.games))
  // A partial ranking would silently exclude qualifying managers.
  if (eligible.some(row => !Number.isFinite(row.adjustedPPG))) return null
  return eligible
    .sort((a, b) => b.adjustedPPG - a.adjustedPPG)
}

function summarizeScores(rows) {
  const games = rows.length
  // Sum actual cents once per year before applying either weight. This also
  // applies to ranges rebuilt from the normalized game rows by historyScoring.
  const annual = new Map()
  let cents = 0
  let indexGames = 0
  for (const { season, multiplier, leaguePPG, score } of rows) {
    const year = annual.get(season) ?? { multiplier, leaguePPG, cents: 0 }
    const value = toCents(score)
    if (leaguePPG !== null) indexGames++
    year.cents = addCents(year.cents, value)
    cents = addCents(cents, value)
    annual.set(season, year)
  }

  const points = fromCents(cents)
  let indexTotal = 0
  let adjusted = 0
  let pending = false
  let unchanged = true
  for (const year of annual.values()) {
    const total = fromCents(year.cents)
    if (year.leaguePPG !== null) indexTotal += ppgPlus(total, year.leaguePPG)
    if (year.multiplier === null) pending = true
    else adjusted += adjustedGameScore(total, year.multiplier)
    if (year.multiplier !== 1) unchanged = false
  }
  // Use the exact cent total for Modern-only careers, including multi-year ranges.
  const adjustedPoints = pending ? null : unchanged ? points : adjusted
  return {
    games, points, rawPPG: points / games, adjustedPoints,
    adjustedPPG: pending ? null : adjustedPoints / games,
    ppgPlus: indexGames ? indexTotal / indexGames : null,
    normalizationStatus: pending ? 'pending' : 'approved',
  }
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
export function buildScoringNormalization(history, managerIds, {
  includeCurrentSeason = false, approvedModernSeasons,
} = {}) {
  const scopes = buildHistoryScopes(history, { managerIds, includeCurrentSeason })
  return normalizeScoringScopes(scopes, { approvedModernSeasons })
}

// Coverage follows the history switch. Certification remains independent of it.
// buildHistoryScopes validates every expected participant and completed score.
export function normalizeScoringScopes(scopes, { approvedModernSeasons } = {}) {
  const games = []
  const seasons = []
  // Observed games count for career scoring immediately. Only PPG+ needs
  // the certified annual denominator. Never include scheduled placeholders.
  for (const season of Object.values(embeddedH2HSeasons(scopes))) {
    const rows = buildGameRecordRows([season])
    if (!rows.length) continue
    const leaguePPG = scopes.completedRegularSeasons[season.season] ? leagueScoringAverage(rows) : null
    const calibration = { leaguePPG, ...calibrationFor(season.season, approvedModernSeasons) }
    const { multiplier } = calibration
    seasons.push({ season: season.season, games: rows.length, ...calibration })
    for (const row of rows) {
      const adjustedScore = multiplier === null ? null : adjustedGameScore(row.score, multiplier)
      games.push({ ...row, ...calibration, adjustedScore })
    }
  }
  const managerSeasons = buildManagerSeasonScoring(games)
  const careers = buildManagerCareerScoring(games)
  const leaderboard = buildAdjustedLeaderboard(careers)
  return {
    seasons, games, managerSeasons, careers, leaderboard,
    leaderboardStatus: leaderboard === null ? 'pending' : 'approved',
  }
}
