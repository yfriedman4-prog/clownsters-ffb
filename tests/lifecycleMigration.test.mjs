import {observations} from './helpers/canonicalObservations.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {loadHistory} from './helpers/historyBaseline.mjs'
import {migrationCandidate} from '../scripts/history/migrate-season.mjs'
import {prepareImport} from '../scripts/history/import-transaction.mjs'
import {buildHistoryScopes} from '../src/utils/historyScopes.js'
import {aggregateHistory} from '../src/utils/historyAnalytics.js'
import {getManagerProfile} from '../src/utils/managerAnalytics.js'
import {buildRecordBook} from '../src/utils/recordAnalytics.js'
import {buildScoringTrends,buildScoringDistributions,buildScoringHeatmap,buildTopScoringSeasons} from '../src/utils/scoringAnalytics.js'
import {buildEraComparisons} from '../src/utils/eraComparisons.js'
import {embeddedH2HSeasons} from '../src/utils/historyIntegration.js'
import {buildHeadToHeadMatrix,getRivalryDetails} from '../src/utils/headToHeadAnalytics.js'
import {currentSeasonCompatibility} from '../src/utils/currentSeasonAdapter.js'
const history=loadHistory(),managerIds=JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m=>m.id)
test('canonical migration is dry-run only and preserves every eligible analytics family and supported solver input',()=>{
 const expected=observations(history[2026]);const original=fs.readFileSync('src/data/history/seasons/2026.json','utf8'),candidate=migrationCandidate(),plan=prepareImport(process.cwd(),candidate,{operation:'migrate'}),future={...history,2026:candidate}
 assert.equal(plan.corrections.length,0);assert.equal(plan.report.scheduledRegularMatchups,84);assert.equal(plan.report.completedRegularMatchups,expected.games.length);assert.equal(plan.report.unplayedRegularFixtures,expected.remaining);assert.equal(plan.report.pointsFor,expected.pf);assert.equal(plan.report.pooledPPG,expected.ppg)
 for(const includeCurrentSeason of[true,false]){
  const before=buildHistoryScopes(history,{managerIds,includeCurrentSeason}),after=buildHistoryScopes(future,{managerIds,includeCurrentSeason})
  const a=aggregateHistory(history,2006,2026,{scopes:before}),b=aggregateHistory(future,2006,2026,{scopes:after});for(const key of['managers','leaders','seasonCount','completedSeasonCount','minimumWinPctSeasons'])assert.deepEqual(b[key],a[key])
  for(const id of managerIds)assert.deepEqual(getManagerProfile(future,id,{scopes:after}),getManagerProfile(history,id,{scopes:before}))
  assert.deepEqual(buildRecordBook(future,{scopes:after}),buildRecordBook(history,{scopes:before}))
  for(const fn of[buildScoringTrends,buildScoringHeatmap,buildTopScoringSeasons])assert.deepEqual(fn(future,2006,2026,{scopes:after}),fn(history,2006,2026,{scopes:before}))
  assert.deepEqual(buildScoringDistributions(future,2006,2026,'all',{scopes:after}),buildScoringDistributions(history,2006,2026,'all',{scopes:before}));assert.deepEqual(buildEraComparisons(future,{scopes:after}),buildEraComparisons(history,{scopes:before}))
  const first=embeddedH2HSeasons(before),second=embeddedH2HSeasons(after);assert.deepEqual(buildHeadToHeadMatrix(second),buildHeadToHeadMatrix(first))
  for(let i=0;i<managerIds.length;i++)for(let j=i+1;j<managerIds.length;j++)assert.deepEqual(getRivalryDetails(second,managerIds[i],managerIds[j]),getRivalryDetails(first,managerIds[i],managerIds[j]))
 }
 const current=currentSeasonCompatibility(future,managerIds);assert.equal(current.supported,true);assert.equal(current.playoffReason,null)
 assert.equal(fs.readFileSync('src/data/history/seasons/2026.json','utf8'),original)
})
