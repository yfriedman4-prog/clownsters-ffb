import test from 'node:test'
import assert from 'node:assert/strict'
import {buildHistoryScopes} from '../src/utils/historyScopes.js'
import {embeddedH2HSeasons} from '../src/utils/historyIntegration.js'
import {buildHeadToHeadMatrix} from '../src/utils/headToHeadAnalytics.js'
import {buildScoringTrends} from '../src/utils/scoringAnalytics.js'
import {buildWeeklyHighScoreRows} from '../src/utils/recordAnalytics.js'
import {initialized,refresh,completedRegular,finalized,fixtureManagers as managerIds} from './helpers/lifecycleFixtures.mjs'
const scope=(s,includeCurrentSeason=true)=>buildHistoryScopes({[s.season]:s},{managerIds,includeCurrentSeason})
test('v2 zero games, partial individual results and complete noncontiguous weeks have separate eligibility',()=>{
 const s=initialized();assert.equal(scope(s).completedRegularSeasonMatchups.length,0)
 s.matchups[2].status='completed';s.matchups[2].home.score=s.matchups[2].away.score=0;refresh(s)
 let sc=scope(s);assert.equal(sc.activeSeason.completedThroughWeek,0);assert.equal(sc.completedRegularSeasonMatchups.length,1);assert.equal(sc.fullyObservedRegularSeasonWeeks.length,0)
 assert.equal(buildHeadToHeadMatrix(embeddedH2HSeasons(sc)).matchupCount,1);assert.equal(buildScoringTrends({2027:s},2027,2027,{scopes:sc})[0].teamGames,2)
 assert.equal(buildWeeklyHighScoreRows({2027:s},{scopes:sc}).careerCounts.size,0)
 s.matchups[3].status='completed';s.matchups[3].home.score=110;s.matchups[3].away.score=10;refresh(s);sc=scope(s)
 assert.equal(sc.activeSeason.completedThroughWeek,0);assert.deepEqual(sc.completionBySeason[2027].fullyObservedWeeks,[2]);assert.equal(sc.fullyObservedRegularSeasonWeeks.length,1)
 assert.equal(scope(s,false).completedRegularSeasonMatchups.length,0)
})
test('v2 missing expected schedule, duplicate IDs and multiple active seasons fail; offseason is valid',()=>{
 const s=initialized();s.matchups.pop();assert.throws(()=>scope(s),/assertion|missing/)
 const a=initialized(),b=initialized();b.season=2030;b.matchups.forEach(g=>g.id=g.id.replace('2027:','2030:'));refresh(b)
 assert.throws(()=>buildHistoryScopes([a,b],{managerIds}),/multiple active/)
 assert.equal(scope(finalized()).activeSeason,null)
})
test('v2 regular certification is independent from finalization and exact-tie seeding',()=>{
 const s=completedRegular(),sc=scope(s);assert.ok(sc.completedRegularSeasons[2027]);assert.equal(sc.completedLeagueSeasons[2027],undefined)
 assert.equal(sc.completedRegularSeasonMatchups.length,4);assert.equal(sc.unplayedMatchups.length,0)
})
