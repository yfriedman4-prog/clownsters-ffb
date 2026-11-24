import Ajv from 'ajv'
import { sha256 } from '@noble/hashes/sha2.js'
import schema from '../config/seasonContract.schema.json' with {type:'json'}
const compare = (a,b) => a<b?-1:a>b?1:0
const validateShape = new Ajv({allErrors:true,strict:true}).compile(schema)
export const isUtcTimestamp = t => typeof t==='string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(t) && Number.isFinite(Date.parse(t)) && new Date(t).toISOString().slice(0,19)===t.slice(0,19)
export const PHASES = Object.freeze(['regular_season','postseason_pending','postseason','finalized'])
export const canonicalString = value => JSON.stringify(value, function(key,v) { return v && typeof v==='object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a],[b])=>compare(a,b))) : v })
export const digest = value => Array.from(sha256(new TextEncoder().encode(canonicalString(value))), n=>n.toString(16).padStart(2,'0')).join('')
const fail = message => {throw new Error(`Season contract: ${message}`)}
export const matchupIdentity = (year,g) => `${year}:${g.week}:${[g.home.managerId,g.away.managerId].sort().join(':')}`
export const resultFacts = g => ({id:g.id,week:g.week,teams:[g.home,g.away].map(t=>({managerId:t.managerId,score:t.score})).sort((a,b)=>compare(a.managerId,b.managerId))})
export const configurationFacts = s => ({season:s.season,start:s.regularSeasonStartWeek,end:s.regularSeasonEndWeek,weeks:s.regularSeasonWeeks,competition:Object.fromEntries(Object.entries(s.competition).filter(([k])=>k!=='configurationEvidenceId'))})
export const scheduleFacts = s => s.matchups.filter(g=>g.week<=s.regularSeasonEndWeek).map(g=>({id:g.id,week:g.week,managerIds:[g.home.managerId,g.away.managerId].sort()})).sort((a,b)=>compare(a.id,b.id))
export const regularResultFacts = s => s.matchups.filter(g=>g.week<=s.regularSeasonEndWeek&&g.status==='completed').map(resultFacts).sort((a,b)=>compare(a.id,b.id))
export const qualificationFacts = s => Object.fromEntries(Object.entries(s.playoffQualification).map(([id,q])=>[id,q.status]))
export const planFacts = s => s.postseasonPlan ? {rounds:s.postseasonPlan.rounds,requiredMatchupIds:s.postseasonPlan.requiredMatchupIds} : null
export const classificationFacts = g => ({id:g.id,bracket:g.bracket,roundId:g.roundId,roundRole:g.roundRole})
export const placementFacts = s => ({podium:Object.fromEntries(Object.entries(s.podium??{}).filter(([,p])=>p).map(([k,p])=>[k,p.managerId])),placements:s.postseasonResults.placements.map(p=>({managerId:p.managerId,place:p.place})).sort((a,b)=>a.place-b.place)})
export const finalizationFacts = s => ({configuration:configurationFacts(s),schedule:scheduleFacts(s),regular:regularResultFacts(s),qualification:qualificationFacts(s),plan:planFacts(s),postseason:s.matchups.filter(g=>g.week>s.regularSeasonEndWeek).map(g=>({...resultFacts(g),status:g.status,...classificationFacts(g)})).sort((a,b)=>compare(a.id,b.id)),byes:s.postseasonByes.map(b=>({managerId:b.managerId,roundId:b.roundId})),placements:placementFacts(s)})
export function requireEvidence(s,id,kind,facts) {
 const e=s.evidence[id]
 if(!e)fail(`${s.season}: missing ${kind} evidence '${id}'`)
 if(!e.assertions.some(a=>a.kind===kind&&a.digest===digest(facts)))fail(`${s.season}: stale or mismatched ${kind} assertion in '${id}'`)
 return e
}
// Sum source decimals without imposing an official rounding/score-precision rule.
function decimalParts(n) { const [mantissa,exp='0']=String(n).toLowerCase().split('e'),[whole,fraction='']=mantissa.split('.');return [BigInt(whole+fraction),fraction.length-Number(exp)] }
export function decimalSum(values) { if(!values.length)return 0;const parts=values.map(decimalParts),scale=Math.max(0,...parts.map(([,p])=>p));return Number(parts.reduce((n,[v,p])=>n+v*10n**BigInt(scale-p),0n))/10**scale }
export function regularObservations(s) {
 const rows=new Map(s.seasonTeams.map(t=>[t.managerId,{managerId:t.managerId,wins:0,losses:0,ties:0,games:0,pf:[],pa:[]}]))
 const completed=s.matchups.filter(g=>g.week<=s.regularSeasonEndWeek&&g.status==='completed')
 for(const g of completed)for(const [a,b]of[[g.home,g.away],[g.away,g.home]]){const r=rows.get(a.managerId);if(!r)fail(`unknown manager ${a.managerId}`);r.games++;r.wins+=Number(a.score>b.score);r.losses+=Number(a.score<b.score);r.ties+=Number(a.score===b.score);r.pf.push(a.score);r.pa.push(b.score)}
 return [...rows.values()].map(({pf,pa,...r})=>({...r,pointsFor:decimalSum(pf),pointsAgainst:decimalSum(pa)}))
}
export function completionSummary(s) {
 const regular=s.matchups.filter(g=>g.week<=s.regularSeasonEndWeek),post=s.matchups.filter(g=>g.week>s.regularSeasonEndWeek)
 const fullWeeks=[],incompleteWeeks=[]
 for(let w=s.regularSeasonStartWeek;w<=s.regularSeasonEndWeek;w++){const games=regular.filter(g=>g.week===w);(games.every(g=>g.status==='completed')?fullWeeks:incompleteWeeks).push(w)}
 let cutoff=s.regularSeasonStartWeek-1;while(fullWeeks.includes(cutoff+1))cutoff++
 return {scheduledRegularMatchups:regular.length,completedRegularMatchups:regular.filter(g=>g.status==='completed').length,unplayedRegularFixtures:regular.filter(g=>g.status!=='completed').length,completedPostseasonMatchups:post.filter(g=>g.status==='completed').length,unplayedPostseasonFixtures:post.filter(g=>g.status!=='completed').length,teamGameObservations:regular.filter(g=>g.status==='completed').length*2,fullyObservedWeeks:fullWeeks,contiguousCutoff:cutoff,incompleteWeeks}
}
export function validateVersionedSeason(s,{managerIds}={}) {
 if(!validateShape(s))fail(validateShape.errors.map(e=>`${e.instancePath||'/'} ${e.message}`).join('; '))
 const known=new Set(managerIds??[]),roster=s.seasonTeams.map(t=>t.managerId),ids=new Set(roster),{phase,regularSeasonComplete,leagueSeasonComplete}=s.lifecycle
 if(!known.size||ids.size!==roster.length||roster.some(id=>!known.has(id)))fail(`${s.season}: roster must contain unique canonical manager IDs`)
 if(s.competition.teamCount!==roster.length)fail('competition.teamCount does not match roster')
 if(s.regularSeasonEndWeek<s.regularSeasonStartWeek||s.regularSeasonWeeks!==s.regularSeasonEndWeek-s.regularSeasonStartWeek+1)fail('invalid regular-season boundaries/length')
 if(regularSeasonComplete!==(phase!=='regular_season')||leagueSeasonComplete!==(phase==='finalized')||s.seasonStatus!==(leagueSeasonComplete?'complete':'in_progress'))fail('contradictory lifecycle phase, completion flags or status alias')
 for(const [id,e]of Object.entries(s.evidence)){
  if(!isUtcTimestamp(e.capturedAt))fail(`evidence '${id}' requires an ISO UTC capturedAt`)
  if(e.sourceType==='manual'&&(!e.approvedBy||!e.approvedAt||!isUtcTimestamp(e.approvedAt)))fail(`manual evidence '${id}' requires approvedBy/approvedAt`)
  if(new Set(e.assertions.map(a=>`${a.kind}:${a.digest}`)).size!==e.assertions.length)fail(`duplicate assertions in evidence '${id}'`)
 }
 requireEvidence(s,s.competition.configurationEvidenceId,'configuration',configurationFacts(s))
 requireEvidence(s,s.scheduleEvidenceId,'schedule',scheduleFacts(s))
 const c=s.competition
 if(c.playoffBerths!=null&&c.playoffBerths>roster.length||c.byeSeeds?.some(n=>n>(c.playoffBerths??0))||c.playoffWeeks?.some(w=>w<=s.regularSeasonEndWeek))fail('invalid playoff berths, bye seeds or postseason weeks')
 if(s.season===2026&&(c.teamCount!==12||s.regularSeasonStartWeek!==1||s.regularSeasonEndWeek!==14||c.playoffBerths!==6||canonicalString(c.byeSeeds)!=='[1,2]'||c.divisions!==false||canonicalString(c.playoffWeeks)!=='[15,16,17]'||canonicalString(c.standingsOrder)!=='["wins","pointsFor"]'))fail('2026 configuration contradicts verified league rules')
 const identities=new Set(),participants=new Set()
 for(const g of s.matchups){
  if(g.week<s.regularSeasonStartWeek||!ids.has(g.home.managerId)||!ids.has(g.away.managerId)||g.home.managerId===g.away.managerId)fail(`invalid participants/week in ${g.id}`)
  if(g.id!==matchupIdentity(s.season,g)||identities.has(g.id))fail(`duplicate or invalid matchup identity ${g.id}`);identities.add(g.id)
  const regular=g.week<=s.regularSeasonEndWeek
  if(regular)for(const side of[g.home,g.away]){const key=`${g.week}:${side.managerId}`;if(participants.has(key))fail(`participant appears twice in Week ${g.week}`);participants.add(key)}
  if(g.status==='completed'){if(![g.home.score,g.away.score].every(Number.isFinite))fail(`${g.id}: completed scores must be finite, including legitimate zero ties`);requireEvidence(s,g.completionEvidenceId,'completion',resultFacts(g))}
  else if(g.completionEvidenceId!==null)fail(`${g.id}: unplayed fixture cannot claim completion evidence`)
  if(regular&&g.bracket!=null)fail(`${g.id}: regular game cannot be assigned a postseason bracket`)
  if(!regular){
   if(!c.playoffWeeks?.includes(g.week))fail(`${g.id}: postseason week is not configured`)
   if(g.bracket==null||typeof g.bracketVerified!=='boolean'||!Object.hasOwn(g,'classificationEvidenceId')||!Object.hasOwn(g,'roundId')||!g.roundRole)fail(`${g.id}: explicit postseason classification fields required`)
   if(g.bracketVerified){if(g.bracket==='unknown')fail('unknown bracket cannot be verified');requireEvidence(s,g.classificationEvidenceId,'classification',classificationFacts(g))}
   else if(g.bracket!=='unknown'||g.classificationEvidenceId!==null||g.roundId!==null||g.roundRole!=='unknown')fail(`${g.id}: unverified bracket/round must remain unknown`)
  }
 }
 for(const key of Object.keys(s.weeklyParticipants??{}))if(!/^\d+$/.test(key)||+key<s.regularSeasonStartWeek||+key>s.regularSeasonEndWeek)fail(`invalid expected week ${key}`)
 for(let w=s.regularSeasonStartWeek;w<=s.regularSeasonEndWeek;w++){
  const expected=s.weeklyParticipants?.[w]??roster,observed=s.matchups.filter(g=>g.week===w).flatMap(g=>[g.home.managerId,g.away.managerId])
  if(!expected.length||expected.length%2||new Set(expected).size!==expected.length||expected.some(id=>!ids.has(id))||observed.length!==expected.length||expected.some(id=>!observed.includes(id)))fail(`Week ${w}: expected schedule missing or conflicting; declare verified byes explicitly`)
 }
 const summary=completionSummary(s)
 if(s.completedThroughWeek!==summary.contiguousCutoff)fail(`completedThroughWeek must be derived contiguous cutoff ${summary.contiguousCutoff}, not ${s.completedThroughWeek}`)
 const rows=regularObservations(s)
 if(s.standings.length!==roster.length||new Set(s.standings.map(r=>r.managerId)).size!==roster.length)fail('standings must cover the roster exactly once')
 for(const row of s.standings){const r=rows.find(r=>r.managerId===row.managerId);if(!r)fail('unknown standings identity');for(const key of['wins','losses','ties','games','pointsFor','pointsAgainst'])if(row[key]!==r[key])fail(`${row.managerId}: ${key} does not reconcile (expected ${r[key]}, got ${row[key]})`)}
 const sv=s.regularStandingsVerification
 if(s.standings.some(r=>r.rank===0)&&!(s.season===2026&&!sv.verified))fail('rank 0 is only an unverified source sentinel preserved by the 2026 migration')
 const ranks=s.standings.map(r=>r.rank).filter(r=>r!=null&&r!==0)
 if(ranks.some(r=>r>roster.length)||new Set(ranks).size!==ranks.length)fail('duplicate/out-of-range standings ranks')
 for(const group of sv.unresolvedGroups)if(group.rankMin>group.rankMax||group.rankMax>roster.length||group.managerIds.some(id=>!ids.has(id)||s.standings.find(r=>r.managerId===id)?.rank!=null))fail('invalid unresolved standings group')
 if(sv.verified&&canonicalString(c.standingsOrder)==='["wins","pointsFor"]'){const ordered=[...s.standings].sort((a,b)=>a.rank-b.rank);for(let i=1;i<ordered.length;i++){const a=ordered[i-1],b=ordered[i];if(b.wins>a.wins||b.wins===a.wins&&b.pointsFor>a.pointsFor)fail('verified final standings contradict wins/PF ordering')}}
 if(sv.verified){if(!regularSeasonComplete||ranks.length!==roster.length||sv.unresolvedGroups.length)fail('verified final standings require certified completion and resolved placements');requireEvidence(s,sv.evidenceId,'regular_standings',s.standings)}else if(sv.evidenceId!==null)fail('unverified standings cannot claim verified evidence')
 if(regularSeasonComplete){if(summary.incompleteWeeks.length)fail('regular certification requires every expected result completed');requireEvidence(s,s.lifecycle.regularSeasonEvidenceId,'regular_results',{schedule:scheduleFacts(s),results:regularResultFacts(s)})}else if(s.lifecycle.regularSeasonEvidenceId!==null)fail('uncertified season cannot claim regular certificate')
 for(const [id,q]of Object.entries(s.playoffQualification)){
  if(!ids.has(id))fail(`unknown qualification manager ${id}`)
  if(q.verified){if(q.status==='unknown')fail('unknown qualification cannot be verified');requireEvidence(s,q.evidenceId,'qualification',qualificationFacts(s))}else if(q.status!=='unknown'||q.evidenceId!==null)fail('unverified qualification must remain unknown')
 }
 const verifiedQualifications=Object.values(s.playoffQualification).filter(q=>q.verified)
 if(c.playoffBerths!=null&&(verifiedQualifications.filter(q=>q.status==='qualified').length>c.playoffBerths||verifiedQualifications.filter(q=>q.status==='not_qualified').length>roster.length-c.playoffBerths))fail('verified qualification contradicts available berths')
 if(s.postseasonPlan){requireEvidence(s,s.postseasonPlan.evidenceId,'postseason_plan',planFacts(s));const rounds=s.postseasonPlan.rounds;if(new Set(rounds.map(r=>r.id)).size!==rounds.length||rounds.some(r=>r.weeks.some(w=>!c.playoffWeeks?.includes(w))))fail('invalid postseason rounds');for(const id of s.postseasonPlan.requiredMatchupIds)if(!s.matchups.some(g=>g.id===id&&g.week>s.regularSeasonEndWeek))fail(`required postseason fixture missing: ${id}`)}
 for(const g of s.matchups.filter(g=>g.week>s.regularSeasonEndWeek&&g.bracketVerified)){const r=s.postseasonPlan?.rounds.find(r=>r.id===g.roundId);if(!r||!r.weeks.includes(g.week)||r.bracket!==g.bracket||r.role!==g.roundRole)fail(`${g.id}: round disagrees with verified bracket plan`)}
 const byeKeys=new Set()
 for(const b of s.postseasonByes){const key=`${b.roundId}:${b.managerId}`,r=s.postseasonPlan?.rounds.find(r=>r.id===b.roundId);if(!ids.has(b.managerId)||!r||byeKeys.has(key)||s.matchups.some(g=>r.weeks.includes(g.week)&&[g.home.managerId,g.away.managerId].includes(b.managerId)))fail('invalid/duplicate postseason bye or played game during bye');byeKeys.add(key);requireEvidence(s,b.evidenceId,'bye',{managerId:b.managerId,roundId:b.roundId})}
 if(phase==='postseason'||phase==='finalized'&&s.lifecycle.postseasonEvidenceId!=null)requireEvidence(s,s.lifecycle.postseasonEvidenceId,'postseason_started',planFacts(s))
 else if(phase!=='finalized'&&s.lifecycle.postseasonEvidenceId!==null)fail('postseason start evidence contradicts phase')
 const podium=Object.entries(s.podium??{}).filter(([,p])=>p)
 if(new Set(podium.map(([,p])=>p.managerId)).size!==podium.length||podium.some(([,p])=>!ids.has(p.managerId)))fail('invalid/duplicate podium identity')
 const placements=s.postseasonResults.placements
 if(new Set(placements.map(p=>p.managerId)).size!==placements.length||new Set(placements.map(p=>p.place)).size!==placements.length||placements.some(p=>!ids.has(p.managerId)||p.place>roster.length))fail('invalid/duplicate final placements')
 if(s.postseasonResults.verified){requireEvidence(s,s.postseasonResults.evidenceId,'placements',placementFacts(s));for(const [,p]of podium)requireEvidence(s,p.evidenceId,'placements',placementFacts(s));for(const p of placements)requireEvidence(s,p.evidenceId,'placements',placementFacts(s))}else if(podium.length||placements.length||s.postseasonResults.evidenceId!==null)fail('asserted placements require verified result evidence')
 for(const [k,p]of podium){const place={champion:1,runnerUp:2,thirdPlace:3}[k],row=placements.find(r=>r.place===place);if(!row||row.managerId!==p.managerId)fail(`podium ${k} contradicts final placement evidence`)}
 if(leagueSeasonComplete){
  if(!s.postseasonResults.verified||!s.podium?.champion||!s.podium?.runnerUp)fail('finalization requires verified champion and runner-up')
  if(!c.playoffBerths||Object.keys(s.playoffQualification).length!==roster.length||Object.values(s.playoffQualification).some(q=>!q.verified||q.status==='unknown')||Object.values(s.playoffQualification).filter(q=>q.status==='qualified').length!==c.playoffBerths)fail('finalization requires complete verified playoff participant set')
  for(const k of['champion','runnerUp','thirdPlace'])if(s.podium?.[k]&&s.playoffQualification[s.podium[k].managerId].status!=='qualified')fail('podium manager is not a verified playoff participant')
  if(c.placementPolicy.thirdPlace==='unresolved')fail('third-place requirements are unknown; finalization blocked')
  if(c.placementPolicy.thirdPlace==='required'&&!s.podium.thirdPlace)fail('required third-place evidence missing')
  if(['not_awarded','unavailable_approved'].includes(c.placementPolicy.thirdPlace)&&s.podium.thirdPlace)fail('third-place result contradicts placement policy')
  if(c.placementPolicy.thirdPlace==='unavailable_approved')requireEvidence(s,c.placementPolicy.exceptionEvidenceId,'placement_exception',c.placementPolicy)
  if(!s.postseasonPlan?.requiredMatchupIds.length)fail('finalization requires an explicit required postseason outcome plan')
  const required=s.postseasonPlan.requiredMatchupIds.map(id=>s.matchups.find(g=>g.id===id))
  if(required.some(g=>g.status!=='completed'||!g.bracketVerified))fail('required postseason results must be completed and classified')
  const final=required.find(g=>g.roundRole==='final'&&g.bracket==='championship')
  if(!final||![final.home.managerId,final.away.managerId].includes(s.podium.champion.managerId)||![final.home.managerId,final.away.managerId].includes(s.podium.runnerUp.managerId))fail('champion/runner-up do not match verified final participants')
  if(final.home.score!==final.away.score){const winner=final.home.score>final.away.score?final.home.managerId:final.away.managerId;if(s.podium.champion.managerId!==winner)fail('champion contradicts final result')}
  else requireEvidence(s,s.lifecycle.finalizationEvidenceId,'tied_final_adjudication',{id:final.id,champion:s.podium.champion.managerId})
  const third=required.find(g=>g.roundRole==='third_place')
  if(third&&s.podium.thirdPlace){const id=s.podium.thirdPlace.managerId;if(![third.home.managerId,third.away.managerId].includes(id))fail('third-place result contradicts verified game participants');if(third.home.score===third.away.score)requireEvidence(s,s.lifecycle.finalizationEvidenceId,'tied_placement_adjudication',{id:third.id,thirdPlace:id});else if(id!==(third.home.score>third.away.score?third.home.managerId:third.away.managerId))fail('third-place result contradicts verified game score')}
  requireEvidence(s,s.lifecycle.finalizationEvidenceId,'finalization',finalizationFacts(s))
 }else if(s.lifecycle.finalizationEvidenceId!==null)fail('nonfinalized season cannot claim finalization')
 return {...summary,standings:rows,phase,initialized:summary.completedRegularMatchups===0&&phase==='regular_season'}
}
