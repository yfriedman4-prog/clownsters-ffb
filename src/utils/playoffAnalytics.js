import { toCents } from './scoringCents.js'

const sides = game => [game.home, game.away]
const ids = game => sides(game).map(team => team.managerId)
const has = (game, id) => ids(game).includes(id)
const scored = game => sides(game).every(team => Number.isFinite(team?.score))

// Match historyAnalytics' regular-season ordering, retaining ties and exact PF.
// Require a complete schedule before assigning any ordinal.
export function regularOrder(season) {
  const { regularSeasonStartWeek: start, regularSeasonEndWeek: end } = season
  const rows = new Map(season.seasonTeams.map(({ managerId }) => [
    managerId, { managerId, weeks: new Set(), wins: 0, ties: 0, points: 0 },
  ]))
  for (const game of season.matchups) {
    if (game.week < start || game.week > end) continue
    if (!scored(game)) return []
    for (const [a, b] of [sides(game), sides(game).reverse()]) {
      const row = rows.get(a.managerId)
      if (!row || row.weeks.has(game.week)) return []
      row.weeks.add(game.week)
      row.wins += Number(a.score > b.score)
      row.ties += Number(a.score === b.score)
      row.points += toCents(a.score)
    }
  }
  const order = [...rows.values()]
  if (order.some(row => row.weeks.size !== end - start + 1)) return []
  for (const row of order) row.winPercentage = (row.wins + row.ties / 2) / row.weeks.size
  return order.sort((a, b) => b.winPercentage - a.winPercentage || b.points - a.points)
}

function inferSeeds(season, qualifiers, byes, quarters) {
  const order = regularOrder(season)
  const seeds = new Map(order.map((row, i) => [row.managerId, i + 1]))
  if (!order.length || qualifiers.some(id => !(seeds.get(id) <= 6)) ||
      byes.some(id => seeds.get(id) > 2) ||
      quarters.some(g => seeds.get(g.home.managerId) + seeds.get(g.away.managerId) !== 9)) return new Map()
  for (const row of order) {
    if (order.some(other => other !== row && other.winPercentage === row.winPercentage &&
        other.points === row.points)) seeds.delete(row.managerId)
  }
  return seeds
}

// Championship statistics consume championshipGames only. Qualifiers include
// bye recipients once, without creating synthetic games or wins.
export function buildPlayoffBracket(season) {
  const startWeek = season.regularSeasonEndWeek + 1
  const endWeek = startWeek + 2
  const teams = new Map(season.seasonTeams.map(({ managerId, teamName }) =>
    [managerId, { managerId, teamName, seed: null, seedProvenance: 'unknown' }]))
  const warnings = []
  const seen = new Set()
  function participant(side, week) {
    const team = teams.get(side?.managerId)
    const key = week + '/' + side?.managerId
    if (!team?.teamName || seen.has(key)) warnings.push('Unknown or duplicate participant ' + key)
    seen.add(key)
    return { ...team, score: side?.score ?? null }
  }
  const postseason = season.matchups.filter(g => g.week >= startWeek).map((g, index) => {
    const home = participant(g.home, g.week)
    const away = participant(g.away, g.week)
    const decided = scored(g) && home.score !== away.score && home.managerId && away.managerId
    const winner = decided ? (home.score > away.score ? home : away) : null
    const loser = decided ? (winner === home ? away : home) : null
    return { id: index, week: g.week, home, away, winner, loser, round: 'other', advancesTo: null }
  })
  const { champion, runnerUp, thirdPlace } = season.podium ?? {}
  const finals = postseason.filter(g => g.week === endWeek)
  const championship = finals.find(g => champion && runnerUp &&
    has(g, champion.managerId) && has(g, runnerUp.managerId)) ?? null
  const bronze = finals.find(g => g !== championship && thirdPlace && has(g, thirdPlace.managerId)) ?? null
  if (championship) championship.round = 'championship'
  if (bronze) bronze.round = 'thirdPlace'
  if (!championship || championship.winner?.managerId !== champion.managerId ||
      championship.loser?.managerId !== runnerUp.managerId || !bronze ||
      bronze.winner?.managerId !== thirdPlace.managerId) warnings.push('Unconfirmed podium results')

  const semifinals = postseason.filter(g => g.week === startWeek + 1 &&
    [champion, runnerUp].some(team => team && has(g, team.managerId)))
  const semifinalists = semifinals.flatMap(ids)
  const quarterfinals = postseason.filter(g => g.week === startWeek &&
    ids(g).some(id => semifinalists.includes(id)))
  const entrants = quarterfinals.flatMap(ids)
  const byes = semifinalists.filter(id => !entrants.includes(id))
  const qualifiers = [...new Set([...entrants, ...semifinalists])]
  if (semifinals.length !== 2 || new Set(semifinalists).size !== 4 ||
      quarterfinals.length !== 2 || new Set(entrants).size !== 4 ||
      byes.length !== 2 || qualifiers.length !== 6) warnings.push('Incomplete or inconsistent bracket')

  const paths = semifinals.map(semi => {
    semi.round = 'semifinal'
    if (championship && semi.winner && has(championship, semi.winner.managerId)) {
      semi.advancesTo = championship.id
    } else warnings.push('Invalid semifinal advancement')
    if (!bronze || !semi.loser || !has(bronze, semi.loser.managerId)) warnings.push('Invalid third-place pairing')
    const quarter = quarterfinals.find(q => q.winner && has(semi, q.winner.managerId))
    const bye = ids(semi).find(id => byes.includes(id))
    if (quarter && bye) quarter.advancesTo = semi.id
    else warnings.push('Unconfirmed quarterfinal advancement or bye')
    return { quarter, semi, bye: teams.get(bye) }
  })
  for (const game of quarterfinals) game.round = 'quarterfinal'
  const valid = !warnings.length
  const seeds = valid ? inferSeeds(season, qualifiers, byes, quarterfinals) : new Map()
  if (valid && qualifiers.some(id => !seeds.has(id))) warnings.push('Insufficient evidence for some seeds')
  for (const id of qualifiers) {
    if (seeds.has(id)) Object.assign(teams.get(id), { seed: seeds.get(id), seedProvenance: 'inferred' })
  }
  for (const game of postseason) {
    for (const side of sides(game)) Object.assign(side, teams.get(side.managerId))
  }
  const other = postseason.filter(g => g.round === 'other')
  const complete = valid && other.every(g => g.winner)
  if (other.some(g => !g.winner)) warnings.push('Unresolved placement result')
  return {
    season: season.season, startWeek, endWeek, valid, complete, warnings,
    qualifiers: qualifiers.map(id => teams.get(id)).filter(Boolean),
    byes: valid ? paths.map(path => path.bye) : [],
    paths: valid ? paths.sort((a, b) => a.bye.seed - b.bye.seed) : [],
    quarterfinals, semifinals, championship, thirdPlace: bronze, other,
    championshipGames: [...quarterfinals, ...semifinals, ...(championship ? [championship] : [])],
    champion: championship?.winner ?? null, runnerUp: championship?.loser ?? null,
  }
}
