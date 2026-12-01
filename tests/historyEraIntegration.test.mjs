// Fixed Week 10 regression coverage; see canonicalHistory.test.mjs for live-data integration.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {loadWeek10History as loadHistory} from './helpers/historyBaseline.mjs'
import {buildHistoryScopes} from '../src/utils/historyScopes.js'
import {buildEraComparisons} from '../src/utils/eraComparisons.js'
import {buildScoringTrends} from '../src/utils/scoringAnalytics.js'
const history=loadHistory(),managerIds=JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m=>m.id)
const make=(data=history,includeCurrentSeason=true)=>buildHistoryScopes(data,{managerIds,includeCurrentSeason})
const on=make(),off=make(history,false)
const tiny=()=>({season:2030,seasonStatus:'in_progress',completedThroughWeek:1,regularSeasonStartWeek:1,regularSeasonEndWeek:2,regularSeasonWeeks:2,seasonTeams:['max','yaakov','jeremy','yaron'].map(managerId=>({managerId})),standings:[],podium:{champion:{managerId:'max'}},postseasonResults:{verified:true},matchups:[
 {week:1,home:{managerId:'max',score:0},away:{managerId:'yaakov',score:0}},
 {week:1,home:{managerId:'jeremy',score:100},away:{managerId:'yaron',score:80}},
 {week:2,home:{managerId:'max',score:999},away:{managerId:'jeremy',score:999}},
 {week:2,home:{managerId:'yaakov',score:999},away:{managerId:'yaron',score:999}},
]})
test('completed-only eras exactly equal saved fixtures including historical tie omission',()=>{
 const expected=JSON.parse(fs.readFileSync('tests/fixtures/history-baseline.json')).eras
 assert.deepEqual(buildEraComparisons(history,{scopes:off}),expected)
 const current=buildEraComparisons(history,{scopes:on})
 assert.deepEqual(current.slice(0,2),expected.slice(0,2))
 assert.equal(current[0].start,2006);assert.equal(current[0].end,2009);assert.equal(current[1].start,2012);assert.equal(current[1].end,2017)
 assert.ok(current.flatMap(e=>e.scoring).every(s=>![2010,2011].includes(s.year)))
})
test('Modern endpoints and played participation grow while championship denominators and season extremes stay protected',()=>{
 const a=buildEraComparisons(history,{scopes:on})[2],b=buildEraComparisons(history,{scopes:off})[2]
 assert.equal(a.start,2018);assert.equal(a.end,2026);assert.equal(b.end,2025)
 assert.equal(a.seasons,b.seasons+1);assert.equal(a.completedRegularSeasons,b.seasons);assert.equal(a.completedLeagueSeasons,b.seasons)
 const sum=(e,key)=>e.managers.reduce((n,m)=>n+m[key],0)
 assert.equal(sum(a,'games')-sum(b,'games'),120);assert.equal(sum(a,'wins')-sum(b,'wins'),60);assert.equal(sum(a,'seasons')-sum(b,'seasons'),12)
 assert.deepEqual(a.champions,b.champions);assert.equal(a.championCount,b.championCount);assert.equal(a.highest,b.highest);assert.equal(a.lowest,b.lowest)
 assert.equal(a.scoring.at(-1).teamGames,120);assert.equal(a.scoring.at(-1).partialSeason,true)
 assert.equal(a.ppg,Math.round(a.scoring.reduce((n,s)=>n+s.leagueAverage,0)/a.scoring.length*10)/10)
})
test('era averages retain equal-year weighting, distinct from pooled team-game PPG',()=>{
 const data={2025:history[2025],2030:tiny()},scopes=make(data),modern=buildEraComparisons(data,{scopes})[2]
 const rows=buildScoringTrends(data,2018,2030,{scopes}),entries=rows.flatMap(r=>Object.values(r.managers)),points=entries.reduce((n,e)=>n+e.points,0),games=entries.reduce((n,e)=>n+e.games,0)
 const equal=rows.reduce((n,r)=>n+r.leagueAverage,0)/rows.length
 assert.equal(modern.ppg,Math.round(equal*10)/10);assert.notEqual(modern.ppg,Math.round(points/games*10)/10)
 assert.equal(modern.end,2030);assert.equal(modern.seasons,2);assert.deepEqual(modern.scoring.map(s=>s.year),[2025,2030])
})
test('nonlegacy zero ties earn half-win credits, cannot earn titles, and corrected scores recompute without mutation',()=>{
 const data={2030:tiny()},before=structuredClone(data),s=make(data),modern=buildEraComparisons(data,{scopes:s})[2]
 assert.equal(modern.managers.find(m=>m.id==='max').games,1);assert.equal(modern.managers.find(m=>m.id==='max').wins,.5);assert.equal(modern.managers.find(m=>m.id==='max').pct,50)
 assert.equal(modern.managers.find(m=>m.id==='yaakov').pct,50);assert.equal(modern.championCount,0);assert.equal(modern.highest,null)
 assert.deepEqual(data,before)
 data[2030].matchups[0].home.score=20
 const corrected=buildEraComparisons(data,{scopes:make(data)})[2]
 assert.equal(corrected.managers.find(m=>m.id==='max').pct,100);assert.equal(corrected.managers.find(m=>m.id==='yaakov').pct,0);assert.equal(corrected.scoring[0].leagueAverage,50)
 assert.equal(modern.managers.find(m=>m.id==='max').pct,50)
})
test('regular-season completion unlocks season extrema independently of finalized/verified championship eligibility',()=>{
 const data={2030:tiny()},season=data[2030];season.completedThroughWeek=2
 let result=buildEraComparisons(data,{scopes:make(data)})[2];assert.equal(result.highest,null);assert.equal(result.championCount,0)
 season.lifecycle={phase:'postseason_pending',regularSeasonComplete:true,leagueSeasonComplete:false}
 result=buildEraComparisons(data,{scopes:make(data)})[2]
 assert.equal(result.completedRegularSeasons,1);assert.equal(result.completedLeagueSeasons,0);assert.equal(result.highest,549.5);assert.equal(result.championCount,0)
 assert.equal(buildEraComparisons(data,{scopes:make(data,false)})[2].seasons,0)
 season.lifecycle={phase:'finalized',regularSeasonComplete:true,leagueSeasonComplete:true};season.seasonStatus='complete'
 result=buildEraComparisons(data,{scopes:make(data,false)})[2];assert.equal(result.championCount,1);assert.equal(result.completedLeagueSeasons,1)
 season.postseasonResults.verified=false
 assert.equal(buildEraComparisons(data,{scopes:make(data)})[2].championCount,0)
})
