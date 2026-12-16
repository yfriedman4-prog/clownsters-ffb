import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {loadHistory} from './helpers/historyBaseline.mjs'
import {observations} from './helpers/canonicalObservations.mjs'
import {buildHistoryScopes} from '../src/utils/historyScopes.js'
import {playedSeasonRows,embeddedH2HSeasons} from '../src/utils/historyIntegration.js'
import {aggregateHistory} from '../src/utils/historyAnalytics.js'
import {getManagerProfile} from '../src/utils/managerAnalytics.js'
import {buildRecordBook,buildWeeklyHighScoreRows} from '../src/utils/recordAnalytics.js'
import {buildScoringTrends,buildScoringDistributions,buildTopScoringSeasons} from '../src/utils/scoringAnalytics.js'
import {buildHeadToHeadMatrix,getRivalryDetails} from '../src/utils/headToHeadAnalytics.js'
import {buildEraComparisons} from '../src/utils/eraComparisons.js'
const history=loadHistory(),ids=JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m=>m.id),season=history[2026],expected=observations(season)
const on=buildHistoryScopes(history,{managerIds:ids}),off=buildHistoryScopes(history,{managerIds:ids,includeCurrentSeason:false})
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`)
test('canonical completed observations reconcile independently; future fixtures and achievements excluded',()=>{
 assert.equal(on.completedRegularSeasonMatchups.length-off.completedRegularSeasonMatchups.length,expected.games.length)
 assert.equal(on.unplayedMatchups.filter(g=>g.season===2026).length,expected.remaining)
 assert.equal(on.fullyObservedRegularSeasonWeeks.filter(w=>w.season===2026).length,season.completedThroughWeek)
 for(const row of playedSeasonRows(on,2026)){const raw=expected.rows.find(r=>r.managerId===row.managerId);for(const k of ['wins','losses','ties','games','pointsFor','pointsAgainst'])assert.equal(row[k],raw[k]);assert.equal(row.pointsPerGame,+(raw.pointsFor/raw.games).toFixed(2));assert.equal(row.madePlayoffs,null);assert.equal(row.finish,null)}
})
test('canonical career increments and protected achievements reconcile for every manager',()=>{
 const a=aggregateHistory(history,2006,2026,{scopes:on}),b=aggregateHistory(history,2006,2026,{scopes:off})
 for(const raw of expected.rows){const current=a.managers.find(r=>r.managerId===raw.managerId),old=b.managers.find(r=>r.managerId===raw.managerId);for(const k of ['wins','losses','ties','games','pointsFor','pointsAgainst'])close(current[k]-old[k],raw[k]);for(const k of ['championships','podiums','playoffAppearances','completedSeasons'])assert.equal(current[k],k==='completedSeasons'?old.seasons:old[k]);const profile=getManagerProfile(history,raw.managerId,{scopes:on});assert.equal(profile.seasons.find(r=>r.season===2026).games,raw.games);close(profile.career.pointsFor,current.pointsFor)}
})
test('canonical H2H matrix and all active rivalry records use raw meetings once',()=>{
 const matrix=buildHeadToHeadMatrix(embeddedH2HSeasons(on)),old=buildHeadToHeadMatrix(embeddedH2HSeasons(off));assert.equal(matrix.matchupCount-old.matchupCount,expected.games.length)
 let directional=0;for(const row of Object.values(matrix.matrix))for(const cell of Object.values(row))directional+=cell.games;assert.equal(directional,2*matrix.matchupCount)
 for(const g of expected.games){const a=g.home.managerId,b=g.away.managerId,raw=expected.games.filter(x=>[x.home.managerId,x.away.managerId].includes(a)&&[x.home.managerId,x.away.managerId].includes(b)),r=getRivalryDetails(embeddedH2HSeasons(on),a,b),prior=getRivalryDetails(embeddedH2HSeasons(off),a,b);assert.equal(r.games-prior.games,raw.length);close(r.pointsFor-prior.pointsFor,raw.reduce((n,x)=>n+(x.home.managerId===a?x.home.score:x.away.score),0))}
})
test('canonical records and weekly awards use observed games, including certified regular-season records',()=>{
 const a=buildRecordBook(history,{scopes:on}),b=buildRecordBook(history,{scopes:off});assert.equal(a.metadata.gameRows-b.metadata.gameRows,expected.teamGames);assert.equal(a.metadata.seasonRows-b.metadata.seasonRows,expected.rows.length)
 const actual=buildWeeklyHighScoreRows(history,{scopes:on}).seasonCounts,counts=new Map();for(let week=1;week<=season.completedThroughWeek;week++){const scores=expected.games.filter(g=>g.week===week).flatMap(g=>[g.home,g.away]);const max=Math.max(...scores.map(t=>t.score));for(const t of scores.filter(t=>t.score===max))counts.set(t.managerId,(counts.get(t.managerId)??0)+1)}for(const id of ids)assert.equal(actual.get(`2026:${id}`)?.weeklyHighScores??0,counts.get(id)??0)
})
test('canonical scoring pools and era means use independent denominators; only certified seasons enter scoring leaders',()=>{
 const row=buildScoringTrends(history,2026,2026,{scopes:on})[0];assert.equal(row.teamGames,expected.teamGames);close(row.leagueAverage,expected.ppg);for(const raw of expected.rows){assert.equal(row.managers[raw.managerId].games,raw.games);close(row.managers[raw.managerId].ppg,raw.pointsFor/raw.games)}assert.equal(buildScoringDistributions(history,2026,2026,'all',{scopes:on})[0].count,expected.teamGames);const top=buildTopScoringSeasons(history,2006,2026,{scopes:on});assert.equal(top.filter(t=>t.season===2026).length,12);assert.deepEqual(top.filter(t=>t.season!==2026),buildTopScoringSeasons(history,2006,2026,{scopes:off}));const modern=buildEraComparisons(history,{scopes:on}).find(e=>e.id==='modern');const annual=Object.values(history).filter(s=>s.season>=2018).map(s=>observations({...s,completedThroughWeek:s.completedThroughWeek??s.regularSeasonEndWeek}).ppg);assert.equal(modern.ppg,+(annual.reduce((a,b)=>a+b,0)/annual.length).toFixed(1))
})
