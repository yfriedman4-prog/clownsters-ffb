import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import { loadHistory } from './helpers/historyBaseline.mjs'
import { buildHistoryScopes, getPlayoffQualification } from '../src/utils/historyScopes.js'
import { playedSeasonRows } from '../src/utils/historyIntegration.js'
import { activePlayoffAchievements } from '../src/utils/activePlayoffAchievements.js'
import { buildRecordBook, buildRecordPopulations } from '../src/utils/recordAnalytics.js'
import { buildPlayoffArchive } from '../src/utils/managerPlayoffAnalytics.js'
import { buildPlayoffRecords, careerRecords, cumulativeAchievements } from '../src/utils/playoffRecordAnalytics.js'

const history = loadHistory()
const managerIds = JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m => m.id)
const scope = (season = history[2026], includeCurrentSeason = true) =>
  buildHistoryScopes({...history,2026:season},{managerIds, includeCurrentSeason})
const on = scope(), off = scope(undefined,false)
const {careers} = buildPlayoffArchive(on)
const contributions = activePlayoffAchievements(on)
const totals = cumulativeAchievements(careers, contributions)
const league = (scopes,startSeason,endSeason) => buildRecordBook(history,{scopes,startSeason,endSeason})
const expected = ['yaakov','finn','max','reoven','yaron','halpert']

test('verified roster and actual championship byes exclude consolation', () => {
  assert.deepEqual(contributions.map(t=>t.managerId),expected)
  assert.deepEqual(contributions.filter(t=>t.bye).map(t=>t.managerId),['yaakov','finn'])
  for (const {managerId} of history[2026].seasonTeams) {
    assert.equal(getPlayoffQualification(on,2026,managerId),expected.includes(managerId)?'qualified':'not_qualified')
  }
  assert.deepEqual(activePlayoffAchievements(off),[])
})

test('each eligible manager gains exactly one appearance and only the two byes count', () => {
  const board = buildRecordPopulations(history,{scopes:on}).appearanceRows
  assert.equal(totals.length,29)
  for (const row of totals) {
    const prior = careers.find(c=>c.managerId===row.managerId)
    assert.equal(row.appearances, prior.appearances+Number(expected.includes(row.managerId)))
    assert.equal(row.byes, prior.byes+Number(['yaakov','finn'].includes(row.managerId)))
    assert.equal(board.find(t=>t.managerId===row.managerId).playoffAppearances,row.appearances)
  }
  assert.deepEqual(['appearances','byes'].map(k=>totals.reduce((sum,t)=>sum+t[k],0)),[114,38])
  assert.equal(totals.find(t=>t.managerId==='halpert').appearances,12)
  assert.equal(totals.find(t=>t.managerId==='finn').byes,1)
})

test('both views agree, including full holder sets, with either switch state', () => {
  for (const [scopes,a,b] of [[on,14,7],[off,13,6]]) {
    const {records} = buildPlayoffRecords(scopes)
    for (const [key,value] of [['appearances',a],['byes',b]]) {
      assert.equal(records[key].value,value)
      assert.deepEqual(records[key].holders.map(h=>[h.managerId,h[key]]),[['yaakov',value]])
    }
    assert.deepEqual(league(scopes).career.playoffAppearances.map(h=>[h.managerId,h.playoffAppearances]),[['yaakov',a]])
  }
})

test('era bounds apply before active achievements', () => {
  for (const [start,end] of [[2006,2009],[2012,2017],[2018,2025]])
    assert.deepEqual(league(on,start,end).career.playoffAppearances,league(off,start,end).career.playoffAppearances)
  assert.equal(league(on,2018,2026).career.playoffAppearances[0].playoffAppearances,8)
  assert.equal(league(on,2026,2026).career.playoffAppearances.length,6)
})

test('rates, eligibility, scoring, streaks, manager careers and all other record holders are isolated', () => {
  const baseline = buildPlayoffRecords(off).records
  const current = buildPlayoffRecords(on).records
  assert.equal(Object.keys(baseline).length,24)
  for (const key of Object.keys(baseline)) if (!['appearances','byes'].includes(key))
    assert.deepEqual(current[key],baseline[key],key)
  assert.deepEqual(buildPlayoffArchive(on).careers,buildPlayoffArchive(off).careers)
})

for (const [name,change] of Object.entries({
  missing:s=>delete s.playoffQualification.jeff,
  unverified:s=>s.playoffQualification.finn.verified=false,
  contradiction:s=>s.playoffQualification.kotsias.status='qualified',
  incomplete:s=>s.lifecycle={phase:'regular_season',regularSeasonComplete:false,leagueSeasonComplete:false},
  projected:s=>s.postseasonMatchups=s.postseasonMatchups.filter(g=>g.week===15),
  conflict:s=>s.postseasonMatchups.push(s.postseasonMatchups[0]),
})) test('withhold unsupported achievements for '+name,()=>{
  const season=structuredClone(history[2026])
  change(season)
  const scopes=scope(season)
  assert.deepEqual(activePlayoffAchievements(scopes),[])
  assert.equal(league(scopes).career.playoffAppearances[0].playoffAppearances,13)
  assert.equal(buildPlayoffRecords(scopes).records.byes.value,6)
})

test('first-time holders, ties and repeated contributions leave the archive intact',()=>{
  const old = Object.freeze({managerId:'prior',complete:true,eligibleCount:1,appearances:1,byes:1,games:0})
  const rookie = {managerId:'first',bye:true}
  const records=careerRecords([old],[rookie,rookie])
  for(const key of ['appearances','byes']){
    assert.equal(records[key].value,1)
    assert.deepEqual(records[key].holders.map(h=>h.managerId),['first','prior'])
    assert.equal(records[key].holders[0].eligibleCount,0)
  }
})

test('synthetic rollover removes the overlay once the archive contains the achievements',()=>{
  const season=structuredClone(history[2026])
  season.lifecycle={phase:'finalized',regularSeasonComplete:true,leagueSeasonComplete:true}
  season.seasonStatus='complete'
  const finalized=scope(season)
  assert.deepEqual(activePlayoffAchievements(finalized),[])
  // Represent the future historical adapter output without migrating the real season.
  const migrated=totals.map(t=>({...careers.find(c=>c.managerId===t.managerId),appearances:t.appearances,byes:t.byes}))
  const after=cumulativeAchievements(migrated,activePlayoffAchievements(finalized))
  assert.deepEqual(after.map(t=>[t.appearances,t.byes]),totals.map(t=>[t.appearances,t.byes]))
  assert.equal(league(finalized).career.playoffAppearances[0].playoffAppearances,14)
})

test('the active qualification evidence leaves unified season rows and scoring populations unchanged', () => {
  const season = structuredClone(history[2026])
  delete season.playoffQualification
  const prior = scope(season)
  assert.deepEqual(playedSeasonRows(on,2026),playedSeasonRows(prior,2026))
  assert.deepEqual(buildRecordPopulations(history,{scopes:on}).careerRows,
    buildRecordPopulations(history,{scopes:prior}).careerRows)
})
