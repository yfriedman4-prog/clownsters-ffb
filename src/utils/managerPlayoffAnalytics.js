import { buildPlayoffBracket } from './playoffAnalytics.js'
import { buildManagerCareerScoring, normalizeScoringScopes } from './scoringAnalytics.js'
import { sumScores } from './scoringCents.js'

const rate = (count, total) => total ? count / total : null
const emptyScores = { rawPPG: null, adjustedPPG: null, ppgPlus: null }

// Model E groups exact cents by year before weighting each year's game scores.
// Withhold an index if even one contributing year lacks a certified reference.
function scoringFor(games) {
  if (!games.length) return emptyScores
  const [row] = buildManagerCareerScoring(games)
  return {
    rawPPG: row.rawPPG,
    adjustedPPG: row.adjustedPPG,
    ppgPlus: games.every(g => g.leaguePPG > 0) ? row.ppgPlus : null,
  }
}

function summarize(games) {
  const wins = games.filter(g => g.score > g.against).length
  const losses = games.filter(g => g.score < g.against).length
  const ties = games.length - wins - losses
  const pf = sumScores(games.map(g => g.score))
  const pa = sumScores(games.map(g => g.against))
  return {
    games: games.length, wins, losses, ties, winPercentage: rate(wins + ties / 2, games.length),
    pf, pa, paPerGame: rate(pa, games.length), ...scoringFor(games),
  }
}

function seasonRecord(season, bracket, team, calibration) {
  const { managerId, teamName } = team
  const qualifier = bracket.qualifiers.find(t => t.managerId === managerId)
  const base = {
    season: season.season, managerId, teamName, participated: true,
    placement: season.standings.find(t => t.managerId === managerId)?.rank ?? null,
    qualified: Boolean(qualifier), seed: qualifier?.seed ?? null,
    bye: bracket.byes.some(t => t.managerId === managerId), eliminationRound: null,
    observations: [], warnings: [], complete: true,
  }
  if (!bracket.valid || !bracket.complete) {
    return {
      ...base, qualified: qualifier ? true : null, bye: null, complete: false,
      outcome: 'Data unavailable', warnings: bracket.warnings,
    }
  }
  if (!qualifier) return { ...base, ...summarize([]), outcome: 'Did not qualify' }

  const observations = []
  let eliminationRound = null
  for (const game of bracket.championshipGames) {
    if (game.winner.managerId !== managerId && game.loser.managerId !== managerId) continue
    const lost = game.loser.managerId === managerId
    if (lost) eliminationRound = game.round
    observations.push({
      season: season.season, managerId, gameId: game.id, round: game.round,
      score: lost ? game.loser.score : game.winner.score,
      against: lost ? game.winner.score : game.loser.score,
      multiplier: calibration?.multiplier > 0 ? calibration.multiplier : null,
      leaguePPG: calibration?.leaguePPG > 0 ? calibration.leaguePPG : null,
    })
  }
  const outcomes = { championship: 'Runner-up', semifinal: 'Semifinalist', quarterfinal: 'Quarterfinalist' }
  const stats = summarize(observations)
  const warnings = []
  if (stats.adjustedPPG == null) warnings.push('Model E adjustment unavailable')
  if (stats.ppgPlus == null) warnings.push('Regular-season reference unavailable')
  if (base.seed == null) warnings.push('Seed unavailable')
  return {
    ...base, ...stats, warnings, observations, eliminationRound,
    outcome: eliminationRound ? outcomes[eliminationRound] : 'Champion',
  }
}

// Build each historical bracket once for the whole directory. An absent row
// means nonparticipation. Only rostered managers acquire an eligible season.
export function buildManagerPlayoffs(scopes, scoring) {
  return buildPlayoffArchive(scopes, scoring).careers
}

export function buildPlayoffArchive(scopes, scoring = normalizeScoringScopes(scopes)) {
  const archive = Object.values(scopes.completedLeagueSeasons)
    .filter(s => scopes.lifecycles[s.season].legacy)
    .sort((a, b) => b.season - a.season)
  const brackets = []
  const records = new Map()
  for (const season of archive) {
    const bracket = buildPlayoffBracket(season)
    brackets.push(bracket)
    const calibration = scoring.seasons.find(row => row.season === season.season)
    for (const team of season.seasonTeams) {
      if (!records.has(team.managerId)) records.set(team.managerId, [])
      records.get(team.managerId).push(seasonRecord(season, bracket, team, calibration))
    }
  }
  const careers = Array.from(records, ([managerId, seasons]) => {
    const eligibleSeasons = seasons.map(s => s.season)
    const regular = scoring.games.filter(g => g.managerId === managerId && eligibleSeasons.includes(g.season))
    const warnings = seasons.flatMap(s => s.warnings.map(message => s.season + ' · ' + message))
    const base = {
      managerId, seasons, eligibleSeasons, eligibleCount: seasons.length, warnings,
      regular: scoringFor(regular), complete: seasons.every(s => s.complete),
    }
    // Never present a partial record as a complete career.
    if (!base.complete) return base
    const qualified = seasons.filter(s => s.qualified)
    const appearances = qualified.length
    const byes = qualified.filter(s => s.bye).length
    const championships = qualified.filter(s => s.outcome === 'Champion').length
    const runnerUps = qualified.filter(s => s.outcome === 'Runner-up').length
    const finals = championships + runnerUps
    const years = new Set(qualified.map(s => s.season))
    return {
      ...base, ...summarize(qualified.flatMap(s => s.observations)),
      appearances, qualificationRate: rate(appearances, seasons.length),
      byes, byeRate: rate(byes, appearances),
      finals, championships, runnerUps, finalRate: rate(finals, appearances),
      conversionRate: rate(championships, appearances), finalWinRate: rate(championships, finals),
      qualifyingRegular: scoringFor(regular.filter(g => years.has(g.season))),
    }
  })
  return { brackets, careers, calibration: scoring.seasons }
}
