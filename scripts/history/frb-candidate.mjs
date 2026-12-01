import {decimalNumber} from '../../src/utils/decimal.js'
import {createHash} from 'node:crypto'
import {LEGACY_COMPLETED_SEASONS} from '../../src/utils/historyScopes.js'
import fs from 'node:fs'
import path from 'node:path'
import {matchupIdentity,regularObservations,completionSummary} from '../../src/utils/seasonContract.js'
// CSV records may contain quoted commas/newlines; missing/duplicate headers and widths fail.
export function parseCsv(text){
 text=text.replace(/^\uFEFF/,'')
 const records=[],row=[];let value='',quoted=false,closed=false
 for(let i=0;i<text.length;i++){
  const ch=text[i]
  if(quoted){if(ch==='"'){if(text[i+1]==='"'){value+='"';i++}else{quoted=false;closed=true}}else value+=ch}
  else if(ch==='"'){if(value||closed)throw new Error('Malformed CSV quote');quoted=true}
  else if(ch===','||ch==='\n'||ch==='\r'){row.push(value);value='';closed=false;if(ch!==','){if(ch==='\r'&&text[i+1]==='\n')i++;if(row.some(v=>v!==''))records.push([...row]);row.length=0}}
  else{if(closed)throw new Error('Unexpected text after CSV quote');value+=ch}
 }
 if(quoted)throw new Error('Unterminated CSV quote');if(value||closed||row.length){row.push(value);records.push(row)}
 const headers=records.shift();if(!headers?.length||headers.some(h=>!h)||new Set(headers).size!==headers.length)throw new Error('Missing/duplicate CSV headers')
 return records.map((r,i)=>{if(r.length!==headers.length)throw new Error(`CSV row ${i+2}: wrong field count`);return Object.fromEntries(headers.map((h,j)=>[h,r[j]]))})
}
function number(value,label,nullable=false){if(value==null||value.trim()===''){if(nullable)return null;throw new Error(`Missing ${label}; blank is not zero`)}return decimalNumber(value,label)}
export function frbCandidate({directory,base,registry,mappings=[],statuses={},throughWeek,partial=false}){
 const sourceArtifacts=[]
 const read=prefix=>{const files=fs.readdirSync(directory).filter(f=>f.startsWith(prefix)&&f.endsWith('.csv'));if(files.length!==1)throw new Error(`Expected exactly one ${prefix} CSV, found ${files.length}`);const file=path.resolve(directory,files[0]),bytes=fs.readFileSync(file);sourceArtifacts.push({file,sha256:createHash('sha256').update(bytes).digest('hex')});return parseCsv(bytes.toString('utf8'))}
 const aliases=new Map();for(const m of registry.managers)for(const alias of m.aliases){const key=alias.toLowerCase();if(aliases.has(key)&&aliases.get(key)!==m.id)throw new Error(`Ambiguous manager alias ${alias}`);aliases.set(key,m.id)}
 const resolve=(owner,team)=>{const matches=mappings.filter(m=>m.season===base.season&&(!m.teamName||m.teamName===team)&&(!m.sourceName||m.sourceName===owner));if(matches.length>1)throw new Error('Ambiguous hidden identity mapping');const id=matches[0]?.managerId??aliases.get(owner?.toLowerCase());if(!id||!base.seasonTeams.some(t=>t.managerId===id))throw new Error(`Unresolved canonical identity ${owner} / ${team}`);return id}
 const s=structuredClone(base),rows=read('FRB_matchups_').filter(r=>number(r['Season Year'],'Season Year')===s.season),seen=new Set()
 for(const row of rows){const g={week:number(row['Week Number'],'Week Number'),home:{managerId:resolve(row['Home Owner'],row['Home Team'])},away:{managerId:resolve(row['Away Owner'],row['Away Team'])}},id=matchupIdentity(s.season,g)
  if(seen.has(id))throw new Error(`Duplicate/conflicting source matchup ${id}`);seen.add(id)
  const old=s.matchups.find(m=>matchupIdentity(s.season,m)===id);if(!old)throw new Error(`Source matchup not present in verified schedule: ${id}`)
  for(const [source,header]of[[g.home,'Home Score'],[g.away,'Away Score']]){const target=old.home.managerId===source.managerId?old.home:old.away;target.score=number(row[header],header,true)}
 }
 const missing=s.matchups.filter(g=>g.week<=s.regularSeasonEndWeek&&!seen.has(matchupIdentity(s.season,g)))
 if(!partial&&missing.length)throw new Error(`FRB snapshot missing ${missing.length} regular fixtures; use explicit partial mode for a reviewed partial source`)
 if(s.schemaVersion===2){
  for(const [id,status]of Object.entries(statuses)){if(!status||Object.keys(status).some(k=>!['status','completionEvidenceId'].includes(k)))throw new Error('Completion manifest may only set status/completionEvidenceId');const g=s.matchups.find(g=>g.id===id);if(!g)throw new Error(`Unknown completion identity ${id}`);if(status.status==='completed'&&g.status!=='completed'&&!seen.has(id))throw new Error(`Missing source result for newly completed ${id}`);Object.assign(g,status)}
  if(s.matchups.some(g=>g.status==='completed'&&![g.home.score,g.away.score].every(Number.isFinite)))throw new Error('Missing completed score; blank is not zero')
  s.completedThroughWeek=completionSummary(s).contiguousCutoff
  s.standings=regularObservations(s).map(r=>({...s.standings.find(t=>t.managerId===r.managerId),...r}))
 }else{
  const legacy=LEGACY_COMPLETED_SEASONS.includes(s.season)&&s.seasonStatus==null
  if(!legacy&&(s.season!==2026||s.seasonStatus!=='in_progress'))throw new Error('Compatibility FRB reads support approved legacy snapshots and existing active 2026 only; use v2 for new seasons')
  const cutoff=throughWeek==null?(s.completedThroughWeek??s.regularSeasonEndWeek):Number(throughWeek)
  if(!Number.isInteger(cutoff)||cutoff<s.completedThroughWeek||cutoff>s.regularSeasonEndWeek)throw new Error('Invalid explicit reviewed completion cutoff')
  if(cutoff>s.completedThroughWeek&&s.matchups.some(g=>g.week>s.completedThroughWeek&&g.week<=cutoff&&!seen.has(matchupIdentity(s.season,g))))throw new Error('Advancing cutoff requires every expected source result')
  if(!legacy||s.completedThroughWeek!=null)s.completedThroughWeek=cutoff
  const projected={...s,matchups:s.matchups.map(g=>({...g,status:g.week<=cutoff?'completed':'scheduled'}))}
  const totals=regularObservations(projected)
  s.standings=s.standings.map(row=>{const r=totals.find(t=>t.managerId===row.managerId);return{...row,wins:r.wins,losses:r.losses,pointsFor:r.pointsFor,pointsAgainst:r.pointsAgainst,...((!legacy&&r.ties)||row.ties!=null?{ties:r.ties}:{})}})
 }
 const standingIds=new Set()
 for(const row of read('FRB_standings_').filter(r=>number(r['Season Year'],'Season Year')===s.season)){
  const id=resolve(row['Owner Name'],row['Team Name']),actual=s.standings.find(t=>t.managerId===id)
  if(standingIds.has(id))throw new Error(`Duplicate source standing ${id}`);standingIds.add(id)
  for(const [header,key]of[['Wins','wins'],['Losses','losses'],['Points For','pointsFor'],['Points Against','pointsAgainst'],['Ties','ties']])if(header in row){const expected=number(row[header],header);if(expected!==(actual[key]??0))throw new Error(`FRB ${id}: ${header} contradicts verified completed-game totals`)}
 }
 if(!partial&&standingIds.size!==s.seasonTeams.length)throw new Error('FRB standings snapshot missing managers')
 return {candidate:s,sourceArtifacts,missingSourceMatchups:missing.map(g=>matchupIdentity(s.season,g))}
}
