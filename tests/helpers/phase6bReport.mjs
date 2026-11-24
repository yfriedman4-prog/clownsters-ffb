import fs from 'node:fs'
import assert from 'node:assert/strict'
import {loadHistory,captureHistoryBaseline} from './historyBaseline.mjs'
import {initialized,completedRegular,finalReady,finalized,refresh,fixtureManagers} from './lifecycleFixtures.mjs'
import {buildHistoryScopes,eligibleForPostseasonAchievement} from '../../src/utils/historyScopes.js'
import {getManagerProfile} from '../../src/utils/managerAnalytics.js'
import {buildRecordBook} from '../../src/utils/recordAnalytics.js'
import {buildScoringTrends} from '../../src/utils/scoringAnalytics.js'
import {canonicalString} from '../../src/utils/seasonContract.js'
import {validateSeasonData} from '../../src/utils/seasonValidation.js'
import {currentSeasonCompatibility} from '../../src/utils/currentSeasonAdapter.js'
const history=loadHistory(),managerIds=JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m=>m.id),scopes=buildHistoryScopes(history,{managerIds}),active=validateSeasonData(history[2026],{managerIds})
const original=JSON.parse(fs.readFileSync('tests/fixtures/history-baseline.json')),current=JSON.parse(JSON.stringify(captureHistoryBaseline()));assert.deepEqual(current,original)
assert.equal(active.completedRegularMatchups,60);assert.equal(active.unplayedRegularFixtures,24);assert.equal(active.pointsFor,15862.98);assert.equal(active.pooledPPG,132.1915)
const couch=active.standings.find(t=>t.managerId==='yaakov');assert.equal(couch.pointsFor/couch.games,144.43)
const beyond=initialized();beyond.matchups[2].status='completed';beyond.matchups[2].home.score=beyond.matchups[2].away.score=0;refresh(beyond)
const noncontiguous=structuredClone(beyond);noncontiguous.matchups[3].status='completed';noncontiguous.matchups[3].home.score=110;noncontiguous.matchups[3].away.score=100;refresh(noncontiguous)
const uncertified=completedRegular();uncertified.lifecycle=initialized().lifecycle;refresh(uncertified)
const qualified=completedRegular();qualified.playoffQualification={max:{status:'qualified',verified:true,evidenceId:'qualification'}};refresh(qualified)
const scenarios={initialized:initialized(),beyondCutoff:beyond,noncontiguousWeek:noncontiguous,allResultsWithoutCertification:uncertified,regularCertifiedUnknownQualification:completedRegular(),regularCertifiedVerifiedQualification:qualified,championshipReceivedNotFinalized:finalReady(),finalizedOptionalThirdPlace:finalized()}
const eligibility={}
for(const [name,s]of Object.entries(scenarios)){
 const h={[s.season]:s},sc=buildHistoryScopes(h,{managerIds:fixtureManagers}),r=validateSeasonData(s,{managerIds:fixtureManagers}),profile=getManagerProfile(h,'max',{scopes:sc}),records=buildRecordBook(h,{scopes:sc})
 eligibility[name]={active:sc.activeSeason?.season??null,phase:r.lifecycle.state,cutoff:r.contiguousCutoff,completedGames:r.completedRegularMatchups,fullyObservedWeeks:r.fullyObservedWeeks,scoringObservations:buildScoringTrends(h,2027,2027,{scopes:sc}).reduce((n,row)=>n+Object.values(row.managers).reduce((m,t)=>m+t.games,0),0),completedRegularRecords:r.metricEligibility.completedRegularRecords,seasonRecordRows:records.metadata.seasonRows,profilePlayoffAppearances:profile?.career.playoffAppearances??0,recordPlayoffAppearances:records.career.playoffAppearances.find(t=>t.managerId==='max')?.playoffAppearances??0,championEligible:eligibleForPostseasonAchievement(sc,2027),runnerUpEligible:eligibleForPostseasonAchievement(sc,2027,'runnerUp'),thirdPlaceEligible:eligibleForPostseasonAchievement(sc,2027,'thirdPlace')}
 assert.equal(eligibility[name].profilePlayoffAppearances,eligibility[name].recordPlayoffAppearances)
}
const out='/workspace/artifacts/phase6b';fs.mkdirSync(out,{recursive:true});fs.writeFileSync(`${out}/actual-reconciliation.json`,JSON.stringify({availableSeasons:Object.keys(scopes.allAvailableSeasons).length,completedLeagueSeasons:Object.keys(scopes.completedLeagueSeasons).length,activeSeasons:scopes.activeSeason?1:0,active, couch:{...couch,pointsPerGame:couch.pointsFor/couch.games,winPercentage:couch.wins/couch.games*100},historicalPostseasonUnknown:scopes.completedPostseasonMatchups.filter(g=>g.classification==='unknown').length,historicalRegressionEqual:canonicalString(current)===canonicalString(original),currentSeasonSupported:currentSeasonCompatibility(history,managerIds).supported},null,2));fs.writeFileSync(`${out}/synthetic-eligibility.json`,JSON.stringify(eligibility,null,2));console.log('Actual reconciliation, exact completed-only baseline and synthetic metric eligibility reports passed; no canonical writes.')
