import { activePlayoffAchievements } from './activePlayoffAchievements.js'
import { buildPlayoffArchive } from './managerPlayoffAnalytics.js'
import { toCents, fromCents } from './scoringCents.js'
import { ppgPlus } from './scoringAnalytics.js'

export const PLAYOFF_MINIMUMS = Object.freeze({ eligibleCount: 4, appearances: 4, games: 6 })

// Presentation order is deterministic, but never breaks a tie. All ratios
// below use small integer counts (or exact cents) from the historical archive.
function extreme(rows, field, { lowest = false, ratio, minimum } = {}) {
  const eligible = rows.filter(row => Number.isFinite(row[field]))
  let holders = []
  for (const row of eligible) {
    const best = holders[0]
    let difference = 0
    if (best && ratio) {
      const [a, b] = ratio(row)
      const [c, d] = ratio(best)
      difference = a * d - c * b
    } else if (best) difference = row[field] - best[field]
    if (!difference) holders.push(row)
    else if (lowest ? difference < 0 : difference > 0) holders = [row]
  }
  return { field, value: holders[0]?.[field] ?? null, holders, eligible: eligible.length, minimum }
}

const rates = {
  qualificationRate: ['appearances', 'eligibleCount'],
  byeRate: ['byes', 'appearances'],
  winPercentage: ['wins', 'games'],
  conversionRate: ['championships', 'appearances'],
}

export function cumulativeAchievements(careers, contributions) {
  const totals = new Map(careers.filter(c => c.complete).map(c => [c.managerId, {
    managerId: c.managerId, eligibleCount: c.eligibleCount, appearances: c.appearances, byes: c.byes,
  }]))
  const incomplete = new Set(careers.filter(c => !c.complete).map(c => c.managerId))
  for (const { managerId, bye } of contributions) {
    const row = totals.get(managerId) ?? { managerId, eligibleCount: 0, appearances: 0, byes: 0 }
    if (incomplete.has(managerId) || row.currentAppearance) continue
    totals.set(managerId, { ...row, appearances: row.appearances + 1, byes: row.byes + Number(bye),
      currentAppearance: true, currentBye: bye })
  }
  return [...totals.values()].sort((a,b) => a.managerId.localeCompare(b.managerId))
}

export function careerRecords(careers, contributions = []) {
  const rows = careers.filter(r => r.complete)
    .map(({ managerId, eligibleCount, appearances, byes, games, wins, losses, ties, finals, championships,
      qualificationRate, byeRate, winPercentage, conversionRate, pf, rawPPG, adjustedPPG, ppgPlus }) => ({
      managerId, eligibleCount, appearances, byes, games, wins, losses, ties, finals, championships,
      qualificationRate, byeRate, winPercentage, conversionRate, pf, rawPPG, adjustedPPG, ppgPlus,
    }))
    .sort((a, b) => a.managerId.localeCompare(b.managerId))
  const records = {}
  const cumulative = contributions.length ? cumulativeAchievements(careers, contributions) : rows
  for (const field of ['appearances', 'byes']) records[field] = extreme(cumulative, field)
  for (const field of ['wins', 'finals', 'championships']) {
    records[field] = extreme(rows, field)
  }
  for (const [field, [numerator, denominator]] of Object.entries(rates)) {
    const minimum = PLAYOFF_MINIMUMS[denominator]
    const eligible = rows.filter(r => r[denominator] >= minimum)
    const ratio = field === 'winPercentage'
      ? r => [2 * r.wins + r.ties, 2 * r.games]
      : r => [r[numerator], r[denominator]]
    records[field] = { ...extreme(eligible, field, { ratio, minimum }), numerator, denominator }
  }
  const minimum = PLAYOFF_MINIMUMS.games
  const players = rows.filter(r => r.games >= minimum)
  for (const field of ['rawPPG', 'adjustedPPG', 'ppgPlus']) {
    const ratio = field === 'rawPPG' ? r => [toCents(r.pf), r.games] : null
    const missing = players.some(r => !Number.isFinite(r[field]))
    records[field] = { ...extreme(missing ? [] : players, field, { ratio, minimum }), missing }
  }
  return records
}

// A null observation is a break. Emit only maximal runs, never their prefixes.
export function streaks(sequence, managerId) {
  const runs = []
  let current
  for (const event of sequence) {
    if (!event) {
      current = null
      continue
    }
    if (!current) {
      current = { managerId, start: event, length: 0 }
      runs.push(current)
    }
    current.end = event
    current.length++
  }
  return runs
}

const milestones = {
  appearanceStreak: row => row.qualified,
  byeStreak: row => row.bye,
  finalsStreak: row => ['Champion', 'Runner-up'].includes(row.outcome),
  titleStreak: row => row.outcome === 'Champion',
}

export function streakRecords(careers, timeline) {
  const fields = [...Object.keys(milestones), 'winningStreak']
  const runs = Object.fromEntries(fields.map(key => [key, []]))
  for (const career of careers) {
    const years = new Map(career.seasons.map(s => [s.season, s]))
    const events = Object.fromEntries(fields.map(key => [key, []]))
    let lastYear
    for (const { season, games } of timeline) {
      if (!games || (lastYear != null && season !== lastYear + 1)) {
        for (const key of fields) events[key].push(null)
      }
      lastYear = season
      if (!games) continue
      const row = years.get(season)
      for (const [key, achieved] of Object.entries(milestones)) {
        events[key].push(row?.complete && achieved(row) ? { season, teamName: row.teamName } : null)
      }
      // A verified season without a game contributes no event, even for a bye.
      for (const game of games) {
        if (game.managerId === career.managerId) events.winningStreak.push(game.won ? game : null)
      }
    }
    for (const key of fields) runs[key].push(...streaks(events[key], career.managerId))
  }
  return Object.fromEntries(fields.map(key => [key, extreme(runs[key], 'length')]))
}

function participants(bracket, leaguePPG) {
  const games = []
  for (const game of bracket.championshipGames) {
    for (const [player, opponent] of [[game.home, game.away], [game.away, game.home]]) {
      const margin = fromCents(Math.abs(toCents(player.score) - toCents(opponent.score)))
      games.push({
        ...player, season: bracket.season, week: game.week, round: game.round, opponent,
        margin, won: game.winner?.managerId === player.managerId && margin > 0,
        leaguePPG, relativePercent: leaguePPG > 0 ? ppgPlus(player.score, leaguePPG) - 100 : null,
      })
    }
  }
  return games.sort((a, b) => a.week - b.week || a.managerId.localeCompare(b.managerId))
}

export function gameRecords(games) {
  const wins = games.filter(game => game.won && game.margin > 0)
  const champions = wins.filter(g => g.round === 'championship' && g.seedProvenance === 'inferred' && g.seed > 0)
  const missing = games.some(g => !Number.isFinite(g.relativePercent))
  const relative = missing ? [] : games
  return {
    highestScore: extreme(games, 'score'),
    lowestScore: extreme(games, 'score', { lowest: true }),
    highestRelative: { ...extreme(relative, 'relativePercent'), missing },
    lowestRelative: { ...extreme(relative, 'relativePercent', { lowest: true }), missing },
    largestVictory: extreme(wins, 'margin'),
    closestVictory: extreme(wins, 'margin', { lowest: true }),
    lowestSeed: extreme(champions, 'seed'),
  }
}

export function buildPlayoffRecords(scopes, scoring) {
  const { brackets, careers, calibration } = buildPlayoffArchive(scopes, scoring)
  const averages = new Map(calibration.map(s => [s.season, s.leaguePPG]))
  const warnings = new Set()
  const timeline = brackets.sort((a, b) => a.season - b.season).map(bracket => {
    const { season, valid, complete } = bracket
    for (const message of bracket.warnings) warnings.add(season + ' · ' + message)
    return { season, games: valid && complete ? participants(bracket, averages.get(season)) : null }
  })
  for (const career of careers) {
    for (const warning of career.warnings) warnings.add(warning)
  }
  const games = timeline.flatMap(year => year.games ?? [])
  const records = {
    ...careerRecords(careers, activePlayoffAchievements(scopes)),
    ...gameRecords(games),
    ...streakRecords(careers.sort((a, b) => a.managerId.localeCompare(b.managerId)), timeline),
  }
  return {
    records, seasons: brackets.length, managers: careers.length, games: games.length / 2,
    complete: brackets.length > 0 && !warnings.size, warnings: [...warnings].sort(),
  }
}
