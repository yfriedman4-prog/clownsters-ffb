import { regularOrder } from './playoffAnalytics.js'
import { toCents } from './scoringCents.js'

// Two six-team draws. Infer paths from the participants, never a reseeding rule.
export function currentPlayoffs(season) {
  const end = season.regularSeasonEndWeek
  const through = season.postseasonCompletedThroughWeek ?? end
  const source = season.postseasonSource
  const games = season.postseasonMatchups ?? []
  const warnings = []
  const order = regularOrder(season)
  const model = { source, warnings, through, upcomingThrough: Math.max(through, ...games.map(g => g.week)),
    seedProvenance: 'inferred', classificationProvenance: 'inferred' }
  if (order.length !== 12 || order.some((t,i) => t.points === order[i-1]?.points &&
      t.winPercentage === order[i-1]?.winPercentage)) {
    warnings.push('Final standings do not establish unique seeds.')
    return model
  }
  const seeds = order.map(({ managerId }, i) => ({
    managerId, teamName: season.seasonTeams.find(t => t.managerId === managerId).teamName,
    seed: i+1, qualified: i < 6, bye: i % 6 < 2,
  }))
  const seen = new Set()
  const rows = []
  for (const game of games) {
    const { week, status } = game
    const sides = [game.home, game.away]
    const teams = sides.map(s => seeds.find(t => t.managerId === s?.managerId))
    const keys = teams.map(t => week + ':' + t?.managerId)
    if (!Number.isInteger(week) || week <= end || week > end+3 ||
        !['scheduled','completed','in_progress'].includes(status) ||
        teams.some(t => !t) || teams[0] === teams[1] || teams[0].qualified !== teams[1].qualified ||
        keys.some(k => seen.has(k)) || (week <= through && status !== 'completed')) {
      warnings.push('Invalid or duplicate matchup in Week ' + week)
      continue
    }
    keys.forEach(k => seen.add(k))
    const row = { week, status, teams }
    if (status !== 'scheduled') {
      try {
        const points = sides.map(s => toCents(s.score))
        row.teams = teams.map((t,i) => ({ ...t, score: sides[i].score }))
        if (status === 'completed') {
          if (points[0] === points[1]) warnings.push('Tied result requires review in Week ' + week)
          else {
            const index = Number(points[1] > points[0])
            row.winner = teams[index]
            row.loser = teams[1-index]
          }
        }
      } catch {
        warnings.push('Missing or invalid score in Week ' + week)
        continue
      }
    }
    row.teams.sort((a,b) => a.seed-b.seed)
    rows.push(row)
  }
  function draw(pool) {
    const byes = pool.slice(0,2)
    const quarters = [], semis = [], finals = [], lower = [], upper = []
    const pending = (offset, teams = []) => ({ week: end+offset, status: 'pending', teams })
    const winners = list => list.map(g => g.winner).filter(Boolean)
    const losers = list => list.map(g => g.loser).filter(Boolean)
    for (const game of rows.filter(g => g.teams[0].qualified === pool[0].qualified).sort((a,b) => a.week-b.week)) {
      const round = game.week-end
      const both = group => game.teams.every(t => group.includes(seeds[t.seed-1]))
      if (round === 1 && both(pool.slice(2)) && game.teams[0].seed + game.teams[1].seed === pool[0].seed*2+7)
        quarters.push(game)
      else if (round === 2 && both(losers(quarters))) lower.push(game)
      else if (round === 2 && both([...byes,...winners(quarters)]) && game.teams.filter(t => t.bye).length === 1)
        semis.push(game)
      else if (round === 3 && both(winners(semis))) finals.push(game)
      else if (round === 3 && both(losers(semis))) upper.push(game)
      else warnings.push('Unverified participant progression in Week ' + game.week)
    }
    if ((through >= end+1 && quarters.length !== 2) ||
        (through >= end+2 && semis.length + lower.length !== 3) ||
        (through >= end+3 && finals.length + upper.length !== 2))
      warnings.push('Incomplete results through Week ' + through)
    // Align the connecting lines with the observed semifinal opponents.
    semis.sort((a,b) => a.teams[0].seed-b.teams[0].seed)
    const paths = [...quarters]
    const aligned = semis.map(g => paths.splice(paths.findIndex(q => q.winner?.seed === g.teams[1].seed),1)[0])
    aligned.push(...paths)
    while (aligned.length < 2) aligned.push(pending(1))
    const eliminated = losers([...quarters,...semis,...finals])
    return { byes, quarters: aligned, semis: [...semis, ...byes
      .filter(t => !semis.some(g => g.teams[0].seed === t.seed)).map(t => pending(2,[t]))],
      final: finals[0] ?? pending(3,winners(semis)),
      upper: upper[0] ?? pending(3,losers(semis)), lower: lower[0] ?? pending(2,losers(quarters)),
      eliminated, remaining: pool.filter(t => !eliminated.includes(t)) }
  }
  const championship = draw(seeds.slice(0,6))
  const consolation = draw(seeds.slice(6))
  const progress = [championship.quarters, championship.semis, [championship.final]].map(round =>
    round.every(g => g.winner) ? 'Complete' : round.some(g => g.status === 'in_progress') ? 'In progress'
      : round.some(g => g.status === 'scheduled') ? 'Scheduled' : 'Pending')
  if (warnings.length) return { ...model, seeds }
  return { ...model, seeds, championship, consolation, progress }
}
