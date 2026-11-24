import test from 'node:test'
import assert from 'node:assert/strict'
import {transitionSeason} from '../src/utils/seasonTransitions.js'
import {assertTransition} from '../scripts/history/import-transaction.mjs'
import {initialized,completedRegular,finalReady,finalized,refresh,fixtureManagers as managerIds} from './helpers/lifecycleFixtures.mjs'
test('explicit certificate enables regular records independently of final placements and league completion',()=>{
 const target=completedRegular(),before=structuredClone(target);before.lifecycle={...initialized().lifecycle};before.seasonStatus='in_progress';refresh(before)
 const s=transitionSeason(before,'certify_regular',{managerIds,evidenceId:target.lifecycle.regularSeasonEvidenceId,patch:{evidence:target.evidence}})
 assert.equal(s.lifecycle.phase,'postseason_pending');assert.equal(s.lifecycle.leagueSeasonComplete,false);assertTransition(before,s,{operation:'certify_regular'})
 assert.throws(()=>transitionSeason(initialized(),'certify_regular',{managerIds,evidenceId:'missing'}),/certification requires|evidence/)
 assert.throws(()=>transitionSeason(s,'certify_regular',{managerIds,evidenceId:'missing'}),/Illegal/)
})
test('championship result alone remains unfinalized; explicit finalization validates placements, participants and proof',()=>{
 const before=finalReady(),target=finalized(),s=transitionSeason(before,'finalize',{managerIds,evidenceId:target.lifecycle.finalizationEvidenceId,patch:{evidence:target.evidence}})
 assert.equal(before.lifecycle.leagueSeasonComplete,false);assert.equal(s.lifecycle.leagueSeasonComplete,true);assertTransition(before,s,{operation:'finalize'})
 assert.throws(()=>assertTransition(before,s,{operation:'import_results'}),/illegal transition/)
 const bad=finalReady();bad.competition.placementPolicy.thirdPlace='unresolved';refresh(bad);assert.throws(()=>transitionSeason(bad,'finalize',{managerIds,evidenceId:'fake'}),/third-place/)
})
test('finalized scoring amendments need explicit action, revision, reason and refreshed dependent evidence',()=>{
 const before=finalized(),target=structuredClone(before);target.matchups[0].home.score=130;refresh(target)
 assert.throws(()=>transitionSeason(before,'amend_finalized',{managerIds,evidenceId:'finalization',patch:{matchups:target.matchups}}),/reason/)
 const after=transitionSeason(before,'amend_finalized',{managerIds,reason:'Official correction',evidenceId:'finalization',regularSeasonEvidenceId:'replacement-regular',patch:{matchups:target.matchups,standings:target.standings,evidence:{...target.evidence,'replacement-regular':target.evidence.regular_results}}})
 assert.equal(after.revision,2);assertTransition(before,after,{operation:'amend_finalized',reason:'Official correction'})
 assert.throws(()=>assertTransition(before,after,{operation:'import_results'}),/amend_finalized/)
})
