import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {loadHistory} from './helpers/historyBaseline.mjs'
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
