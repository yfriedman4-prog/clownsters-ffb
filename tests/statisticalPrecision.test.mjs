import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import { loadHistory } from './helpers/historyBaseline.mjs'
import { observations } from './helpers/canonicalObservations.mjs'
import { buildHistoryScopes } from '../src/utils/historyScopes.js'
import { buildEraComparisons } from '../src/utils/eraComparisons.js'
import { buildRecordBook, buildSeasonRecordRows } from '../src/utils/recordAnalytics.js'
import { aggregateHistory } from '../src/utils/historyAnalytics.js'
import { getManagerProfile } from '../src/utils/managerAnalytics.js'
import { buildScoringDistributions, normalizeScoringScopes } from '../src/utils/scoringAnalytics.js'
import { calculateStandings } from '../src/utils/standings.js'
import { formatScore, formatRawPPG, formatPPGPlus } from '../src/utils/scoreDisplay.js'

const history = loadHistory()
const managerIds = JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m => m.id)
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} vs ${expected}`)

for (const includeCurrentSeason of [false, true]) {
  const scopes = buildHistoryScopes(history, { managerIds, includeCurrentSeason })
  const seasons = Object.values(scopes.gameEligibleSeasons).map(s => ({
    year: s.season, ...observations({ ...s, completedThroughWeek: s.regularSeasonEndWeek }),
  }))

  test(`era averages and spreads from individual regular games, inclusion ${includeCurrentSeason}`, () => {
    for (const era of buildEraComparisons(history, { scopes })) {
      const annual = seasons.filter(s => s.year >= era.start && s.year <= era.end)
      const rates = annual.map(s => s.rows.map(r => r.pointsFor / r.games))
      const gaps = rates.map(values => Math.max(...values) - Math.min(...values))
      close(era.ppg, annual.reduce((sum, s) => sum + s.ppg, 0) / annual.length)
      close(era.spread, gaps.reduce((a, b) => a + b) / annual.length)
      close(era.highest, Math.max(...rates.flat()))
      close(era.lowest, Math.min(...rates.flat()))
    }
  })

  test(`profile, overview and records use game-weighted source rates, inclusion ${includeCurrentSeason}`, () => {
    const normalized = normalizeScoringScopes(scopes)
    const overview = aggregateHistory(history, 2006, 2026, { scopes })
    const book = buildRecordBook(history, { scopes })
    for (const row of overview.managers) {
      const games = seasons.flatMap(s => s.rows.filter(r => r.managerId === row.managerId))
      const gp = games.reduce((sum, r) => sum + r.games, 0)
      const pf = games.reduce((sum, r) => sum + Math.round(r.pointsFor * 100), 0) / 100
      const profile = getManagerProfile(history, row.managerId, { scopes })
      assert.equal(row.games, gp)
      assert.equal(row.pointsFor, pf)
      assert.equal(row.pointsPerGame, pf / gp)
      assert.equal(profile.career.pointsPerGame, pf / gp)
      assert.equal(normalized.careers.find(r => r.managerId === row.managerId).rawPPG, pf / gp)
      assert.equal(formatRawPPG(row), formatScore(pf / gp))
      for (const season of profile.seasons) {
        const raw = seasons.find(s => s.year === season.season).rows.find(r => r.managerId === row.managerId)
        assert.equal(season.pointsPerGame, raw.pointsFor / raw.games)
        if (season.season === 2026) assert.deepEqual([season.finish, season.madePlayoffs], [null, null])
      }
    }
    for (const board of [book.leaderboards.career, book.leaderboards.season]) {
      for (const row of board.pointsPerGame) assert.equal(row.pointsPerGame, row.pointsFor / row.games)
    }
  })
}

test('a visible tie does not mask a better score, and genuine record ties survive', () => {
  const standings = [1000, 1000.01, 1000.01].map((pointsFor, i) => ({
    managerId: ['a', 'b', 'c'][i], pointsFor, pointsAgainst: 950, wins: 5, losses: 5, ties: 0,
  }))
  const data = { 2025: { season: 2025, standings, matchups: [], regularSeasonStartWeek: 1, regularSeasonEndWeek: 10 } }
  const rows = buildSeasonRecordRows(data)
  assert.deepEqual(rows.map(formatRawPPG), ['100.00', '100.00', '100.00'])
  const book = buildRecordBook(data)
  assert.deepEqual(book.season.pointsPerGame.map(r => r.managerId), ['b', 'c'])
  assert.deepEqual(book.leaderboards.season.pointsPerGame.map(r => r.managerId), ['b', 'c', 'a'])
  assert.equal(formatPPGPlus(100), '100.0')
  assert.equal(formatRawPPG({ games: 1, pointsPerGame: 0 }), '0.00')
  assert.equal(formatRawPPG({ games: 0, pointsPerGame: 0 }), '—')
})

test('cent totals, signed margins and interpolated quartiles retain fractional values', () => {
  const scores = { a: [1.01, 1.02, 1.03], b: [1, 1, 1.01] }
  const weeks = [1, 2, 3]
  const rows = calculateStandings({ year: 2026, teams: ['a', 'b'], scores, weeks: 3 },
    { matchups: weeks.map(week => ({ week, games: [['a', 'b']] })) })
  const a = rows.find(r => r.managerId === 'a' || r.team === 'a')
  assert.equal(a.pointsFor, 3.06)
  assert.equal(a.averagePA, 3.01 / 3)
  assert.equal(a.averageMargin, 0.05 / 3)
  assert.equal(rows.find(r => r !== a).averageMargin, -0.05 / 3)
  const season = { season: 2025, regularSeasonStartWeek: 1, regularSeasonEndWeek: 3,
    matchups: weeks.map(week => ({ week, home: { managerId: 'a', score: scores.a[week - 1] },
      away: { managerId: 'b', score: scores.b[week - 1] } })) }
  const [dist] = buildScoringDistributions({ 2025: season }, 2025, 2025)
  close(dist.q1, 1.0025)
  close(dist.q3, 1.0175)
})
