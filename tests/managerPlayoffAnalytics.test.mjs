import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import { loadHistory } from './helpers/historyBaseline.mjs'
import { buildHistoryScopes } from '../src/utils/historyScopes.js'
import { buildManagerPlayoffs } from '../src/utils/managerPlayoffAnalytics.js'
import { buildPlayoffBracket, regularOrder } from '../src/utils/playoffAnalytics.js'
import { normalizationMultiplier, normalizeScoringScopes } from '../src/utils/scoringAnalytics.js'
import { sumScores } from '../src/utils/scoringCents.js'

const history = loadHistory()
const managerIds = JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m => m.id)
const scopes = buildHistoryScopes(history, { managerIds, includeCurrentSeason: true })
const scoring = normalizeScoringScopes(scopes)
const rows = buildManagerPlayoffs(scopes, scoring)
const find = id => rows.find(r => r.managerId === id)
const seasons = rows.flatMap(r => r.seasons)
const total = (list, key) => sumScores(list.map(r => Number(r[key])))
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' vs ' + b)
const ratio = (a, b) => b ? a / b : null

test('career reconciliation across the entire directory', () => {
  assert.equal(rows.length, 29)
  assert.deepEqual(['appearances','byes','games','wins','losses','ties','finals','championships','runnerUps']
    .map(key => total(rows, key)), [108,36,180,90,90,0,36,18,18])
  for (const round of ['semifinal','quarterfinal']) assert.equal(seasons.filter(s => s.eliminationRound === round).length, 36)
  assert.equal(total(rows, 'pf'), 23987.25)
  assert.equal(total(rows, 'pa'), total(rows, 'pf'))
  assert.deepEqual(buildManagerPlayoffs(buildHistoryScopes(history, { managerIds })), rows)
})

for (const s of Object.values(scopes.completedLeagueSeasons)) test(s.season + ' exact playoff participants and scores', () => {
  const records = seasons.filter(r => r.season === s.season)
  const games = records.flatMap(r => r.observations)
  assert.equal(records.length, s.seasonTeams.length)
  assert.equal(total(records, 'qualified'), 6)
  assert.equal(total(records, 'bye'), 2)
  assert.ok(records.every(r => !r.bye || r.qualified))
  assert.equal(games.length, 10)
  const b = buildPlayoffBracket(s)
  const source = s.matchups.filter(g => g.week > s.regularSeasonEndWeek)
  for (const game of b.championshipGames) {
    const pair = games.filter(g => g.gameId === game.id)
    assert.equal(pair.length, 2)
    const { home, away } = source[game.id]
    for (const [a, opponent] of [[home, away], [away, home]]) {
      const g = pair.find(g => g.managerId === a.managerId)
      assert.equal(g.score, a.score)
      assert.equal(g.against, opponent.score)
    }
  }
  for (const game of [b.thirdPlace, ...b.other]) assert.ok(!games.some(g => g.gameId === game.id))
  for (const [place, outcome] of [['champion','Champion'],['runnerUp','Runner-up'],['thirdPlace','Semifinalist']]) {
    assert.equal(records.find(r => r.managerId === s.podium[place].managerId).outcome, outcome)
  }
  const regular = s.matchups.filter(g => g.week >= s.regularSeasonStartWeek && g.week <= s.regularSeasonEndWeek)
  const league = sumScores(regular.flatMap(g => [g.home.score,g.away.score])) / (regular.length * 2)
  for (const r of records.filter(r => r.games)) {
    close(r.ppgPlus, 100 * r.pf / r.games / league)
    close(r.adjustedPPG, r.pf / r.games * normalizationMultiplier(s.season))
    if (s.season >= 2018) assert.equal(r.adjustedPPG, r.rawPPG)
  }
})

for (const r of rows) test(r.managerId + ' weighted scoring, participation and denominators', () => {
  const years = Object.values(history).filter(s => s.podium && s.seasonTeams.some(t => t.managerId === r.managerId))
  assert.deepEqual(r.eligibleSeasons, years.map(s => s.season).reverse())
  assert.ok(r.complete && !r.warnings.length && r.byes <= r.appearances && r.appearances <= r.eligibleCount)
  for (const key of ['pf','pa','games','wins','losses','ties']) assert.equal(total(r.seasons, key), r[key])
  assert.equal(r.appearances, total(r.seasons, 'qualified'))
  assert.equal(r.byes, total(r.seasons, 'bye'))
  assert.equal(r.qualificationRate, r.appearances / years.length)
  assert.equal(r.byeRate, ratio(r.byes,r.appearances))
  assert.equal(r.winPercentage, ratio(r.wins + .5*r.ties,r.games))
  assert.equal(r.finalRate, ratio(r.finals,r.appearances))
  assert.equal(r.conversionRate, ratio(r.championships,r.appearances))
  assert.equal(r.finalWinRate, ratio(r.championships,r.finals))
  assert.equal(r.paPerGame, ratio(r.pa,r.games))
  const played = r.seasons.filter(s => s.games)
  for (const key of ['rawPPG','adjustedPPG','ppgPlus']) {
    if (!r.games) assert.equal(r[key], null)
    else close(r[key], played.reduce((n,s) => n+s[key]*s.games,0)/r.games)
    const regular = scoring.managerSeasons.filter(s => s.managerId === r.managerId && r.eligibleSeasons.includes(s.season))
    const average = list => list.reduce((n,s) => n+s[key]*s.games,0)/total(list,'games')
    close(r.regular[key], average(regular))
    if (r.games) close(r.qualifyingRegular[key], average(regular.filter(s => played.some(p => p.season === s.season))))
  }
})

test('2025 excludes byes and both placement games', () => {
  const records = seasons.filter(s => s.season === 2025)
  for (const [id,seed,wins,losses,pf,outcome] of [
    ['reoven',1,0,1,140.10,'Semifinalist'], ['jeremy',2,0,1,112.90,'Semifinalist'],
    ['yaakov',3,3,0,480.50,'Champion'], ['hasten',4,0,1,132.92,'Quarterfinalist'],
    ['benjy',5,2,1,440.26,'Runner-up'], ['yaron',6,0,1,128.04,'Quarterfinalist'],
  ]) {
    const r = records.find(s => s.managerId === id)
    assert.deepEqual([r.seed,r.bye,r.wins,r.losses,r.pf,r.outcome],[seed,seed<=2,wins,losses,pf,outcome])
    close(r.rawPPG,pf/(wins+losses))
  }
  assert.equal(records.filter(s=>s.outcome==='Did not qualify' && s.rawPPG===null).length,6)
  assert.equal(records.find(s=>s.managerId==='reoven').placement,3)
})

test('distinct career histories and regular ties', () => {
  assert.equal(find('yaakov').byes,6)
  assert.ok(new Set(find('yaakov').seasons.map(s=>s.teamName)).size>1)
  assert.equal(find('alex').byes,0)
  assert.equal(find('max').championships,0)
  assert.equal(find('q').byeRate,null)
  assert.equal(find('q').winPercentage,null)
  assert.equal(regularOrder(history[2012]).find(r=>r.managerId==='korman').ties,1)
})

function changed(edit) {
  const copy = structuredClone(scopes)
  const scores = structuredClone(scoring)
  edit(copy.completedLeagueSeasons[2025],scores.seasons.find(s=>s.season===2025))
  return buildManagerPlayoffs(copy,scores).find(r=>r.managerId==='yaakov')
}
test('missing seed evidence does not erase actual games', () => {
  const r = changed(s=>s.matchups.shift())
  assert.equal(r.seasons[0].seed,null)
  assert.equal(r.games,find('yaakov').games)
  assert.ok(r.warnings.length)
})
test('incomplete or invalid playoffs withhold career statistics', () => {
  for (const score of [null, 88.58, 50]) {
    const r = changed(s=>{
      const g=s.matchups.find(g=>g.week===17 && g.away.managerId==='yaakov')
      g.away.score=score
    })
    assert.ok(!r.complete && r.warnings.length && r.seasons[0].qualified)
    assert.equal(r.games,undefined)
    assert.equal(r.seasons[0].outcome,'Data unavailable')
  }
})
test('partial normalization coverage does not mix scoring modes', () => {
  const r = changed((s,calibration)=>{ calibration.leaguePPG=null; calibration.multiplier=null })
  assert.equal(r.adjustedPPG,null)
  assert.equal(r.ppgPlus,null)
  assert.ok(r.warnings.length)
  assert.equal(r.rawPPG,find('yaakov').rawPPG)
})
test('reordering fixtures and changing a team name preserve identity and scoring', () => {
  const r=changed(s=>{
    s.matchups.reverse()
    s.seasonTeams.find(t=>t.managerId==='yaakov').teamName='Renamed'
  })
  assert.equal(r.seasons[0].teamName,'Renamed')
  for(const key of ['appearances','byes','wins','pf','pa','rawPPG','adjustedPPG','ppgPlus']) assert.equal(r[key],find('yaakov')[key])
})
