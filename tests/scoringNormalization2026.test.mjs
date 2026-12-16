import test from 'node:test'
import assert from 'node:assert/strict'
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
  // Independent full-precision historical benchmarks from the approved Model E fixtures.
  const expected = {
    "yaakov": 135.16285993128875,
    "feiger": 130.215596261568,
    "adir": 134.808303573004,
    "jon-alport": 126.97752740010064,
    "hasten": 129.3288975667772,
    "shefler": 127.89220727673549,
    "finn": 140.53821256802019,
    "redlich": 129.06280451492646,
    "jeremy": 132.97207078913996,
    "jeff": 137.14900616730927,
    "benji-r": 129.3862543472137,
    "q": 107.30275946716881,
    "max": 129.213556779783,
    "daniel-dunietz": 98.25296513545086,
    "sheppy": 121.8950261692973,
    "korman": 130.58123949159932,
    "jonathan": 126.57236915974447,
    "halpert": 138.15212966306999,
    "gutstein": 120.76784021202536,
    "kotsias": 132.29736046607096,
    "benjy": 135.95279184647313,
    "jacob": 135.64800224263283,
    "avi-aaron": 133.72193315963324,
    "spornstarr": 133.72760845637603,
    "massey": 134.26614320477483,
    "alex": 127.07201754395368,
    "yair": 131.2590052093178,
    "yaron": 132.89821679043064,
    "reoven": 133.2370642201835
  }
  for (const row of before.careers) {
    assert.ok(Math.abs(row.adjustedPPG - expected[row.managerId]) < 1e-10, row.managerId)
  }
})

test('84 matchups yield 168 unique team-games unchanged under the Modern regime', () => {
  assert.equal(REFERENCE_PPG, 3249101 / 24600)
  const games = after.games.filter(g => g.season === 2026)
  assert.equal(current.games.length, 84)
  assert.equal(new Set(games.map(g => g.week + ':' + g.managerId)).size, 168)
  const season = after.seasons.at(-1)
  close(season.leaguePPG, 22065.66 / 168)
  assert.equal(season.multiplier, 1)
  const mean = games.reduce((n, g) => n + g.adjustedScore, 0) / 168
  close(mean, current.ppg)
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
      close(row.ppgPlus, (old.ppgPlus * old.games + (extra?.points ?? 0) / current.ppg * 100) / row.games)
      const active = profile.seasons.find(s => s.season === 2026)
      assert.equal(Boolean(active), Boolean(extra))
      if (active) assert.deepEqual([active.finish, active.madePlayoffs], [null, null])
    }
  }
})

test('uncertified games count for approved career scoring only once played and invalid certified schedules are rejected', () => {
  const validate = current => buildScoringNormalization({ ...history, 2026: current }, managerIds, { includeCurrentSeason: true })
  const partial = structuredClone(history[2026])
  delete partial.lifecycle
  partial.completedThroughWeek = 13
  const observed = validate(partial)
  assert.deepEqual(observed.games.filter(g => g.season < 2026), before.games)
  assert.equal(observed.games.length, before.games.length + 13 * 12)
  assert.equal(observed.seasons.at(-1).leaguePPG, null)
  for (const row of observed.managerSeasons.filter(r => r.season === 2026)) {
    assert.equal(row.games, 13)
    assert.equal(row.adjustedPPG, row.rawPPG)
    assert.equal(row.ppgPlus, null)
  }
  for (const row of observed.careers) {
    const previous = before.careers.find(r => r.managerId === row.managerId)
    assert.equal(row.ppgPlus, previous.ppgPlus)
    const extra = observed.managerSeasons.find(r => r.season === 2026 && r.managerId === row.managerId)
    close(row.adjustedPPG, (previous.adjustedPoints + (extra?.points ?? 0)) / row.games)
  }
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
