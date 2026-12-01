// Fixed Week 10 regression coverage; see canonicalHistory.test.mjs for live-data integration.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {loadWeek10History as loadHistory} from './helpers/historyBaseline.mjs'
import {buildHistoryScopes} from '../src/utils/historyScopes.js'
import {buildScoringTrends,buildScoringDistributions,buildScoringHeatmap,buildTopScoringSeasons,scoringSeasonStatus} from '../src/utils/scoringAnalytics.js'
const history=loadHistory(),managerIds=JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m=>m.id)
const make=(data=history,includeCurrentSeason=true)=>buildHistoryScopes(data,{managerIds,includeCurrentSeason})
const on=make(),off=make(history,false)
const tiny=()=>({season:2030,seasonStatus:'in_progress',completedThroughWeek:1,regularSeasonStartWeek:1,regularSeasonEndWeek:2,regularSeasonWeeks:2,seasonTeams:['max','yaakov','jeremy','yaron'].map(managerId=>({managerId})),standings:[],podium:null,matchups:[
 {week:1,home:{managerId:'max',score:0},away:{managerId:'yaakov',score:0}},
 {week:1,home:{managerId:'jeremy',score:100},away:{managerId:'yaron',score:80}},
 {week:2,home:{managerId:'max',score:999},away:{managerId:'jeremy',score:999}},
 {week:2,home:{managerId:'yaakov',score:999},away:{managerId:'yaron',score:999}},
]})
const pool=rows=>{const entries=rows.flatMap(r=>Object.values(r.managers));const points=entries.reduce((n,r)=>n+r.points,0),games=entries.reduce((n,r)=>n+r.games,0);return{points,games,ppg:points/games}}
test('scoring scope-off trends, distributions, heatmap and top seasons exactly match historical fixtures',()=>{
 const expected=JSON.parse(fs.readFileSync('tests/fixtures/history-baseline.json')).scoring
 assert.deepEqual(buildScoringTrends(history,2006,2026,{scopes:off}),expected.trends)
 assert.deepEqual(buildScoringDistributions(history,2006,2026,'all',{scopes:off}),expected.distributions)
 assert.deepEqual(buildScoringHeatmap(history,2006,2026,{scopes:off}),expected.heatmap)
 assert.deepEqual(buildTopScoringSeasons(history,2006,2026,{scopes:off}),expected.topSeasons)
})
test('active scoring reconciles team-game denominators, pooled PPG and future exclusion',()=>{
 const rows=buildScoringTrends(history,2006,2026,{scopes:on}),active=rows.at(-1)
 assert.equal(active.season,2026);assert.equal(active.physicalMatchups,60);assert.equal(active.teamGames,120);assert.equal(active.completedWeeks,10)
 assert.ok(Math.abs(active.leagueAverage-132.1915)<1e-9);assert.equal(active.leagueAverage.toFixed(2),'132.19')
 assert.equal(active.managers.yaakov.games,10);assert.equal(active.managers.yaakov.ppg,144.43)
 const total=pool(rows),old=pool(buildScoringTrends(history,2006,2026,{scopes:off}))
 assert.equal(total.games-old.games,120);assert.ok(Math.abs(total.points-old.points-15862.98)<1e-7)
 assert.ok(Math.abs(total.ppg-(old.points+15862.98)/(old.games+120))<1e-9)
 assert.equal(on.unplayedMatchups.length,24)
 assert.equal(scoringSeasonStatus(active),'2026 · In progress · Through Week 10')
 assert.deepEqual(rows.slice(0,-1),buildScoringTrends(history,2006,2026,{scopes:off}))
})
test('active distribution and heatmap use actual scores and canonical participation',()=>{
 const d=buildScoringDistributions(history,2026,2026,'all',{scopes:on})[0]
 const scores=on.completedRegularSeasonMatchups.filter(g=>g.season===2026).flatMap(g=>[g.home.score,g.away.score]).sort((a,b)=>a-b)
 assert.equal(d.count,120);assert.equal(d.min,scores[0]);assert.equal(d.max,scores.at(-1));assert.equal(d.median,(scores[59]+scores[60])/2)
 assert.equal(buildScoringDistributions(history,2026,2026,'yaakov',{scopes:on})[0].count,10)
 const h=buildScoringHeatmap(history,2026,2026,{scopes:on})[0]
 assert.equal(Object.keys(h.managers).length,12);assert.equal(h.teamNames.yaakov,'Couchpotatoes');assert.equal(h.partialSeason,true)
 assert.deepEqual(buildScoringHeatmap(history,2026,2026,{scopes:off}),[])
})
test('future synthetic season keeps completed zero ties, withholds incomplete weekly evidence and recomputes corrections without mutation',()=>{
 const s=tiny(),data={2030:s},before=structuredClone(data),scopes=make(data)
 const row=buildScoringTrends(data,2030,2030,{scopes})[0]
 assert.equal(row.teamGames,4);assert.equal(row.physicalMatchups,2);assert.equal(row.completedWeeks,1);assert.equal(row.leagueAverage,45)
 assert.equal(row.managers.max.ppg,0);assert.equal(buildScoringDistributions(data,2030,2030,'all',{scopes})[0].min,0)
 assert.equal(scoringSeasonStatus(row),'2030 · In progress · Through Week 1');assert.deepEqual(data,before)
 s.matchups.splice(1,1)
 const partial=buildScoringTrends(data,2030,2030,{scopes:make(data)})[0]
 assert.equal(partial.teamGames,2);assert.equal(partial.completedWeeks,0);assert.equal(partial.leagueAverage,0);assert.equal(partial.managers.max.relative,null)
 s.matchups[0].home.score=20
 const corrected=buildScoringTrends(data,2030,2030,{scopes:make(data)})[0]
 assert.equal(corrected.leagueAverage,10);assert.equal(corrected.managers.max.ppg,20);assert.equal(row.managers.max.ppg,0)
})

test('completed-season scoring leaders remain exact while active trends grow; a final-week cutoff alone is insufficient',()=>{
 const old=buildTopScoringSeasons(history,2006,2026,{scopes:off}),current=buildTopScoringSeasons(history,2006,2026,{scopes:on})
 assert.deepEqual(current,old)
 for(const field of ['ppg','points','relative'])assert.deepEqual([...current].sort((a,b)=>b[field]-a[field]),[...old].sort((a,b)=>b[field]-a[field]))
 const s=tiny();s.completedThroughWeek=2
 const data={2030:s}
 assert.equal(buildScoringTrends(data,2030,2030,{scopes:make(data)})[0].teamGames,8)
 assert.deepEqual(buildTopScoringSeasons(data,2030,2030,{scopes:make(data)}),[])
})
test('verified regular-season completion admits scoring seasons before postseason finalization, with no projection',()=>{
 const s=tiny();s.completedThroughWeek=2;s.lifecycle={phase:'postseason_pending',regularSeasonComplete:true,leagueSeasonComplete:false}
 const data={2030:s},scopes=make(data),rows=buildTopScoringSeasons(data,2030,2030,{scopes})
 assert.equal(rows.length,4);assert.ok(rows.every(r=>r.games===2));assert.equal(rows.find(r=>r.managerId==='max').points,999)
 assert.equal(buildScoringTrends(data,2030,2030,{scopes})[0].partialSeason,false)
 assert.deepEqual(buildTopScoringSeasons(data,2030,2030,{scopes:make(data,false)}),[])
 s.seasonStatus='complete';s.lifecycle={phase:'finalized',regularSeasonComplete:true,leagueSeasonComplete:true}
 assert.equal(buildTopScoringSeasons(data,2030,2030,{scopes:make(data,false)}).length,4)
})

test('an active season with zero completed games contributes no trend, distribution or heatmap observation',()=>{
 const s=tiny();s.completedThroughWeek=0
 const data={2030:s},scopes=make(data)
 assert.equal(scopes.completedRegularSeasonMatchups.length,0)
 assert.deepEqual(buildScoringTrends(data,2030,2030,{scopes}),[])
 assert.deepEqual(buildScoringDistributions(data,2030,2030,'all',{scopes}),[])
 assert.deepEqual(buildScoringHeatmap(data,2030,2030,{scopes}),[])
 assert.deepEqual(buildTopScoringSeasons(data,2030,2030,{scopes}),[])
})
