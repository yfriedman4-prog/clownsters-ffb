import {readLiveConfiguration} from './live-configuration.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {options} from './cli-options.mjs'
import {readRepository,fileHash,prepareImport,writeImportPreview} from './import-transaction.mjs'
import {configurationFacts,scheduleFacts,resultFacts,digest,matchupIdentity,regularObservations} from '../../src/utils/seasonContract.js'
export function migrationCandidate(root=process.cwd(),archiveRoot){
 const {history}=readRepository(root),s=structuredClone(history[2026])
 if(s?.schemaVersion!=null||s?.seasonStatus!=='in_progress'||s.podium!=null)throw new Error('Migration preview requires the existing unversioned active 2026 snapshot, without podium results')
 const commit=spawnSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}),date=spawnSync('git',['-C',root,'show','-s','--format=%cI','HEAD'],{encoding:'utf8'})
 if(commit.status||date.status)throw new Error('Cannot establish existing canonical Git provenance')
 const rules=readLiveConfiguration(root).rules
 const sourceRevision=`git:${commit.stdout.trim()}`,capturedAt=new Date(date.stdout.trim()).toISOString()
 s.schemaVersion=2;s.revision=1;s.lifecycle={phase:'regular_season',regularSeasonComplete:false,leagueSeasonComplete:false,regularSeasonEvidenceId:null,postseasonEvidenceId:null,finalizationEvidenceId:null}
 s.competition={teamCount:rules.teams,playoffBerths:rules.berths,byeSeeds:Array.from({length:rules.byes},(_,i)=>i+1),divisions:rules.divisions,playoffWeeks:rules.playoffWeeks,standingsOrder:rules.ranking,configurationEvidenceId:'verified-2026-config',unresolvedRules:['Exact-PF tiebreaker','Matchup tie treatment','Official score precision and rounding','Playoff reseeding','Third-place requirements'],placementPolicy:{thirdPlace:'unresolved'}}
 s.scheduleEvidenceId='canonical-schedule';s.regularStandingsVerification={verified:false,evidenceId:null,unresolvedGroups:[]};s.playoffQualification={};s.postseasonPlan=null;s.postseasonByes=[];s.postseasonResults={verified:false,evidenceId:null,placements:[]};s.evidence={}
 const evidence=(id,file)=>{
  const bytes=fs.readFileSync(path.join(root,file));let artifactRef=file
  if(archiveRoot){artifactRef=`evidence/${path.basename(file)}`;const archive=path.join(archiveRoot,artifactRef);fs.mkdirSync(path.dirname(archive),{recursive:true});if(fs.existsSync(archive)&&fileHash(fs.readFileSync(archive))!==fileHash(bytes))throw new Error('Immutable migration evidence archive conflict');if(!fs.existsSync(archive))fs.writeFileSync(archive,bytes)}
  const revision=spawnSync('git',['-C',root,'log','-1','--format=%H','--',file],{encoding:'utf8'}).stdout.trim()
  return s.evidence[id]={sourceType:'file',artifactRef,artifactSha256:fileHash(bytes),sourceRevision:revision?`git:${revision}`:sourceRevision,capturedAt,assertions:[]}
 }
 evidence('verified-2026-config','src/config/playoffs2026.js');evidence('canonical-schedule','src/data/history/seasons/2026.json');evidence('canonical-completed-results','src/data/history/seasons/2026.json')
 for(const g of s.matchups){g.id=matchupIdentity(2026,g);g.status=g.week<=s.completedThroughWeek?'completed':'scheduled';g.completionEvidenceId=g.status==='completed'?'canonical-completed-results':null;if(g.status==='completed')s.evidence['canonical-completed-results'].assertions.push({kind:'completion',digest:digest(resultFacts(g))})}
 const totals=regularObservations(s);s.standings=s.standings.map(t=>({...t,ties:totals.find(r=>r.managerId===t.managerId).ties,games:totals.find(r=>r.managerId===t.managerId).games}))
 s.evidence['verified-2026-config'].assertions.push({kind:'configuration',digest:digest(configurationFacts(s))});s.evidence['canonical-schedule'].assertions.push({kind:'schedule',digest:digest(scheduleFacts(s))})
 return s
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{const opt=options();if(opt.apply)throw new Error('This migration command is preview-only. Canonical migration requires separate user approval.');const root=path.resolve(opt.root),out=path.resolve(opt.out??'/workspace/artifacts/phase6b/migration'),candidate=migrationCandidate(root,out),plan=prepareImport(root,candidate,{operation:'migrate',artifactsRoot:out});writeImportPreview(plan,out);console.log(`Migration candidate validated at ${out}; 2026 canonical data unchanged`)}catch(e){console.error(e.message);process.exitCode=1}}
