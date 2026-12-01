import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {parseArgs} from 'node:util'
import {scoreNumber,parseScoringJSON} from '../../src/utils/scoringCents.js'
import {validateSeasonData} from '../../src/utils/seasonValidation.js'

export function parseCsv(text){
  const rows=[];let row=[],value='',quoted=false
  for(let i=0;i<text.length;i++){
    const c=text[i]
    if(c==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++}else quoted=!quoted}
    else if(!quoted&&(c===','||c==='\n')){row.push(value.replace(/\r$/,''));value='';if(c==='\n'){rows.push(row);row=[]}}
    else value+=c
  }
  if(quoted)throw new Error('Unclosed CSV quote')
  if(value||row.length){row.push(value.replace(/\r$/,''));rows.push(row)}
  const headers=rows.shift()?.map(h=>h.replace(/^\uFEFF/,''))??[]
  return rows.filter(r=>r.some(v=>v!=='')).map(r=>{if(r.length!==headers.length)throw new Error('CSV column count mismatch');return Object.fromEntries(headers.map((h,i)=>[h,r[i]]))})
}
const key=g=>`${g.week}:${[g.home.managerId,g.away.managerId].sort().join(':')}`
export function buildFRBCandidate({base,registry,mappings=[],teamsRows,standingsRows,matchupRows,throughWeek,allowCorrections=false,reason}){
  if(!Number.isInteger(throughWeek)||throughWeek<(base.completedThroughWeek??base.regularSeasonEndWeek)||throughWeek>base.regularSeasonEndWeek)throw new Error('Provide an explicit nondecreasing --through-week within regular-season bounds')
  if(base.seasonStatus!=='in_progress')throw new Error('Weekly importer supports existing active seasons; historical changes require separate manual review')
  const aliases=new Map()
  for(const m of registry.managers)for(const alias of [m.displayName,...m.aliases]){
    const normalized=alias.toLowerCase();if(aliases.has(normalized)&&aliases.get(normalized)!==m.id)throw new Error(`Ambiguous manager alias: ${alias}`);aliases.set(normalized,m.id)
  }
  const resolve=(source,team)=>{
    const matches=mappings.filter(m=>m.season===base.season&&(!m.teamName||m.teamName===team)&&(!m.sourceName||m.sourceName===source))
    if(new Set(matches.map(m=>m.managerId)).size>1)throw new Error('Conflicting hidden manager mappings')
    const id=matches[0]?.managerId??aliases.get(source.toLowerCase())
    if(!id||!registry.managers.some(m=>m.id===id))throw new Error(`Unresolved canonical manager: ${source} / ${team}`)
    return id
  }
  const candidate=structuredClone(base)
  candidate.seasonTeams=teamsRows.filter(r=>r['Seasons Active'].split(',').map(s=>s.trim()).includes(String(base.season))).map(r=>({managerId:resolve(r['Owner Name'],r['Team Name']),sourceManagerName:r['Owner Name'],teamName:r['Team Name'],sourceOwnerId:r['Platform Owner ID']||null}))
  const original=base.seasonTeams.map(t=>t.managerId).sort(),incoming=candidate.seasonTeams.map(t=>t.managerId).sort()
  if(JSON.stringify(original)!==JSON.stringify(incoming))throw new Error('Source roster does not match canonical season identities')
  candidate.standings=standingsRows.filter(r=>Number(r['Season Year'])===base.season).map(r=>({rank:Number(r.Rank),managerId:resolve(r['Owner Name'],r['Team Name']),sourceManagerName:r['Owner Name'],teamName:r['Team Name'],wins:Number(r.Wins),losses:Number(r.Losses),...(r.Ties?.trim()?{ties:Number(r.Ties)}:{}),pointsFor:scoreNumber(r['Points For']),pointsAgainst:scoreNumber(r['Points Against'])})).sort((a,b)=>a.rank-b.rank)
  const observed=new Map(),scheduled=new Set(base.matchups.map(key))
  for(const r of matchupRows.filter(r=>Number(r['Season Year'])===base.season)){
    const week=Number(r['Week Number']),game={week,home:{managerId:resolve(r['Home Owner'],r['Home Team']),sourceManagerName:r['Home Owner'],teamName:r['Home Team']},away:{managerId:resolve(r['Away Owner'],r['Away Team']),sourceManagerName:r['Away Owner'],teamName:r['Away Team']}}
    const identity=key(game)
    if(!scheduled.has(identity)||observed.has(identity))throw new Error(`Unknown, duplicate or conflicting source matchup: ${identity}`)
    if(week<=throughWeek){game.home.score=scoreNumber(r['Home Score']);game.away.score=scoreNumber(r['Away Score'])}
    else for(const field of ['Home Score','Away Score'])if(r[field]?.trim())scoreNumber(r[field])
    observed.set(identity,game)
  }
  const corrections=[]
  candidate.matchups=base.matchups.map(g=>{
    if(g.week>throughWeek)return g
    const incoming=observed.get(key(g))
    if(!incoming)throw new Error(`Missing completed result: ${key(g)}`)
    const sides=new Map([incoming.home,incoming.away].map(s=>[s.managerId,s]))
    const next={...g,home:{...g.home,...sides.get(g.home.managerId)},away:{...g.away,...sides.get(g.away.managerId)}}
    if(g.week<=base.completedThroughWeek && (g.home.score!==next.home.score||g.away.score!==next.away.score))corrections.push({week:g.week,home:g.home.managerId,away:g.away.managerId,before:[g.home.score,g.away.score],after:[next.home.score,next.away.score]})
    return next
  })
  if(corrections.length&&(!allowCorrections||!reason?.trim()))throw new Error(`Retroactive corrections require --allow-corrections and --reason after review: ${JSON.stringify(corrections)}`)
  candidate.completedThroughWeek=throughWeek
  // Preserve status/lifecycle/podium. An FRB podium never finalizes a season.
  const report=validateSeasonData(candidate,{managerIds:registry.managers.map(m=>m.id)})
  return {candidate,corrections,report}
}
export function runImport(args=process.argv.slice(2)){
  const {values:v,positionals}=parseArgs({args,allowPositionals:true,options:{root:{type:'string',default:process.cwd()},'source-dir':{type:'string'},'through-week':{type:'string'},out:{type:'string'},'allow-corrections':{type:'boolean',default:false},reason:{type:'string'}}})
  const root=path.resolve(v.root),season=Number(positionals[0]),source=path.resolve(v['source-dir']??path.join(root,'data-import/frb',positionals[1]??String(season)))
  const read=f=>parseScoringJSON(fs.readFileSync(path.join(root,f),'utf8'))
  const base=read(`src/data/history/seasons/${season}.json`),registry=read('src/data/history/managers.json'),mappings=read('src/data/history/frb-hidden-mappings.json').mappings
  const csv=prefix=>{const files=fs.readdirSync(source).filter(f=>f.startsWith(prefix)&&f.endsWith('.csv'));if(files.length!==1)throw new Error(`Require exactly one ${prefix} CSV`);return parseCsv(fs.readFileSync(path.join(source,files[0]),'utf8'))}
  const result=buildFRBCandidate({base,registry,mappings,teamsRows:csv('FRB_teams_'),standingsRows:csv('FRB_standings_'),matchupRows:csv('FRB_matchups_'),throughWeek:v['through-week']==null?undefined:Number(v['through-week']),allowCorrections:v['allow-corrections'],reason:v.reason})
  const out=path.resolve(v.out??`/tmp/clownsters-${season}.candidate.json`),dataRoot=path.join(root,'src/data')
  const parent=fs.realpathSync(path.dirname(out)),destination=path.join(parent,path.basename(out)),realData=fs.realpathSync(dataRoot)
  if(destination===realData||destination.startsWith(realData+path.sep)||fs.existsSync(out)&&fs.lstatSync(out).isSymbolicLink())throw new Error('Preview output must be outside canonical data paths and cannot be a symlink')
  if(fs.existsSync(out)&&fs.statSync(out).nlink>1)throw new Error('Preview output cannot be a hard link')
  fs.writeFileSync(out,JSON.stringify(result.candidate,null,2)+'\n')
  console.log(JSON.stringify({out,corrections:result.corrections,...result.report},null,2))
  return result
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{runImport()}catch(e){console.error(e.message);process.exitCode=1}}
