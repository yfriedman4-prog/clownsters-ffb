import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { loadHistory } from './helpers/historyBaseline.mjs'
import { observations } from './helpers/canonicalObservations.mjs'
import { buildHistoryScopes } from '../src/utils/historyScopes.js'
import { getManagerProfile } from '../src/utils/managerAnalytics.js'
import { aggregateHistory } from '../src/utils/historyAnalytics.js'
import { buildScoringNormalization, normalizeScoringScopes, REFERENCE_PPG } from '../src/utils/scoringAnalytics.js'

const history = loadHistory()
const managerIds = JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m => m.id)
const scopes = buildHistoryScopes(history, { managerIds })
const off = buildHistoryScopes(history, { managerIds, includeCurrentSeason: false })
const before = buildScoringNormalization(history, managerIds)
const after = normalizeScoringScopes(scopes)
const current = observations(history[2026])
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`)

test('both scopes preserve approved historical scores, manager seasons and 29 career results when excluded', () => {
  assert.deepEqual(normalizeScoringScopes(off), before)
  assert.deepEqual([before.seasons.length, before.games.length, before.careers.length], [18, 2802, 29])
  assert.deepEqual([after.seasons.length, after.games.length, after.careers.length], [19, 2970, 29])
  for (const key of ['games', 'seasons', 'managerSeasons']) {
    assert.deepEqual(after[key].filter(r => r.season <= 2025), before[key])
  }
  // Full-precision career output captured on main at 9786d42.
  assert.equal(createHash('sha256').update(JSON.stringify(before.careers)).digest('hex'),
    '9811532725508d6bca72a2bf55357b558bb7a28f266c508f1933e3baf37836e2')
})

test('84 matchups yield 168 unique team-games normalized to the fixed baseline', () => {
  assert.equal(REFERENCE_PPG, 132.171559633)
  const games = after.games.filter(g => g.season === 2026)
  assert.equal(current.games.length, 84)
  assert.equal(new Set(games.map(g => g.week + ':' + g.managerId)).size, 168)
  const season = after.seasons.at(-1)
  close(season.leaguePPG, 22065.66 / 168)
  close(season.multiplier, REFERENCE_PPG / current.ppg)
  const mean = games.reduce((n, g) => n + g.adjustedScore, 0) / 168
  close(mean, REFERENCE_PPG)
  const rows = after.managerSeasons.filter(r => r.season === 2026)
  assert.equal(rows.length, 12)
  close(rows.reduce((n, r) => n + r.ppgPlus, 0) / 12, 100)
  for (const row of rows) {
    assert.equal(row.games, 14)
    assert.equal(row.teamName, history[2026].seasonTeams.find(t => t.managerId === row.managerId).teamName)
    const raw = current.rows.find(r => r.managerId === row.managerId)
    close(row.points, raw.pointsFor)
    close(row.adjustedPoints, raw.pointsFor * season.multiplier)
    const standing = history[2026].standings.find(r => r.managerId === row.managerId)
    for (const key of ['pointsFor', 'pointsAgainst', 'wins', 'losses']) assert.equal(raw[key], standing[key])
  }
})

test('profiles and official eligibility follow game-weighted coverage while achievements stay pending', () => {
  for (const scope of [off, scopes]) {
    assert.equal(scope.lifecycles[2026].regularSeasonComplete, true)
    assert.equal(scope.lifecycles[2026].leagueSeasonComplete, false)
    assert.equal(scope.completedLeagueSeasons[2026], undefined)
    assert.equal(scope.activeSeason.podium?.champion?.managerId, undefined)
    assert.equal(scope.activeSeason.seasonStatus, 'in_progress')
  }
  assert.deepEqual(scopes.completedLeagueSeasons, off.completedLeagueSeasons)
  const aggregate = scopes => aggregateHistory(history, 2006, 2026, { scopes }).managers
  const prior = aggregate(off)
  for (const m of aggregate(scopes)) {
    const old = prior.find(r => r.managerId === m.managerId)
    for (const key of ['championships', 'runnerUps', 'thirdPlaces', 'podiums', 'playoffAppearances', 'playoffPercentage']) {
      assert.equal(m[key], old[key])
    }
    assert.equal(m.completedSeasons, old.seasons)
    assert.equal(m.playoffEligibleSeasons, old.seasons)
  }
  for (const [data, scope] of [[before, off], [after, scopes]]) {
    assert.deepEqual(data.leaderboard, data.careers.filter(r => r.games >= 50).sort((a,b) => b.adjustedPPG - a.adjustedPPG))
    for (const row of data.careers) {
      const profile = getManagerProfile(history, row.managerId, { scopes: scope })
      const old = before.careers.find(r => r.managerId === row.managerId)
      const extra = data.managerSeasons.find(r => r.season === 2026 && r.managerId === row.managerId)
      assert.equal(row.games, old.games + (extra?.games ?? 0))
      assert.equal(row.games, profile.career.games)
      close(row.rawPPG, profile.career.pointsFor / row.games)
      close(row.adjustedPPG, (old.adjustedPoints + (extra?.adjustedPoints ?? 0)) / row.games)
      close(row.ppgPlus, row.adjustedPPG / REFERENCE_PPG * 100)
      const active = profile.seasons.find(s => s.season === 2026)
      assert.equal(Boolean(active), Boolean(extra))
      if (active) assert.deepEqual([active.finish, active.madePlayoffs], [null, null])
    }
  }
})

test('uncertified seasons are excluded and invalid certified schedules rejected', () => {
  const validate = current => buildScoringNormalization({ ...history, 2026: current }, managerIds, { includeCurrentSeason: true })
  const partial = structuredClone(history[2026])
  delete partial.lifecycle
  partial.completedThroughWeek = 13
  assert.deepEqual(validate(partial), before)
  for (const mutate of [
    s => s.matchups.pop(),
    s => s.matchups.push(s.matchups[0]),
    s => { s.matchups[0].home.score = NaN },
    s => { s.matchups[0].home.managerId = 'unknown' },
  ]) {
    const season = structuredClone(history[2026])
    mutate(season)
    assert.throws(() => validate(season), /History scope validation/)
  }
})

test('verified playoff and consolation results survive separately without resolving the tournament', () => {
  const season = structuredClone(history[2026])
  season.lifecycle.phase = 'postseason'
  for (const [index, bracket] of ['championship', 'consolation'].entries()) {
    season.matchups.push({ ...season.matchups[index], id: bracket, week: 15,
      status: 'completed', bracket, bracketVerified: true })
  }
  const next = buildHistoryScopes({ ...history, 2026: season }, { managerIds })
  assert.deepEqual(next.completedPostseasonMatchups.filter(g => g.season === 2026).map(g => g.classification),
    ['championship', 'consolation'])
  assert.equal(next.lifecycles[2026].leagueSeasonComplete, false)
  assert.deepEqual(normalizeScoringScopes(next), after)
})
