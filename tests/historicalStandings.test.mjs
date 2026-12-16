import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { loadHistory } from './helpers/historyBaseline.mjs'
import { observations } from './helpers/canonicalObservations.mjs'
import { buildHistoryScopes } from '../src/utils/historyScopes.js'
import { resolveHistoryTimeframe } from '../src/utils/historyTimeframes.js'
import { aggregateHistory } from '../src/utils/historyAnalytics.js'
import { getManagerProfile } from '../src/utils/managerAnalytics.js'
import { normalizeScoringScopes } from '../src/utils/scoringAnalytics.js'
import { scoringByManager, compareScores, nextSort } from '../src/utils/historyScoring.js'
import { formatScore, formatPPGPlus } from '../src/utils/scoreDisplay.js'

const history = loadHistory()
const managerIds = JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m => m.id)
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`)
const source = Object.fromEntries(Object.values(history).map(s => [
  s.season, observations({ ...s, completedThroughWeek: s.regularSeasonEndWeek }),
]))
const fields = ['rawPPG', 'adjustedPPG', 'ppgPlus']
const display = r => [r.games, formatScore(r.rawPPG), formatScore(r.adjustedPPG), formatPPGPlus(r.ppgPlus)]

// Reconstruct the approved calibration independently of the displayed range.
function pooledMean(years) {
  const rows = years.map(year => source[year])
  const cents = rows.reduce((sum, row) => sum + Math.round(row.pf * 100), 0)
  return cents / 100 / rows.reduce((sum, row) => sum + row.teamGames, 0)
}
const modernMean = pooledMean([2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026])
const revivalMean = pooledMean([2012, 2013, 2014, 2015, 2016, 2017])
function expectedFactor(year) {
  if (year >= 2018) return 1
  return modernMean / (year >= 2012 ? revivalMean : source[year].ppg)
}

// Independent oracle from regular fixture totals and each year's full scoring pool.
function expectedRates(years) {
  const totals = new Map()
  for (const year of years) {
    const { rows, ppg } = source[year]
    for (const r of rows) {
      if (!r.games) continue
      const entry = totals.get(r.managerId) ?? { games: 0, cents: 0, relative: 0, adjusted: 0 }
      entry.games += r.games
      entry.cents += Math.round(r.pointsFor * 100)
      entry.adjusted += r.pointsFor * expectedFactor(year)
      entry.relative += r.pointsFor / ppg
      totals.set(r.managerId, entry)
    }
  }
  return new Map([...totals].map(([id, r]) => [id, {
    games: r.games, points: r.cents / 100, rawPPG: r.cents / 100 / r.games,
    adjustedPPG: r.adjusted / r.games, ppgPlus: r.relative * 100 / r.games,
  }]))
}

for (const includeCurrentSeason of [false, true]) {
  const scopes = buildHistoryScopes(history, { managerIds, includeCurrentSeason })
  const scoring = normalizeScoringScopes(scopes)
  const { years, eras } = resolveHistoryTimeframe(scopes)
  const directory = scoringByManager(scoring)
  const scope = includeCurrentSeason ? 'including 2026' : 'through 2025'

  test(`Directory and all profiles agree with the source, ${scope}`, () => {
    assert.equal(directory.size, 29)
    assert.equal(scoring.leaderboard.length, 22)
    assert.equal(scoring.games.length, includeCurrentSeason ? 2970 : 2802)
    const overview = scoringByManager(scoring, years[0], years.at(-1))
    assert.deepEqual(directory, overview)
    for (const [id, expected] of expectedRates(years)) {
      const profile = getManagerProfile(history, id, { scopes })
      const row = directory.get(id)
      assert.equal(row.games, profile.career.games)
      assert.equal(row.rawPPG, profile.career.pointsPerGame)
      for (const field of fields) close(row[field], expected[field])
    }
    if (includeCurrentSeason) {
      assert.deepEqual(display(directory.get('yaakov')), [252, '127.86', '136.03', '103.0'])
      assert.deepEqual(display(scoringByManager(scoring, 2026, 2026).get('yaakov')), [14, '150.72', '150.72', '114.8'])
      assert.equal(scoring.games.filter(r => r.season === 2026).length, 168)
      assert.equal(scopes.lifecycles[2026].leagueSeasonComplete, false)
    } else {
      assert.equal(scoringByManager(scoring, 2026, 2026).size, 0)
      for (const [id, benchmark] of Object.entries({
        finn: [51,'116.35','140.54','106.4'], halpert: [187,'133.65','138.15','104.4'],
        jeff: [93,'124.39','137.15','104.3'], yaakov: [238,'126.51','135.16','102.3'],
        jeremy: [238,'124.89','132.97','100.5'], massey: [39,'123.61','134.27','103.9'],
        max: [238,'120.88','129.21','97.7'], 'daniel-dunietz': [12,'54.13','98.25','74.4'],
      })) assert.deepEqual(display(directory.get(id)), benchmark)
    }
  })

  test(`Overview ranges, era presets and full precision ordering, ${scope}`, () => {
    let count = 0
    for (const start of years) for (const end of years.filter(y => y >= start)) {
      const range = resolveHistoryTimeframe(scopes, { era: 'custom', start, end })
      const selected = Object.keys(source).map(Number).filter(y => y >= start && y <= end)
      assert.deepEqual(range.years, selected)
      const expected = expectedRates(selected)
      const rows = scoringByManager(scoring, start, end)
      const { managers } = aggregateHistory(history, start, end, { scopes })
      assert.deepEqual(new Set(managers.map(m => m.managerId)), new Set(expected.keys()))
      assert.equal(rows.size, expected.size)
      for (const m of managers) {
        const row = rows.get(m.managerId), raw = expected.get(m.managerId)
        assert.deepEqual([row.games, row.points], [raw.games, raw.points])
        assert.deepEqual([m.games, m.pointsFor], [raw.games, raw.points])
        for (const field of fields) close(row[field], raw[field])
      }
      for (const direction of ['asc', 'desc']) {
        const orders = fields.map(field => {
          const ids = [...rows.keys()].sort((a,b) => compareScores(rows.get(a)[field], rows.get(b)[field], direction))
          for (let i = 1; i < ids.length; i++) {
            const delta = expected.get(ids[i])[field] - expected.get(ids[i-1])[field]
            assert.ok(direction === 'asc' ? delta >= -1e-9 : delta <= 1e-9)
          }
          return ids
        })
        if (start === end) {
          assert.deepEqual(orders[0], orders[1])
          assert.deepEqual(orders[1], orders[2])
        }
      }
      count++
    }
    assert.equal(count, includeCurrentSeason ? 190 : 171)
    for (const era of eras) {
      const range = resolveHistoryTimeframe(scopes, { era: era.id })
      const rows = scoringByManager(scoring, range.start, range.end)
      for (const [id, expected] of expectedRates(era.years)) close(rows.get(id).adjustedPPG, expected.adjustedPPG)
    }
  })

  test(`Season History names, scoring and weighted league means, ${scope}`, () => {
    assert.equal(years.length, includeCurrentSeason ? 19 : 18)
    for (const year of years) {
      const rows = scoringByManager(scoring, year, year)
      let adjusted = 0, index = 0
      for (const team of source[year].rows) {
        const row = rows.get(team.managerId)
        assert.equal(row.teamName, team.teamName)
        assert.equal(row.games, team.games)
        assert.equal(row.points, team.pointsFor)
        adjusted += row.games * row.adjustedPPG
        index += row.games * row.ppgPlus
      }
      close(adjusted / source[year].teamGames, source[year].ppg * expectedFactor(year))
      close(index / source[year].teamGames, 100)
    }
  })
}

test('score sorting retains source ties and places missing values after zero in either direction', () => {
  assert.equal(formatScore(1.001), formatScore(1.002))
  assert.equal(formatScore(0), '0.00')
  assert.equal(formatPPGPlus(undefined), '—')
  const desc = nextSort({ key: 'name' }, 'rawPPG')
  const asc = nextSort(desc, 'rawPPG')
  assert.equal(desc.direction, 'desc')
  assert.equal(asc.direction, 'asc')
  for (const { direction } of [desc, asc]) {
    assert.equal(compareScores(3, 3, direction), 0)
    assert.equal(compareScores(null, undefined, direction), 0)
    const sorted = [null, 0, 1.001, 1.002].sort((a,b) => compareScores(a,b,direction))
    assert.deepEqual(sorted, direction === 'asc' ? [0,1.001,1.002,null] : [1.002,1.001,0,null])
  }
})
