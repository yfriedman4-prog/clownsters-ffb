import { buildScoringTrends } from './scoringAnalytics.js'

import { LEAGUE_ERAS, resolveLeagueEras } from '../config/leagueEras.js'
import { playedSeasonRows } from './historyIntegration.js'
import { eligibleForPostseasonAchievement } from './historyScopes.js'
const COLORS = {'high-school':'#e7b654', revival:'#f07878', modern:'#579eff'}
const mean = (values) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
const round = (value) => value == null ? null : Math.round(value * 10) / 10

export function buildEraComparisons(history, {scopes} = {}) {
  const eligible = scopes?.gameEligibleSeasons ?? Object.fromEntries(Object.entries(history).filter(([,s]) => s.seasonStatus !== 'in_progress'))
  const eras = resolveLeagueEras(eligible).filter(e => e.id !== 'all').map(e => {
    const definition = LEAGUE_ERAS.find(d => d.id === e.id)
    return {id:e.id,label:e.label,start:definition.start,end:definition.end ?? e.end,color:COLORS[e.id]}
  })
  const trends = buildScoringTrends(history, -Infinity, Infinity, {scopes})
  return eras.map((era) => {
    const seasons = trends.filter((s) => s.season >= era.start && s.season <= era.end && Number.isFinite(s.leagueAverage))
    const scoring = seasons.map((s) => {
      const entries = Object.entries(s.managers).map(([managerId, row]) => ({ managerId, ...row })).filter((row) => Number.isFinite(row.ppg))
      const ppg = entries.map((row) => row.ppg).sort((a, b) => a - b)
      return { year: s.season, ...(s.partialSeason != null ? {partialSeason:s.partialSeason,completedThroughWeek:s.completedThroughWeek,teamGames:s.teamGames,completedWeeks:s.completedWeeks,...(s.noncontiguousCompletion?{noncontiguousCompletion:true,regularSeasonStartWeek:s.regularSeasonStartWeek,physicalMatchups:s.physicalMatchups}:{})} : {}), leagueAverage: s.leagueAverage, spread: ppg.length > 1 ? ppg.at(-1) - ppg[0] : null, teamPpg: entries }
    })
    const allTeamPpg = scoring.filter(s => !scopes || scopes.completedRegularSeasons[s.year]).flatMap((s) => s.teamPpg.map((row) => row.ppg))
    const wins = new Map(), titles = new Map()
    for (const s of seasons) {
      const season = eligible[s.season]
      // Preserve imported historical win-credit definitions, including the documented 2012 omission.
      // Nonlegacy games use explicit ties and completed-game totals, never current ranks.
      const rows = scopes && !scopes.lifecycles[s.season].legacy ? playedSeasonRows(scopes,s.season) : season.standings ?? []
      for (const row of rows) {
        if (!row.managerId) continue
        const prev = wins.get(row.managerId) ?? { wins: 0, games: 0, seasons: 0 }
        const games = (row.wins ?? 0) + (row.losses ?? 0) + (row.ties ?? 0)
        wins.set(row.managerId, { wins: prev.wins + (row.wins ?? 0) + (row.ties ?? 0) / 2, games: prev.games + games, seasons: prev.seasons + 1 })
      }
      const champion = (!scopes || scopes.lifecycles[s.season].legacy || scopes.lifecycles[s.season].leagueSeasonComplete && eligibleForPostseasonAchievement(scopes,s.season,'champion')) ? season.podium?.champion?.managerId : null
      if (champion) titles.set(champion, (titles.get(champion) ?? 0) + 1)
    }
    const managerWins = [...wins].map(([id, row]) => ({ id, ...row, pct: row.games ? row.wins / row.games * 100 : 0 })).sort((a, b) => b.pct - a.pct)
    const champions = [...titles].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
    const hasNonlegacy = scopes && seasons.some(s => !scopes.lifecycles[s.season].legacy)
    const lifecycleCounts = hasNonlegacy ? {
      completedRegularSeasons: seasons.filter(s => scopes.completedRegularSeasons[s.season]).length,
      completedLeagueSeasons: seasons.filter(s => scopes.completedLeagueSeasons[s.season]).length,
    } : {}
    return { ...era, seasons: seasons.length, ...lifecycleCounts, scoring, ppg: round(mean(scoring.map((s) => s.leagueAverage))), spread: round(mean(scoring.map((s) => s.spread).filter(Number.isFinite))), highest: allTeamPpg.length ? round(Math.max(...allTeamPpg)) : null, lowest: allTeamPpg.length ? round(Math.min(...allTeamPpg)) : null, managers: managerWins, champions, championCount: champions.reduce((n, c) => n + c.count, 0) }
  })
}
