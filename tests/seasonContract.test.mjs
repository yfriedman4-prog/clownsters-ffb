import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {validateVersionedSeason,digest,canonicalString,decimalSum} from '../src/utils/seasonContract.js'
import {initialized,completedRegular,finalReady,finalized,refresh,fixtureManagers as managerIds} from './helpers/lifecycleFixtures.mjs'
const valid=s=>validateVersionedSeason(s,{managerIds})
test('v2 strict schema, digest and exact source decimal reconciliation; no input mutation',()=>{
 const s=initialized(),before=structuredClone(s);assert.equal(valid(s).initialized,true);assert.equal(digest(s),createHash('sha256').update(canonicalString(s)).digest('hex'));assert.equal(decimalSum([.1,.2]),.3);assert.deepEqual(s,before)
 for(const change of [s=>delete s.lifecycle,s=>s.schemaVersion=3,s=>s.unexpected=true,s=>s.seasonTeams[0].managerId='alien',s=>s.matchups.push(s.matchups[0]),s=>s.matchups[0].status='unknown',s=>s.evidence.schedule.artifactSha256='fake',s=>s.evidence.schedule.approvedBy='',s=>s.regularSeasonWeeks=14,s=>s.competition.teamCount=12,s=>s.completedThroughWeek=1,s=>s.standings[0].wins=1,s=>s.matchups.pop()]){const bad=structuredClone(s);change(bad);assert.throws(()=>valid(bad),/Season contract/)}
})
test('partial explicit completed zero tie beyond a gap counts games but not week/prefix',()=>{
 const s=initialized(),g=s.matchups[2];g.status='completed';g.home.score=g.away.score=0;refresh(s)
 const r=valid(s);assert.equal(r.completedRegularMatchups,1);assert.equal(r.contiguousCutoff,0);assert.deepEqual(r.fullyObservedWeeks,[]);assert.equal(r.standings[0].ties,1)
 g.home.score=null;assert.throws(()=>valid(s),/finite|assertion/)
})
test('regular certification requires all expected results and current dependency evidence; seeding may remain pending',()=>{
 const s=completedRegular();assert.equal(valid(s).phase,'postseason_pending');s.regularStandingsVerification.unresolvedGroups=[{managerIds:['max','jeremy'],rankMin:1,rankMax:2}];assert.equal(valid(s).completedRegularMatchups,4)
 s.matchups[0].home.score=500;assert.throws(()=>valid(s),/assertion/);refresh(s);assert.equal(valid(s).standings[0].pointsFor,600)
 s.matchups[0].status='scheduled';refresh(s);assert.throws(()=>valid(s),/certification requires/)
})
test('postseason classifications and placements need provenance; championship arrival alone does not finalize',()=>{
 const s=finalReady();assert.equal(valid(s).phase,'postseason');assert.equal(valid(s).completedPostseasonMatchups,1)
 const bad=structuredClone(s);bad.matchups.at(-1).bracket='placement';assert.throws(()=>valid(bad),/assertion|round/)
 const unverified=structuredClone(s);unverified.playoffQualification.max.verified=false;assert.throws(()=>valid(unverified),/unverified qualification/)
})
test('finalization requires verified qualifiers, applicable podiums, required outcomes and matching final; no third-place assumption',()=>{
 assert.equal(valid(finalized()).phase,'finalized')
 for(const change of [s=>s.podium=null,s=>s.playoffQualification={},s=>s.postseasonPlan=null,s=>s.competition.placementPolicy.thirdPlace='unresolved',s=>s.competition.placementPolicy.thirdPlace='required',s=>s.matchups.at(-1).status='scheduled',s=>s.podium.champion.managerId='yaron']){const s=finalized();change(s);refresh(s);assert.throws(()=>valid(s),/Season contract/)}
})
