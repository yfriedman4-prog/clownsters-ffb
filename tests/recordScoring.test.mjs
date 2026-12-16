import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { loadHistory, loadWeek10History } from './helpers/historyBaseline.mjs'
import { resolveLeagueEras } from '../src/config/leagueEras.js'
import { buildHistoryScopes } from '../src/utils/historyScopes.js'
import { buildRecordBook, eligibleForCareerPPG, rankRows } from '../src/utils/recordAnalytics.js'
import { buildScoringRecords, formatRelativeScore } from '../src/utils/recordScoring.js'
import { eligibleForAdjustedCareer, normalizeScoringScopes } from '../src/utils/scoringAnalytics.js'
import { formatScore } from '../src/utils/scoreDisplay.js'

const history = loadHistory()
const managerIds = JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m => m.id)
const scope = (includeCurrentSeason, data = history) => buildHistoryScopes(data, { managerIds, includeCurrentSeason })
const inclusive = scope(true)
const book = buildRecordBook(history, { scopes: inclusive, includePopulations: true })
const alt = buildScoringRecords(book.populations, Infinity)

test('career PPG uses games only, independently of completed seasons and win percentage', () => {
  for (const games of [49,50,51]) {
    assert.equal(eligibleForCareerPPG(games), games >= 50)
    assert.equal(eligibleForCareerPPG(games), eligibleForAdjustedCareer(games))
  }
  for (const id of ['massey','jonathan']) {
    assert.equal(book.populations.careerRows.find(r => r.managerId === id).games,39)
    assert.ok(!alt.career.pointsPerGame.leaderboard.some(r => r.managerId === id))
    assert.ok(!book.leaderboards.career.pointsPerGame.some(r => r.managerId === id))
  }
  assert.deepEqual(book.leaderboards.career.winPercentage.map(r => r.managerId),
    ['yaakov','halpert','spornstarr','finn','jacob','benjy','kotsias','jeremy','massey','adir','feiger'])
})

for (const include of [false,true]) {
  test('career populations, win rate and season eligibility across periods, inclusive=' + include, () => {
    const scopes = scope(include)
    const counts = { all:22, 'high-school':10, revival:7, modern:include ? 13 : 12 }
    for (const era of resolveLeagueEras(scopes.gameEligibleSeasons)) {
      const raw = buildRecordBook(history,{scopes,startSeason:era.start,endSeason:era.end,includePopulations:true})
      const { careerRows, seasonRows } = raw.populations
      const alternate = buildScoringRecords(raw.populations,Infinity)
      const eligible = careerRows.filter(r => r.games >= 50)
      assert.equal(eligible.length,counts[era.id])
      assert.deepEqual(raw.leaderboards.career.pointsPerGame,rankRows(eligible,'pointsPerGame'))
      const adjusted = alternate.career.pointsPerGame.leaderboard
      assert.deepEqual(adjusted.map(r => r.managerId).sort(),eligible.map(r => r.managerId).sort())
      assert.deepEqual(raw.leaderboards.career.winPercentage,rankRows(
        careerRows.filter(r => (r.completedSeasons ?? r.seasons) >= 3),'winPercentage'))
      assert.equal(alternate.season.pointsPerGame.leaderboard.length,seasonRows.length)
      if (era.id === 'high-school') {
        assert.equal(adjusted[0].managerId,'jeff')
        assert.equal(adjusted[0].adjustedPPG,142.54112889332865)
      }
    }
  })
}

test('inclusive career and season leaders use full precision and preserve original context', () => {
  const career = book.career.pointsPerGame[0]
  const adjusted = alt.career.pointsPerGame.holders[0]
  assert.deepEqual([career.managerId,career.games,formatScore(career.pointsPerGame)],['halpert',201,'133.85'])
  assert.deepEqual([adjusted.managerId,adjusted.games,formatScore(adjusted.adjustedPPG)],['finn',65,'142.56'])
  const season = book.season.pointsPerGame[0]
  const best = alt.season.pointsPerGame.holders[0]
  assert.deepEqual([season.managerId,season.season,formatScore(season.pointsPerGame)],['spornstarr',2020,'159.31'])
  assert.deepEqual([best.managerId,best.season,best.teamName,formatScore(best.adjustedPPG)],['feiger',2006,"THE GOMO'S",'162.27'])
  for (const field of ['pointsPerGame','adjustedPPG','relativePercent']) {
    assert.equal(rankRows([{[field]:1.001},{[field]:1.002}],field)[0][field],1.002)
  }
})

test('single-game records use full annual scoring, preserve actual points and rank by signed Game Index', () => {
  assert.deepEqual([0,50,100,-50].map(formatRelativeScore),['0.0%','+50.0%','+100.0%','−50.0%'])
  for (const [id,sign,raw,relative] of [
    ['highestScore',1,['yaakov',2007,9,226.35],[2006,12,146.08,'72.77','+100.8%']],
    ['lowestScore',-1,['daniel-dunietz',2006,11,26.72],[2007,10,40.35,'117.33','−65.6%']],
  ]) {
    const r = book.game[id][0]
    assert.deepEqual([r.managerId,r.season,r.week,r.score],raw)
    const rows = alt.game[id].leaderboard
    const first = rows[0]
    assert.equal(first.managerId,'feiger')
    assert.deepEqual([first.season,first.week,first.score,formatScore(first.leaguePPG),formatRelativeScore(first.relativePercent)],relative)
    assert.equal(rows.length,2970)
    const index = row => 100 * row.score / row.leaguePPG
    rows.forEach((row,i) => {
      assert.ok(!('adjustedScore' in row))
      assert.ok(Math.abs(row.relativePercent - (index(row)-100)) < 1e-10)
      if (i) assert.ok(sign * (index(rows[i-1]) - index(row)) >= 0)
    })
  }
})

test('unknown calibration blocks adjusted rankings while preserving annual relative results', () => {
  const gameRows = Array.from({length:50},(_,i) => ({managerId:'a',season:2030,score:i+1}))
  const careerRows = [{managerId:'a',games:50,seasons:1}]
  const seasonRows = [{...careerRows[0],season:2030}]
  const boards = buildScoringRecords({gameRows,careerRows,seasonRows,regularSeasons:{2030:{}}})
  for (const section of ['career','season']) {
    assert.equal(boards[section].pointsPerGame.pending,true)
    assert.deepEqual(boards[section].pointsPerGame.leaderboard,[])
  }
  assert.equal(boards.game.highestScore.holders[0].leaguePPG,25.5)
})

function records(data, include = true, startSeason, endSeason) {
  const scopes = scope(include, data)
  const raw = buildRecordBook(data, { scopes, startSeason, endSeason, includePopulations: true })
  return { raw, boards: buildScoringRecords(raw.populations, Infinity), scopes }
}

test('incomplete regular season keeps Raw and approved careers while Relative retains completed history', () => {
  const data = loadWeek10History()
  const { raw, boards, scopes } = records(data)
  const historical = records(data, false)
  assert.equal(raw.populations.gameRows.length, 2802 + 120)
  for (const id of ['highestScore', 'lowestScore']) {
    const board = boards.game[id]
    assert.deepEqual(board.pendingYears, [2026])
    assert.deepEqual(board.holders, historical.boards.game[id].holders)
    assert.deepEqual(board.leaderboard, historical.boards.game[id].leaderboard)
    assert.equal(board.leaderboard.length, 2802)
    assert.ok(board.leaderboard.every(r => Number.isFinite(r.relativePercent)))
    assert.deepEqual(historical.boards.game[id].pendingYears, [])
  }
  const adjusted = boards.career.pointsPerGame.leaderboard
  const expected = normalizeScoringScopes(scopes).leaderboard
  assert.deepEqual(adjusted.map(r => [r.managerId,r.games,r.adjustedPPG]),
    expected.map(r => [r.managerId,r.games,r.adjustedPPG]))
  assert.equal(boards.season.pointsPerGame.leaderboard.length,212)
})

test('only incomplete observations have Raw scores but no Relative ranks, and era exclusion clears notices', () => {
  const data = loadWeek10History()
  const only = records(data, true, 2026)
  const earlier = records(data, true, 2006, 2009)
  for (const id of ['highestScore','lowestScore']) {
    assert.equal(only.raw.game[id][0].season, 2026)
    assert.equal(only.boards.game[id].pending, true)
    assert.deepEqual(only.boards.game[id].pendingYears, [2026])
    assert.deepEqual(only.boards.game[id].holders, [])
    assert.deepEqual(only.boards.game[id].leaderboard, [])
    assert.deepEqual(earlier.boards.game[id].pendingYears, [])
    assert.equal(earlier.boards.game[id].leaderboard.length,636)
  }
})

test('certification alone enables annual Relative records before the postseason finishes', () => {
  const active = structuredClone(history[2026])
  active.matchups[0].home.score = 500
  active.matchups[0].away.score = 1
  const complete = records({ ...history, 2026: active })
  const uncertified = structuredClone(active)
  uncertified.lifecycle = { phase:'regular_season', regularSeasonComplete:false, leagueSeasonComplete:false }
  const before = records({ ...history, 2026: uncertified })
  assert.equal(complete.scopes.lifecycles[2026].leagueSeasonComplete,false)
  assert.equal(before.raw.game.highestScore[0].score,500)
  assert.equal(before.raw.game.lowestScore[0].score,1)
  assert.deepEqual(before.boards.career,complete.boards.career)
  const mean = active.matchups.filter(g => g.week <= active.regularSeasonEndWeek)
    .reduce((sum,g) => sum + Math.round(100*g.home.score) + Math.round(100*g.away.score),0) / 100 / 168
  for (const id of ['highestScore','lowestScore']) {
    assert.deepEqual(before.boards.game[id].pendingYears,[2026])
    assert.equal(before.boards.game[id].leaderboard.length,2802)
    const board = complete.boards.game[id]
    assert.deepEqual(board.pendingYears,[])
    assert.equal(board.leaderboard.length,2970)
    assert.equal(board.holders[0].season,2026)
    assert.equal(board.holders[0].leaguePPG,mean)
    assert.equal(board.holders[0].relativePercent,(board.holders[0].score / mean - 1) * 100)
    assert.equal(alt.game[id].leaderboard.filter(r => r.season === 2026).length,168)
  }
})

test('future approval is independent of annual certification for mixed careers', () => {
  for (const complete of [false,true]) {
    const data = complete ? loadHistory() : loadWeek10History()
    data[2027] = { ...data[2026], season:2027 }
    delete data[2026]
    const { boards, scopes } = records(data)
    const pending = normalizeScoringScopes(scopes)
    const approved = normalizeScoringScopes(scopes,{approvedModernSeasons:[2027]})
    const previous = normalizeScoringScopes(scope(false,data))
    const find = result => result.careers.find(r => r.managerId === 'yaakov')
    const prior = find(previous)
    const current = approved.managerSeasons.find(r => r.managerId === 'yaakov' && r.season === 2027)
    assert.equal(current.games,complete ? 14 : 10)
    assert.equal(current.rawPPG,current.adjustedPPG)
    assert.equal(find(pending).adjustedPPG,null)
    assert.equal(find(pending).rawPPG,find(approved).rawPPG)
    assert.equal(find(pending).ppgPlus,find(approved).ppgPlus)
    assert.ok(Number.isFinite(find(pending).ppgPlus))
    assert.equal(Number.isFinite(current.ppgPlus),complete)
    assert.ok(Math.abs(find(approved).adjustedPPG -
      (prior.adjustedPoints + current.points)/(prior.games + current.games)) < 1e-10)
    assert.equal(boards.career.pointsPerGame.pending,true)
    assert.deepEqual(boards.game.highestScore.pendingYears,complete ? [] : [2027])
    assert.equal(boards.game.lowestScore.leaderboard.length,complete ? 2970 : 2802)
  }
})

test('multiple pending years are reported only for observed games at the record selector boundary', () => {
  const gameRows = [2027,2027,2028].map(season => ({ season,score:100,managerId:'a' }))
  const boards = buildScoringRecords({ gameRows,regularSeasons:{},careerRows:[],seasonRows:[] })
  assert.deepEqual(boards.game.highestScore.pendingYears,[2027,2028])
  assert.deepEqual(boards.game.lowestScore.pendingYears,[2027,2028])
})
