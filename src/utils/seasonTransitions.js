import {validateVersionedSeason,PHASES} from './seasonContract.js'
// Actions change lifecycle intent only; imported evidence must already attest to the exact facts.
export function transitionSeason(previous,operation,{evidenceId,regularSeasonEvidenceId,postseasonEvidenceId,reason,patch={},managerIds}={}) {
 if(previous.schemaVersion!==2)throw new Error('Lifecycle actions require a reviewed v2 migration first')
 const s=structuredClone(previous),phase=s.lifecycle.phase
 if(['regular_season','postseason_pending','postseason','finalized'].indexOf(phase)<0)throw new Error('Unknown lifecycle phase')
 for(const key of Object.keys(patch))if(!['evidence','playoffQualification','postseasonPlan','postseasonByes','postseasonResults','podium','regularStandingsVerification','competition','matchups','standings','completedThroughWeek'].includes(key))throw new Error(`Unsupported lifecycle patch field ${key}`)
 Object.assign(s,structuredClone(patch));s.evidence={...previous.evidence,...patch.evidence}
 const routes={certify_regular:{from:['regular_season'],to:'postseason_pending',field:'regularSeasonEvidenceId'},start_postseason:{from:['postseason_pending'],to:'postseason',field:'postseasonEvidenceId'},finalize:{from:['postseason_pending','postseason'],to:'finalized',field:'finalizationEvidenceId'},amend_finalized:{from:['finalized'],to:'finalized',field:'finalizationEvidenceId'}}
 const route=routes[operation];if(!route||!route.from.includes(phase))throw new Error(`Illegal ${operation} transition from ${phase}`)
 if(!evidenceId)throw new Error(`${operation} requires an explicit evidenceId`)
 if(operation==='amend_finalized'&&!reason?.trim())throw new Error('Finalized amendment requires a reason')
 s.revision=previous.revision+1;s.lifecycle={...previous.lifecycle,...(regularSeasonEvidenceId?{regularSeasonEvidenceId}:{}),...(postseasonEvidenceId?{postseasonEvidenceId}:{}),phase:route.to,regularSeasonComplete:route.to!=='regular_season',leagueSeasonComplete:route.to==='finalized',[route.field]:evidenceId};s.seasonStatus=route.to==='finalized'?'complete':'in_progress'
 if(!PHASES.includes(s.lifecycle.phase))throw new Error('Unsupported lifecycle target')
 validateVersionedSeason(s,{managerIds});return s
}
