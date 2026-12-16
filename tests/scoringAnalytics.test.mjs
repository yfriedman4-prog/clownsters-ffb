import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadHistory } from './helpers/historyBaseline.mjs'
import {
  buildScoringNormalization, REFERENCE_PPG, eligibleForAdjustedCareer,
  adjustedGameScore, leagueScoringAverage, normalizationMultiplier,
} from '../src/utils/scoringAnalytics.js'

const read = name => JSON.parse(readFileSync(new URL(`../src/data/history/${name}.json`, import.meta.url)))
const ids = read('managers').managers.map(m => m.id)
const history = loadHistory()
const years = [2006, 2007, 2008, 2009, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025]
const { seasons, games, careers, managerSeasons, leaderboard } = buildScoringNormalization(history, ids)
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} vs ${expected}`)

test('every historical regular-season score is preserved with its identity, week and team name', () => {
  assert.deepEqual(history, loadHistory())
  assert.deepEqual(seasons.map(s => s.season), years)
  assert.equal(careers.length, 29)
  assert.equal(games.length, 2802)
  const expected = []
  for (const year of years) {
    const s = history[year]
    for (const game of s.matchups) {
      if (game.week < s.regularSeasonStartWeek || game.week > s.regularSeasonEndWeek) continue
      for (const t of [game.home, game.away]) expected.push([year, game.week, t.managerId, t.teamName, t.score])
    }
  }
  assert.deepEqual(games.map(g => [g.season, g.week, g.managerId, g.teamName, g.score]), expected)
  assert.deepEqual(new Set(careers.map(r => r.managerId)), new Set(expected.map(r => r[2])))
  const s = structuredClone(history[2006])
  s.matchups.push({ ...s.matchups[0], week: s.regularSeasonEndWeek + 1 })
  assert.deepEqual(buildScoringNormalization([s], ids).games, games.filter(g => g.season === 2006))
})

test('2018–2026 reference is game weighted and adjusted means reconcile per regime', () => {
  const full = buildScoringNormalization(history, ids, { includeCurrentSeason: true })
  const reference = full.games.filter(g => g.season >= 2018)
  assert.equal(reference.length, 1476)
  assert.equal(REFERENCE_PPG, 3249101 / 24600)
  close(reference.reduce((sum, g) => sum + g.score, 0) / reference.length, REFERENCE_PPG)
  for (const regime of ['E1', 'E2', 'E3', 'E4', 'E5', 'E6']) {
    const rows = full.games.filter(g => g.regime === regime)
    close(rows.reduce((sum, g) => sum + g.adjustedScore, 0) / rows.length, REFERENCE_PPG)
  }
  for (const s of seasons) {
    const rows = games.filter(g => g.season === s.season)
    close(rows.reduce((sum, g) => sum + g.adjustedScore, 0) / rows.length, s.leaguePPG * s.multiplier)
    for (const g of rows) close(g.adjustedScore, g.score * s.multiplier)
    const managers = managerSeasons.filter(r => r.season === s.season)
    close(managers.reduce((sum, r) => sum + r.ppgPlus * r.games, 0) / rows.length, 100)
  }
})

test('career points and indices weight manager seasons by games played', () => {
  for (const career of careers) {
    const rows = managerSeasons.filter(r => r.managerId === career.managerId)
    assert.equal(career.games, rows.reduce((sum, r) => sum + r.games, 0))
    for (const metric of ['rawPPG', 'adjustedPPG', 'ppgPlus']) {
      close(career[metric], rows.reduce((sum, r) => sum + r[metric] * r.games, 0) / career.games)
    }
  }
  const finn = careers.find(r => r.managerId === 'finn')
  assert.equal(finn.games, 51)
  assert.equal(finn.adjustedPPG.toFixed(2), '140.54')
})

test('only the official adjusted leaderboard imposes a 50-game minimum', () => {
  assert.equal(eligibleForAdjustedCareer(49), false)
  assert.equal(eligibleForAdjustedCareer(50), true)
  assert.equal(leaderboard.length, 22)
  assert.deepEqual(leaderboard, careers.filter(r => r.games >= 50).sort((a,b) => b.adjustedPPG - a.adjustedPPG))
})

test('invalid observations and incomplete schedules fail explicitly, zero is a real score', () => {
  assert.equal(adjustedGameScore(0, 1.25), 0)
  assert.throws(() => leagueScoringAverage([]), /No team-game/)
  assert.throws(() => normalizationMultiplier(0), /positive/)
  for (const score of [null, undefined, '12', NaN, Infinity, 0.001]) {
    const s = structuredClone(history[2018])
    s.matchups[0].home.score = score
    assert.throws(() => buildScoringNormalization([s], ids), /score/i)
  }
  const s = structuredClone(history[2018])
  s.matchups.shift()
  assert.throws(() => buildScoringNormalization([s], ids), /fully observed/)
})

test('settings preserve roster counts, bonuses, explicit zeroes and DST penalties', () => {
  const settings = read('leagueSettings')
  assert.deepEqual(Object.keys(settings).map(Number), [...years, 2026])
  for (const [year, s] of Object.entries(settings)) {
    assert.equal(s.dst['Points Allowed 35+'], -4)
    assert.equal(s.bench, s.positions.BN)
    assert.equal(s.ir, Number(year) >= 2022 ? 1 : 0)
    assert.equal(s.starters, Number(year) >= 2018 ? 10 : 9)
    assert.equal(Object.values(s.positions).reduce((a,b) => a+b), s.starters + s.bench + s.ir)
    assert.equal(Object.keys({...s.offense, ...s.kickers, ...s.dst}).length, 35)
  }
  assert.equal(settings[2006].offense.Receptions, 0)
  assert.equal(settings[2007].offense.Receptions, 0.5)
  assert.match(settings[2007].offense['Passing Yards'], /5 points at 300 yards; 5 points at 350 yards/)
})
