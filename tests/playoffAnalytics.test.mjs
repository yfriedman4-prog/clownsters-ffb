import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { loadHistory } from './helpers/historyBaseline.mjs'
import { buildPlayoffBracket as build, regularOrder } from '../src/utils/playoffAnalytics.js'

const history = loadHistory()
const seasons = Object.values(history).filter(s => s.seasonStatus !== 'in_progress')
const managers = new Set(JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m => m.id))
const ids = game => [game.home.managerId, game.away.managerId]

test('all completed eras reconcile', () => {
  const models = seasons.map(build)
  const counts = ['qualifiers', 'byes', 'quarterfinals', 'semifinals', 'championship',
    'thirdPlace', 'championshipGames', 'other'].map(key => models.flatMap(b => b[key]).filter(Boolean).length)
  assert.deepEqual(counts, [108, 36, 36, 36, 18, 18, 90, 107])
  assert.equal(models.length, 18)
  assert.equal(seasons.flatMap(s => s.matchups.filter(g => g.week > s.regularSeasonEndWeek)).length, 215)
  assert.deepEqual(new Set(seasons.map(s => s.seasonTeams.length)), new Set([10, 12, 14]))
  assert.equal(build(history[2006]).other.length, 1)
})

for (const s of seasons) test(String(s.season) + ' championship paths and identities', () => {
  const b = build(s)
  assert.deepEqual(b.warnings, [])
  assert.ok(b.valid && b.complete)
  assert.equal(b.startWeek, s.season < 2021 ? 14 : 15)
  assert.equal(b.endWeek, b.startWeek + 2)
  assert.equal(b.champion.managerId, s.podium.champion.managerId)
  assert.equal(b.runnerUp.managerId, s.podium.runnerUp.managerId)
  assert.equal(b.thirdPlace.winner.managerId, s.podium.thirdPlace.managerId)
  assert.equal(new Set(b.qualifiers.map(t => t.managerId)).size, 6)
  assert.deepEqual(b.byes.map(t => t.seed).sort(), [1, 2])
  assert.equal(b.quarterfinals.length, 2)
  assert.equal(b.semifinals.length, 2)
  const games = [...b.championshipGames, b.thirdPlace, ...b.other].sort((a, b) => a.id - b.id)
  const source = s.matchups.filter(g => g.week > s.regularSeasonEndWeek)
  assert.deepEqual(games.map(g => g.id), source.map((_, i) => i))
  for (const g of games) {
    assert.equal(g.week, source[g.id].week)
    assert.ok(g.winner.score > g.loser.score)
    for (const side of ['home', 'away']) {
      const t = g[side]
      assert.ok(managers.has(t.managerId))
      assert.equal(t.managerId, source[g.id][side].managerId)
      assert.equal(t.score, source[g.id][side].score)
      assert.equal(t.teamName, s.seasonTeams.find(a => a.managerId === t.managerId).teamName)
    }
  }
  for (const { quarter, semi, bye } of b.paths) {
    assert.equal(quarter.home.seed + quarter.away.seed, 9)
    assert.equal(quarter.advancesTo, semi.id)
    assert.deepEqual(new Set(ids(semi)), new Set([bye.managerId, quarter.winner.managerId]))
    assert.ok(!b.semifinals.flatMap(ids).includes(quarter.loser.managerId))
    assert.equal(semi.advancesTo, b.championship.id)
    assert.ok(ids(b.championship).includes(semi.winner.managerId))
    assert.ok(ids(b.thirdPlace).includes(semi.loser.managerId))
    assert.ok(!ids(b.championship).includes(semi.loser.managerId))
  }
})

test('2012 Week 13 tie earns each manager half a win', () => {
  const order = regularOrder(history[2012])
  for (const [id, wins] of [['korman', 6], ['hasten', 4]]) {
    const row = order.find(t => t.managerId === id)
    assert.equal(row.ties, 1)
    assert.equal(row.winPercentage, (wins + .5) / 13)
  }
})

test('fixed and reseeded paths follow observed opponents', () => {
  assert.equal(build(history[2007]).paths[0].quarter.winner.seed, 4)
  assert.equal(build(history[2024]).paths[0].quarter.winner.seed, 6)
})

test('2025 exact results and inferred seeds', () => {
  const b = build(history[2025])
  assert.deepEqual(b.qualifiers.sort((a, c) => a.seed - c.seed).map(t => [t.managerId, t.teamName]), [
    ['reoven', "Reoven's Rad Team"], ['jeremy', 'Team Sandwich Club'], ['yaakov', 'Couchpotatoes'],
    ['hasten', '2022 Throwback'], ['benjy', 'Mongrel Legacy'], ['yaron', 'ZDAWG'],
  ])
  assert.ok(b.qualifiers.every(t => t.seedProvenance === 'inferred'))
  assert.deepEqual([...b.championshipGames, b.thirdPlace].map(({ week, winner: w, loser: l }) =>
    [week, w.managerId, w.score, l.managerId, l.score]), [
    [15, 'benjy', 166.72, 'hasten', 132.92], [15, 'yaakov', 181.70, 'yaron', 128.04],
    [16, 'benjy', 184.96, 'reoven', 140.10], [16, 'yaakov', 160.50, 'jeremy', 112.90],
    [17, 'yaakov', 138.30, 'benjy', 88.58], [17, 'reoven', 130.52, 'jeremy', 129.78],
  ])
})

test('missing or ambiguous regular results suppress unsupported labels', () => {
  for (const missing of [true, false]) {
    const s = structuredClone(history[2025])
    if (missing) s.matchups.shift()
    else for (const g of s.matchups.filter(g => g.week <= 14)) g.home.score = g.away.score = 100
    const b = build(s)
    assert.ok(b.valid && b.warnings.length && b.qualifiers.every(t => t.seed === null))
  }
})

for (const issue of ['missing', 'tie', 'null', 'reversed']) test('quarterfinal ' + issue, () => {
  const s = structuredClone(history[2025])
  const g = s.matchups.find(g => g.week === 15 && ids(g).includes('benjy'))
  if (issue === 'missing') s.matchups.splice(s.matchups.indexOf(g), 1)
  if (issue === 'tie') g.home.score = g.away.score
  if (issue === 'null') g.home.score = null
  if (issue === 'reversed') [g.home.score, g.away.score] = [g.away.score, g.home.score]
  const b = build(s)
  assert.ok(!b.valid && !b.complete && b.warnings.length)
  assert.deepEqual(b.paths, [])
  if (issue === 'null' || issue === 'tie') {
    const q = b.quarterfinals.find(q => ids(q).includes('benjy'))
    assert.equal(q.winner, null)
    assert.equal(q.loser, null)
  }
})

test('a tied final stays unresolved even with a historical podium', () => {
  const s = structuredClone(history[2025])
  const final = s.matchups.find(g => g.week === 17 && ids(g).includes('yaakov'))
  final.away.score = final.home.score
  const b = build(s)
  assert.ok(!b.complete && !b.valid)
  assert.equal(b.champion, null)
  assert.equal(b.runnerUp, null)
})

test('missing podium or final cannot create a championship result', () => {
  for (const s of [structuredClone(history[2025]), structuredClone(history[2006])]) {
    if (s.season === 2025) s.podium = null
    else s.matchups = s.matchups.filter(g => g.week < 16)
    const b = build(s)
    assert.ok(!b.valid && !b.complete && b.warnings.length)
    assert.equal(b.championship, null)
    assert.equal(b.champion, null)
  }
})

test('unknown placement score leaves championship games intact', () => {
  const s = structuredClone(history[2025])
  const source = s.matchups.filter(g => g.week > 14)
  source[build(s).other[0].id].away.score = null
  const b = build(s)
  assert.ok(b.valid && !b.complete && b.warnings.length)
  assert.equal(b.other[0].away.score, null)
  assert.equal(b.other[0].winner, null)
  assert.equal(b.championshipGames.length, 5)
})

test('source order and final ranks do not decide seeds or paths', () => {
  const s = structuredClone(history[2024])
  s.matchups.reverse()
  s.standings.forEach(t => { t.rank = 1 })
  const paths = season => build(season).paths.map(({ quarter, semi, bye }) =>
    [quarter.winner.managerId, semi.winner.managerId, bye.managerId, bye.seed])
  assert.deepEqual(paths(s), paths(history[2024]))
})
