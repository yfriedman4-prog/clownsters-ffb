// Fixed Week 10 regression coverage; see canonicalHistory.test.mjs for live-data integration.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {loadWeek10History as loadHistory} from './helpers/historyBaseline.mjs'
import {buildHistoryScopes} from '../src/utils/historyScopes.js'
import {embeddedH2HSeasons} from '../src/utils/historyIntegration.js'
import {buildHeadToHeadMatrix,getRivalryDetails} from '../src/utils/headToHeadAnalytics.js'
const history=loadHistory(), managerIds=JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m=>m.id)
const baseline=JSON.parse(fs.readFileSync('tests/fixtures/history-baseline.json'))
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
test('shared H2H scope reproduces both complete matrix and every rivalry baseline without duplicate meetings',()=>{
 const counts=[]
 for(const includeCurrentSeason of [false,true]){
  const scopes=buildHistoryScopes(history,{managerIds,includeCurrentSeason}),data=embeddedH2HSeasons(scopes)
  const matrix=buildHeadToHeadMatrix(data),expected=baseline[includeCurrentSeason?'h2hActiveInclusive':'h2hCompleted']
  assert.equal(digest(matrix.matrix),expected.matrixDigest)
  let unique=0,directional=0
  for(const pair of expected.pairs){
   const r=getRivalryDetails(data,pair.managerId,pair.opponentId),{matchups,cumulative,...summary}=r
   assert.deepEqual(summary,Object.fromEntries(Object.entries(pair).filter(([key])=>!['matchupDigest','cumulativeDigest'].includes(key))))
   assert.equal(digest(matchups),pair.matchupDigest);assert.equal(digest(cumulative),pair.cumulativeDigest)
   unique+=r.games
  }
  for(const row of Object.values(matrix.matrix))for(const cell of Object.values(row))directional+=cell.games
  assert.equal(unique,matrix.matchupCount);assert.equal(directional,unique*2);counts.push(unique)
 }
 assert.equal(counts[1]-counts[0],60)
})
test('future active year, corrected scores and genuine zero ties retain rivalry identity and streak behavior',()=>{
 const s=structuredClone(history[2026]);s.season=2030
 const ids=s.seasonTeams.map(t=>t.managerId),[a,b]=ids
 s.completedThroughWeek=2;s.matchups=[{week:1,home:{managerId:a,score:10},away:{managerId:b,score:0}},{week:2,home:{managerId:b,score:0},away:{managerId:a,score:0}},{week:3,home:{managerId:a,score:0},away:{managerId:b,score:0}}]
 const data=()=>embeddedH2HSeasons(buildHistoryScopes({2030:s},{managerIds}))
 const r=getRivalryDetails(data(),a,b)
 assert.equal(r.games,2);assert.equal(r.ties,1);assert.equal(r.longestStreak.length,1);assert.equal(r.currentStreak.length,0);assert.equal(r.matchups[0].season,2030)
 s.matchups[0].home.score=-1
 const corrected=getRivalryDetails(data(),a,b)
 assert.equal(corrected.losses,1);assert.equal(corrected.pointsFor,-1);assert.equal(corrected.longestStreak.managerId,b)
})
