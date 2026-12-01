import {decimalSum} from './decimal.js'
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
    ...(season.schemaVersion===2&&games.some(g=>g.week>season.completedThroughWeek)?{noncontiguousCompletion:true,regularSeasonStartWeek:season.regularSeasonStartWeek}:{}),
    physicalMatchups: games.length,
    teamGames: games.length * 2,
    completedWeeks: scopes.fullyObservedRegularSeasonWeeks.filter(w => w.season === season.season).length,
  }
}
export function scoringSeasonStatus(row) {
  if(row.partialSeason&&row.noncontiguousCompletion)return `${row.season} · In progress · ${row.physicalMatchups} completed games · ${row.completedThroughWeek<row.regularSeasonStartWeek?'No contiguous completed weeks':`Contiguous through Week ${row.completedThroughWeek}`}`
  return row.partialSeason ? `${row.season} · In progress · Through Week ${row.completedThroughWeek}` : String(row.season)
}

export function buildScoringTrends(historicalSeasons, startYear, endYear, {scopes} = {}) {
  return scoringSeasons(historicalSeasons, startYear, endYear, scopes)
    .map((season) => {
      const totals = new Map(),samples=new Map()
      const precise=scopes && !scopes.lifecycles[season.season].legacy
      for (const game of season.matchups ?? []) {
        if (game.week < season.regularSeasonStartWeek || game.week > season.regularSeasonEndWeek) continue
        for (const side of [game.home, game.away]) {
          if (!side?.managerId || !Number.isFinite(side.score)) continue
          const previous = totals.get(side.managerId) ?? { points: 0, games: 0 }
          if(!samples.has(side.managerId))samples.set(side.managerId,[])
          samples.get(side.managerId).push(side.score)
          totals.set(side.managerId, { points: precise?0:previous.points+side.score, games: previous.games + 1 })
        }
      }
      if(precise)for(const [id,entry]of totals)entry.points=decimalSum(samples.get(id))
      const all = [...totals.values()]
      const leaguePoints = precise?decimalSum(all.map(t=>t.points)):all.reduce((sum, entry) => sum + entry.points, 0)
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
