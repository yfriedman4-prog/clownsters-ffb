// Fixed Week 10 regression coverage; see canonicalHistory.test.mjs for live-data integration.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {loadWeek10History as loadHistory} from './helpers/historyBaseline.mjs'
import {buildHistoryScopes} from '../src/utils/historyScopes.js'
import {buildRecordBook} from '../src/utils/recordAnalytics.js'
import {aggregateHistory} from '../src/utils/historyAnalytics.js'
import {getManagerProfile} from '../src/utils/managerAnalytics.js'
const history=loadHistory(),managerIds=JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m=>m.id)
const scope=(includeCurrentSeason=true,data=history)=>buildHistoryScopes(data,{managerIds,includeCurrentSeason})
const book=s=>buildRecordBook(history,{scopes:s}),on=scope(),off=scope(false)
test('record scope-off exactly reproduces every historical record and leaderboard',()=>{
 const expected=JSON.parse(fs.readFileSync('tests/fixtures/history-baseline.json')).recordBook
 assert.deepEqual(book(off),expected)
})
test('active records count only completed games; career values match Overview and Manager Profiles',()=>{
 const current=book(on),old=book(off)
 assert.equal(current.metadata.gameRows-old.metadata.gameRows,120)
 assert.equal(current.metadata.seasonRows,old.metadata.seasonRows)
 const managers=aggregateHistory(history,2006,2026,{scopes:on}).managers
 for(const rows of Object.values(current.leaderboards.career))for(const row of rows){
  const m=managers.find(m=>m.managerId===row.managerId),p=getManagerProfile(history,row.managerId,{scopes:on}).career
  for(const key of ['wins','losses','ties','games','pointsFor','pointsAgainst','pointsPerGame','winPercentage','championships','podiums','playoffAppearances']){assert.equal(row[key],m[key]);assert.equal(row[key],p[key])}
 }
 assert.deepEqual(current.season,old.season);assert.deepEqual(current.leaderboards.season,old.leaderboards.season)
 for(const key of ['championships','podiums','playoffAppearances']){
  assert.deepEqual(current.leaderboards.career[key].map(r=>[r.managerId,r[key]]),old.leaderboards.career[key].map(r=>[r.managerId,r[key]]))
 }
})
test('unfinished participation cannot satisfy three completed-season career rate threshold',()=>{
 const data={2024:history[2024],2025:history[2025],2026:history[2026]}
 const result=book(scope(true,data))
 assert.equal(result.leaderboards.career.winPercentage.length,0)
 assert.equal(result.leaderboards.career.pointsPerGame.length,0)
 assert.equal(result.metadata.careerRateMinimumSeasons,3)
})
test('game records admit completed zero ties, exclude placeholders and unknown postseason; corrections flow without mutation',()=>{
 const data={2030:structuredClone(history[2026])},s=data[2030];s.season=2030;s.completedThroughWeek=1
 const [a,b]=s.seasonTeams
 s.matchups=[{week:1,home:{...a,score:0},away:{...b,score:0}},{week:2,home:{...a,score:999},away:{...b,score:998}},{week:15,status:'completed',home:{...a,score:9999},away:{...b,score:0}}]
 const before=structuredClone(data),result=book(scope(true,data))
 assert.equal(result.metadata.gameRows,2);assert.equal(result.game.lowestScore[0].score,0);assert.equal(result.game.closestVictory.length,0)
 assert.deepEqual(data,before)
 s.matchups[0].home.score=250
 const corrected=book(scope(true,data));assert.equal(corrected.game.highestScore[0].score,250);assert.equal(corrected.game.largestVictory[0].margin,250);assert.equal(corrected.game.highestScore[0].season,2030)
 assert.equal(corrected.season.wins.length,0);assert.equal(corrected.career.championships[0].championships,0)
})

test('ten fully observed active weeks award shared weekly highs; season award records stay frozen',async()=>{
 const {buildWeeklyHighScoreRows}=await import('../src/utils/recordAnalytics.js')
 const awards=buildWeeklyHighScoreRows(history,{scopes:on}),old=buildWeeklyHighScoreRows(history,{scopes:off})
 const active=on.fullyObservedRegularSeasonWeeks.filter(w=>w.season===2026)
 assert.equal(active.length,10)
 let expected=0
 const deltas=new Map()
 for(const w of active){const teams=w.matchups.flatMap(g=>[g.home,g.away]),high=Math.max(...teams.map(t=>t.score));for(const t of teams.filter(t=>t.score===high)){expected++;deltas.set(t.managerId,(deltas.get(t.managerId)??0)+1)}}
 assert.equal([...awards.careerCounts.values()].reduce((a,b)=>a+b,0)-[...old.careerCounts.values()].reduce((a,b)=>a+b,0),expected)
 for(const [id,n] of deltas)assert.equal(awards.careerCounts.get(id)-(old.careerCounts.get(id)??0),n)
 assert.deepEqual(book(on).season.weeklyHighScores,book(off).season.weeklyHighScores)
 assert.deepEqual(book(on).leaderboards.season.weeklyHighScores,book(off).leaderboards.season.weeklyHighScores)
 const partial=structuredClone(history);partial[2026].matchups.splice(54,1)
 const sc=scope(true,partial),incomplete=buildWeeklyHighScoreRows(partial,{scopes:sc})
 assert.equal(sc.fullyObservedRegularSeasonWeeks.filter(w=>w.season===2026).length,9)
 assert.equal([...incomplete.seasonCounts.values()].filter(r=>r.season===2026).reduce((n,r)=>n+r.weeklyHighScores,0),expected-1)
 // A correction to a complete week recomputes its winner, with no cache or stale awards.
 const corrected=structuredClone(history),g=corrected[2026].matchups[0],id=g.home.managerId
 const before=awards.careerCounts.get(id)??0;g.home.score=1000
 const after=buildWeeklyHighScoreRows(corrected,{scopes:scope(true,corrected)})
 const originalWeek=active[0].matchups.flatMap(g=>[g.home,g.away]),wasHigh=originalWeek.find(t=>t.managerId===id).score===Math.max(...originalWeek.map(t=>t.score))
 assert.equal(after.careerCounts.get(id),before+Number(!wasHigh))
})

test('fully observed future active weeks share tied awards; incomplete and future weeks cannot award',async()=>{
 const {buildWeeklyHighScoreRows}=await import('../src/utils/recordAnalytics.js')
 const s=structuredClone(history[2026]);s.season=2030;s.completedThroughWeek=1
 const ids=s.seasonTeams.map(t=>t.managerId)
 s.matchups=ids.filter((_,i)=>i%2===0).map((id,i)=>({week:1,home:{managerId:id,score:i===0?200:100},away:{managerId:ids[i*2+1],score:i===0?200:90}}))
 s.matchups.push({week:2,home:{managerId:ids[0],score:999},away:{managerId:ids[1],score:999}})
 const data={2030:s},awards=buildWeeklyHighScoreRows(data,{scopes:scope(true,data)})
 assert.equal(awards.careerCounts.get(ids[0]),1);assert.equal(awards.careerCounts.get(ids[1]),1);assert.equal(awards.careerCounts.size,2)
 s.matchups.splice(1,1)
 assert.equal(buildWeeklyHighScoreRows(data,{scopes:scope(true,data)}).careerCounts.size,0)
})

test('regular-season-complete/postseason-pending enables season records but cannot award podiums or infer playoffs',()=>{
 const ids=['max','yaakov','jeremy','yaron']
 const s={season:2030,seasonStatus:'in_progress',completedThroughWeek:2,regularSeasonStartWeek:1,regularSeasonEndWeek:2,regularSeasonWeeks:2,seasonTeams:ids.map(managerId=>({managerId})),standings:[],podium:{champion:{managerId:'max'},runnerUp:{managerId:'yaakov'},thirdPlace:{managerId:'jeremy'}},postseasonResults:{verified:true},lifecycle:{phase:'postseason_pending',regularSeasonComplete:true,leagueSeasonComplete:false},matchups:[]}
 for(const week of [1,2])for(const [a,b]of [[0,1],[2,3]])s.matchups.push({week,home:{managerId:ids[a],score:100},away:{managerId:ids[b],score:90}})
 const data={2030:s},result=book(scope(true,data))
 assert.equal(result.metadata.seasonRows,4);assert.equal(result.season.pointsFor[0].pointsFor,200)
 assert.ok(result.career.championships.every(r=>r.championships===0));assert.ok(result.career.podiums.every(r=>r.podiums===0));assert.ok(result.career.playoffAppearances.every(r=>r.playoffAppearances===0))
 assert.ok(result.career.wins.every(r=>r.completedSeasons===0))
 assert.equal(book(scope(false,data)).metadata.seasonRows,0)
 s.playoffQualification={max:{status:'qualified',verified:true}}
 assert.equal(book(scope(true,data)).career.playoffAppearances[0].playoffAppearances,1)
 s.lifecycle={phase:'finalized',regularSeasonComplete:true,leagueSeasonComplete:true};s.seasonStatus='complete'
 const final=book(scope(false,data));assert.equal(final.metadata.seasonRows,4);assert.equal(final.career.championships[0].championships,1);assert.equal(final.career.podiums[0].podiums,1)
 s.postseasonResults.verified=false
 assert.ok(book(scope(true,data)).career.podiums.every(r=>r.podiums===0))
})

test('record era ranges preserve historical windows and never leak active observations',()=>{
 for(const [startSeason,endSeason]of [[2006,2009],[2012,2017],[2018,2025],[2026,2026]]){
  const selected=Object.fromEntries(Object.entries(history).filter(([y])=>+y>=startSeason&&+y<=endSeason&&+y!==2026))
  assert.deepEqual(buildRecordBook(history,{scopes:off,startSeason,endSeason}),buildRecordBook(selected))
 }
 const active=buildRecordBook(history,{scopes:on,startSeason:2026,endSeason:2026})
 assert.equal(active.metadata.gameRows,120);assert.equal(active.metadata.seasonRows,0)
 assert.equal(active.leaderboards.career.pointsPerGame.length,0)
 assert.ok(active.career.wins.every(r=>r.games===10))
})
