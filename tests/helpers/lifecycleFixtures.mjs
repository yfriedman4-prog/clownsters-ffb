import {digest,configurationFacts,scheduleFacts,resultFacts,regularResultFacts,qualificationFacts,planFacts,classificationFacts,placementFacts,finalizationFacts,regularObservations,completionSummary} from '../../src/utils/seasonContract.js'
export const fixtureManagers=['max','yaakov','jeremy','yaron']
export function evidence(s,kind,facts,id=kind){
 const e=s.evidence[id]??{sourceType:'manual',artifactRef:'fixture.json',artifactSha256:'0'.repeat(64),sourceRevision:'fixture-v1',capturedAt:'2027-01-01T00:00:00Z',approvedBy:'fixture-reviewer',approvedAt:'2027-01-01T00:00:00Z',assertions:[]}
 const assertion={kind,digest:digest(facts)};e.assertions=e.assertions.filter(a=>a.kind!==kind||a.digest!==assertion.digest);e.assertions.push(assertion);s.evidence[id]=e;return id
}
export function refresh(s){
 s.evidence={}
 s.competition.configurationEvidenceId=evidence(s,'configuration',configurationFacts(s))
 s.scheduleEvidenceId=evidence(s,'schedule',scheduleFacts(s))
 for(const g of s.matchups){g.completionEvidenceId=g.status==='completed'?evidence(s,'completion',resultFacts(g),g.id):null;if(g.bracketVerified)g.classificationEvidenceId=evidence(s,'classification',classificationFacts(g),`class:${g.id}`)}
 s.completedThroughWeek=completionSummary(s).contiguousCutoff
 s.standings=regularObservations(s).map(r=>({...r,rank:null,teamName:s.seasonTeams.find(t=>t.managerId===r.managerId).teamName}))
 if(s.lifecycle.regularSeasonComplete)s.lifecycle.regularSeasonEvidenceId=evidence(s,'regular_results',{schedule:scheduleFacts(s),results:regularResultFacts(s)})
 if(s.postseasonPlan)s.postseasonPlan.evidenceId=evidence(s,'postseason_plan',planFacts(s))
 for(const q of Object.values(s.playoffQualification))if(q.verified)q.evidenceId=evidence(s,'qualification',qualificationFacts(s))
 for(const b of s.postseasonByes)b.evidenceId=evidence(s,'bye',{managerId:b.managerId,roundId:b.roundId},`bye:${b.managerId}`)
 if(s.lifecycle.phase==='postseason'||s.lifecycle.phase==='finalized'&&s.lifecycle.postseasonEvidenceId!=null)s.lifecycle.postseasonEvidenceId=evidence(s,'postseason_started',planFacts(s))
 if(s.postseasonResults.verified){s.postseasonResults.evidenceId=evidence(s,'placements',placementFacts(s));for(const p of Object.values(s.podium??{}).filter(Boolean))p.evidenceId='placements';for(const p of s.postseasonResults.placements)p.evidenceId='placements'}
 if(s.lifecycle.leagueSeasonComplete)s.lifecycle.finalizationEvidenceId=evidence(s,'finalization',finalizationFacts(s))
 return s
}
export function initialized(){
 return refresh({schemaVersion:2,season:2027,revision:1,source:{provider:'Synthetic fixture',importedFrom:'Tests only'},seasonStatus:'in_progress',regularSeasonStartWeek:1,regularSeasonEndWeek:2,regularSeasonWeeks:2,completedThroughWeek:0,lifecycle:{phase:'regular_season',regularSeasonComplete:false,leagueSeasonComplete:false,regularSeasonEvidenceId:null,postseasonEvidenceId:null,finalizationEvidenceId:null},competition:{teamCount:4,playoffBerths:2,byeSeeds:[],divisions:false,playoffWeeks:[3],standingsOrder:['wins','pointsFor'],configurationEvidenceId:'configuration',unresolvedRules:['Exact-PF tie rule','Official score precision'],placementPolicy:{thirdPlace:'not_awarded'}},scheduleEvidenceId:'schedule',seasonTeams:fixtureManagers.map(managerId=>({managerId,teamName:`Synthetic ${managerId}`})),matchups:[[1,'max','yaakov'],[1,'jeremy','yaron'],[2,'max','jeremy'],[2,'yaakov','yaron']].map(([week,a,b])=>({id:`2027:${week}:${[a,b].sort().join(':')}`,week,status:'scheduled',completionEvidenceId:null,home:{managerId:a,score:null},away:{managerId:b,score:null}})),standings:[],regularStandingsVerification:{verified:false,evidenceId:null,unresolvedGroups:[]},playoffQualification:{},postseasonPlan:null,postseasonByes:[],podium:null,postseasonResults:{verified:false,evidenceId:null,placements:[]},evidence:{}})
}
export function completedRegular(){const s=initialized();for(const g of s.matchups){g.status='completed';g.home.score=100;g.away.score=90}s.lifecycle.phase='postseason_pending';s.lifecycle.regularSeasonComplete=true;return refresh(s)}
export function finalReady(){const s=completedRegular();s.lifecycle.phase='postseason';s.playoffQualification=Object.fromEntries(fixtureManagers.map(id=>[id,{status:['max','jeremy'].includes(id)?'qualified':'not_qualified',verified:true,evidenceId:'qualification'}]));s.postseasonPlan={evidenceId:'postseason_plan',rounds:[{id:'final',weeks:[3],bracket:'championship',role:'final'}],requiredMatchupIds:['2027:3:jeremy:max']};s.matchups.push({id:'2027:3:jeremy:max',week:3,status:'completed',completionEvidenceId:'final-score',bracket:'championship',bracketVerified:true,classificationEvidenceId:'final-class',roundId:'final',roundRole:'final',home:{managerId:'max',score:120},away:{managerId:'jeremy',score:110}});s.podium={champion:{managerId:'max',teamName:'Synthetic max',evidenceId:'placements'},runnerUp:{managerId:'jeremy',teamName:'Synthetic jeremy',evidenceId:'placements'}};s.postseasonResults={verified:true,evidenceId:'placements',placements:[{managerId:'max',place:1,evidenceId:'placements'},{managerId:'jeremy',place:2,evidenceId:'placements'}]};return refresh(s)}
export function finalized(){const s=finalReady();s.lifecycle.phase='finalized';s.lifecycle.leagueSeasonComplete=true;s.seasonStatus='complete';return refresh(s)}
