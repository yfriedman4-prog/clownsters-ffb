import { currentPlayoffs } from './currentPlayoffAnalytics.js'
import { getPlayoffQualification } from './historyScopes.js'

// Only record totals consume these contributions. A projected bye slot alone
// cannot confirm participation. Require both actual rounds and the full roster.
export function activePlayoffAchievements(scopes) {
  const season = scopes.activeSeason
  const life = scopes.lifecycles[season?.season]
  if (!scopes.includeCurrentSeason || !life?.active || !life.regularSeasonComplete ||
      life.leagueSeasonComplete || scopes.completedLeagueSeasons[season.season] ||
      !season.playoffQualification) return []
  const { seeds, championship } = currentPlayoffs(season)
  if (!championship || [...championship.quarters, ...championship.semis].some(g => g.status === 'pending')) return []
  if (!seeds.every(t => getPlayoffQualification(scopes, season.season, t.managerId) ===
      (t.qualified ? 'qualified' : 'not_qualified'))) return []
  const byes = new Set(championship.byes.map(t => t.managerId))
  return seeds.filter(t => t.qualified).map(({managerId}) => ({ managerId, bye: byes.has(managerId) }))
}
