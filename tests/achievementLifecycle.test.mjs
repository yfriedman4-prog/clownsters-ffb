import test from 'node:test'
import assert from 'node:assert/strict'
import {buildHistoryScopes,eligibleForPostseasonAchievement} from '../src/utils/historyScopes.js'
import {getManagerProfile} from '../src/utils/managerAnalytics.js'
import {aggregateHistory} from '../src/utils/historyAnalytics.js'
import {buildRecordBook} from '../src/utils/recordAnalytics.js'
import {buildEraComparisons} from '../src/utils/eraComparisons.js'
import {completedRegular,finalReady,finalized,refresh,fixtureManagers as managerIds} from './helpers/lifecycleFixtures.mjs'
function consumers(s){const history={[s.season]:s},scopes=buildHistoryScopes(history,{managerIds});return{scopes,profile:getManagerProfile(history,'max',{scopes}),overview:aggregateHistory(history,2027,2027,{scopes}),records:buildRecordBook(history,{scopes}),eras:buildEraComparisons(history,{scopes})}}
test('verified qualification after regular certification is consistent across career/profile/overview/records; unknown stays pending',()=>{
 const s=completedRegular();s.playoffQualification={max:{status:'qualified',verified:true,evidenceId:'qualification'}};refresh(s)
 let c=consumers(s);assert.equal(c.profile.career.playoffAppearances,1);assert.equal(c.profile.career.playoffEligibleSeasons,1);assert.equal(c.overview.managers.find(m=>m.managerId==='max').playoffAppearances,1);assert.equal(c.records.career.playoffAppearances[0].playoffAppearances,1);assert.equal(c.profile.career.completedSeasons,0)
 s.playoffQualification={};refresh(s);c=consumers(s);assert.equal(c.profile.seasons[0].madePlayoffs,null);assert.equal(c.profile.career.playoffEligibleSeasons,0)
})
test('all podium helpers and achievement consumers wait for explicit finalization; optional third place adds no phantom credit',()=>{
 const pending=consumers(finalReady()),final=consumers(finalized())
 for(const k of['champion','runnerUp','thirdPlace'])assert.equal(eligibleForPostseasonAchievement(pending.scopes,2027,k),false)
 assert.equal(pending.profile.career.championships,0);assert.equal(pending.records.career.championships[0].championships,0);assert.equal(pending.eras[2].championCount,0)
 assert.equal(final.profile.career.championships,1);assert.equal(final.records.career.championships[0].championships,1);assert.equal(final.eras[2].championCount,1);assert.equal(eligibleForPostseasonAchievement(final.scopes,2027,'thirdPlace'),false)
 assert.ok(pending.records.season.pointsFor.length>0);assert.ok(pending.scopes.completedRegularSeasons[2027]);assert.equal(pending.scopes.completedLeagueSeasons[2027],undefined)
})
