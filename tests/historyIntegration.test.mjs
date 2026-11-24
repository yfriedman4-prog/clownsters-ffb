import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {loadHistory} from './helpers/historyBaseline.mjs'
import {buildHistoryScopes} from '../src/utils/historyScopes.js'
import {aggregateHistory} from '../src/utils/historyAnalytics.js'
import {playedSeasonRows,embeddedH2HSeasons} from '../src/utils/historyIntegration.js'
import {resolveHistoryTimeframe} from '../src/utils/historyTimeframes.js'
import {buildHeadToHeadMatrix} from '../src/utils/headToHeadAnalytics.js'
const history=loadHistory(),managerIds=JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m=>m.id)
const make=includeCurrentSeason=>buildHistoryScopes(history,{managerIds,includeCurrentSeason}),on=make(true),off=make(false)
test('Overview toggle-off is exactly legacy completed-only aggregate; active increments reconcile',()=>{
 const baseline=aggregateHistory(off.completedLeagueSeasons,2006,2026)
 assert.deepEqual(aggregateHistory(history,2006,2026,{scopes:off}),baseline)
 const current=aggregateHistory(history,2006,2026,{scopes:on})
 const sum=(rows,key)=>rows.reduce((n,t)=>n+t[key],0)
 for(const [key,delta]of [['games',120],['wins',60],['losses',60],['ties',0],['pointsFor',15862.98],['pointsAgainst',15862.98]])assert.ok(Math.abs(sum(current.managers,key)-sum(baseline.managers,key)-delta)<1e-6)
 assert.equal(current.seasonCount,19);assert.equal(current.completedSeasonCount,18)
 for(const m of current.managers){const b=baseline.managers.find(t=>t.managerId===m.managerId);for(const key of ['championships','podiums','playoffAppearances','playoffPercentage'])assert.equal(m[key],b[key]);assert.equal(m.completedSeasons,b.seasons);assert.equal(m.pointsPerGame,+(m.pointsFor/m.games).toFixed(1))}
})
test('active season rows use played games and correct precision without inferred qualification',()=>{
 const rows=playedSeasonRows(on,2026),t=rows.find(t=>t.managerId==='yaakov')
 assert.equal(t.wins,9);assert.equal(t.losses,1);assert.equal(t.ties,0);assert.equal(t.games,10);assert.equal(t.pointsFor,1444.3);assert.equal(t.pointsPerGame,144.43);assert.equal(t.winPercentage,90);assert.equal(t.madePlayoffs,null);assert.equal(t.finish,null)
 assert.equal(t.qualification,'unknown');assert.equal(t.teamName,'Couchpotatoes')
 assert.equal(playedSeasonRows(off,2026).length,0)
})
test('dynamic presets and explicit active-only ranges survive inclusion changes without widening',()=>{
 assert.equal(resolveHistoryTimeframe(on).end,2026);assert.equal(resolveHistoryTimeframe(off).end,2025)
 assert.equal(resolveHistoryTimeframe(on,{era:'modern'}).end,2026)
 const range={era:'custom',start:2026,end:2026}
 assert.deepEqual(resolveHistoryTimeframe(off,range).years,[]);assert.equal(resolveHistoryTimeframe(off,range).start,2026)
 assert.deepEqual(resolveHistoryTimeframe(on,range).years,[2026])
 const stats=aggregateHistory(history,2026,2026,{scopes:on});assert.equal(stats.leaders.championships.length,0);assert.equal(stats.leaders.podiums.length,0);assert.equal(stats.leaders.winPercentage.length,0)
 assert.deepEqual(resolveHistoryTimeframe(on,{era:'high-school'}).years,[2006,2007,2008,2009])
})
test('embedded H2H maps exactly match completed-only and active-inclusive historical baselines',()=>{
 const allMatrix=buildHeadToHeadMatrix(history),completed=buildHeadToHeadMatrix(off.completedLeagueSeasons)
 assert.deepEqual(buildHeadToHeadMatrix(embeddedH2HSeasons(on)),allMatrix)
 assert.deepEqual(buildHeadToHeadMatrix(embeddedH2HSeasons(off)),completed)
})
test('season view is provisional, derived and future-free; legacy season views remain untouched',async()=>{
 const {integratedSeason}=await import('../src/utils/historyIntegration.js')
 const active=integratedSeason(on,2026)
 assert.equal(active.matchups.length,60);assert.equal(active.podium,null);assert.equal(active.integration.regularSeasonComplete,false)
 assert.equal(active.standings.reduce((n,t)=>n+t.games,0),120)
 assert.deepEqual(active.standings.map(t=>[t.managerId,t.wins,t.losses,t.pointsFor,t.pointsAgainst]),playedSeasonRows(on,2026).map(t=>[t.managerId,t.wins,t.losses,t.pointsFor,t.pointsAgainst]))
 assert.deepEqual(integratedSeason(off,2025),history[2025]);assert.equal(integratedSeason(off,2026),null)
})
