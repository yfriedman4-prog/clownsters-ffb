import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadHistory } from './helpers/historyBaseline.mjs'
import { scoringMethodology as spec } from '../src/config/scoringRegimes.js'
import {
  buildScoringNormalization, buildManagerCareerScoring, normalizationMultiplier, ppgPlus,
} from '../src/utils/scoringAnalytics.js'

const history = loadHistory()
const ids = JSON.parse(readFileSync('src/data/history/managers.json')).managers.map(m => m.id)
const full = buildScoringNormalization(history, ids, { includeCurrentSeason: true })
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, `${a} != ${b}`)

// Independent calibration totals from Approved-Scoring-Methodology.json v1.0.0.
// The application never derives these from the selected data.
const calibration = [
  ['E1', [2006], 1222465, 168],
  ['E2', [2007], 1830415, 156],
  ['E3', [2008], 1901111, 156],
  ['E4', [2009], 1916263, 156],
  ['E5', [2012, 2013, 2014, 2015, 2016, 2017], 10432990, 858],
  ['E6', [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026], 19494606, 1476],
]

test('Model E v1.0.0 freezes all 19 assignments and exact ratios independently of scope', () => {
  assert.equal(spec.id, 'clownsters-material-scoring')
  assert.equal(spec.version, '1.0.0')
  assert.deepEqual(spec.reference, {
    seasons: calibration[5][1], pointsCents: 19494606, games: 1476, ppg: 3249101 / 24600,
  })
  assert.equal(Object.keys(spec.seasonToRegime).length, 19)
  assert.throws(() => { spec.regimes.E6.multiplier = 2 }, TypeError)
  for (const [id, years, cents, count] of calibration) {
    const { numerator, denominator, multiplier } = spec.regimes[id]
    assert.equal(BigInt(numerator) * BigInt(cents) * 1476n,
      BigInt(denominator) * 19494606n * BigInt(count))
    const games = full.games.filter(g => years.includes(g.season))
    assert.equal(games.length, count)
    assert.equal(games.reduce((n, g) => n + Math.round(g.score * 100), 0), cents)
    for (const year of years) {
      assert.equal(spec.seasonToRegime[year], id)
      assert.equal(normalizationMultiplier(year), multiplier)
      assert.equal(full.seasons.find(s => s.season === year).multiplier, multiplier)
    }
  }
  assert.equal(normalizationMultiplier(2010, [2010]), null)
  assert.equal(normalizationMultiplier(2006, [2006]), spec.regimes.E1.multiplier)
})

test('Modern games, season totals and multi-year Modern careers retain exact raw rates', () => {
  const games = full.games.filter(g => g.season >= 2018)
  const seasons = full.managerSeasons.filter(r => r.season >= 2018)
  assert.equal(games.length, 1476)
  assert.equal(seasons.length, 108)
  for (const g of games) assert.equal(g.adjustedScore, g.score)
  for (const r of [...seasons, ...buildManagerCareerScoring(games)]) {
    assert.equal(r.adjustedPoints, r.points)
    assert.equal(r.adjustedPPG, r.rawPPG)
  }
  const reoven = full.careers.find(r => r.managerId === 'reoven')
  assert.equal(reoven.adjustedPPG, reoven.rawPPG)
})

test('annual indices and format adjustments diverge in mixed careers and retain displayed ties', () => {
  const finn = full.careers.find(r => r.managerId === 'finn')
  close(finn.adjustedPPG, 142.55521293798506)
  close(finn.ppgPlus, 108.06980871221596)
  assert.notEqual(finn.ppgPlus, finn.adjustedPPG / spec.reference.ppg * 100)
  assert.throws(() => ppgPlus(10, 0), /positive/)
  const sorted = [...full.managerSeasons].sort((a, b) => b.adjustedPPG - a.adjustedPPG)
  const [first, second] = sorted.slice(43, 45)
  assert.deepEqual([first, second].map(r => [r.managerId, r.season, r.adjustedPPG.toFixed(2)]),
    [['yaakov', 2006, '141.08'], ['yaakov', 2009, '141.08']])
  assert.ok(first.adjustedPPG > second.adjustedPPG)
})

function futureHistory() {
  const future = structuredClone(history[2025])
  future.season = 2027
  future.seasonStatus = 'complete'
  future.completedThroughWeek = future.regularSeasonEndWeek
  future.matchups[0].home.score = 300.03
  return { ...history, 2027: future }
}

test('explicit future Modern approval preserves actual scores without recalibration', () => {
  const result = buildScoringNormalization(futureHistory(), ids, {
    includeCurrentSeason: true, approvedModernSeasons: [2027],
  })
  assert.deepEqual(result.seasons.slice(0, -1), full.seasons)
  assert.deepEqual(result.managerSeasons.filter(r => r.season <= 2026), full.managerSeasons)
  const last = result.seasons.at(-1)
  assert.equal(last.multiplier, 1)
  assert.notEqual(last.leaguePPG, spec.reference.ppg)
  assert.equal(result.leaderboardStatus, 'approved')
  for (const game of result.games.filter(g => g.season === 2027)) assert.equal(game.adjustedScore, game.score)
})

test('unknown and materially changed seasons keep raw and annual values without partial adjustments', () => {
  const input = futureHistory()
  // Imported metadata cannot grant approval, even if the source claims E6.
  input[2027].regime = 'E6'
  const unknown = buildScoringNormalization(input, ids, { includeCurrentSeason: true })
  input[2027].settings = { offense: { Receptions: 2 }, starters: 11 }
  const changed = buildScoringNormalization(input, ids, { includeCurrentSeason: true })
  assert.deepEqual(changed, unknown)
  assert.equal(changed.seasons.at(-1).multiplier, null)
  assert.equal(changed.leaderboard, null)
  assert.equal(changed.leaderboardStatus, 'pending')
  const future = changed.games.filter(g => g.season === 2027)
  assert.equal(future.length, 168)
  assert.ok(future.every(g => g.adjustedScore === null))
  const affected = new Set(future.map(g => g.managerId))
  for (const row of changed.careers) {
    if (!affected.has(row.managerId)) {
      assert.deepEqual(row, full.careers.find(r => r.managerId === row.managerId))
      continue
    }
    const games = changed.games.filter(g => g.managerId === row.managerId)
    assert.equal(row.games, games.length)
    assert.equal(row.normalizationStatus, 'pending')
    assert.equal(row.adjustedPoints, null)
    assert.equal(row.adjustedPPG, null)
    close(row.rawPPG, games.reduce((s,g) => s + g.score, 0) / games.length)
    close(row.ppgPlus, games.reduce((s,g) => s + g.score / g.leaguePPG * 100, 0) / games.length)
  }
  assert.deepEqual(buildManagerCareerScoring(changed.games.filter(g => g.season <= 2026)), full.careers)
})
