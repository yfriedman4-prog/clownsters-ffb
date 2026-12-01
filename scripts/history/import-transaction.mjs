import {readLiveConfiguration,verifyLiveConfiguration,assertSeasonConfiguration} from './live-configuration.mjs'
import {parseNumericJSON} from '../../src/utils/decimal.js'
import {auditState,publicationRecord,migrationIdentity} from './publication-audit.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {buildHistoryScopes,LEGACY_COMPLETED_SEASONS} from '../../src/utils/historyScopes.js'
import {canonicalString,digest,resultFacts,configurationFacts,scheduleFacts,validateVersionedSeason,matchupIdentity,isUtcTimestamp} from '../../src/utils/seasonContract.js'
import {validateSeasonData,formatValidationReport} from '../../src/utils/seasonValidation.js'
export const fileHash = bytes => createHash('sha256').update(bytes).digest('hex')
export const seasonBytes = s => `${JSON.stringify(s,null,2)}\n`
const fail=m=>{throw new Error(`Import transaction: ${m}`)}
export function readRepository(root) {
 const registry=parseNumericJSON(fs.readFileSync(path.join(root,'src/data/history/managers.json'),'utf8')),directory=path.join(root,'src/data/history/seasons')
 const history=Object.fromEntries(fs.readdirSync(directory).filter(f=>/^\d+\.json$/.test(f)).map(f=>{const s=parseNumericJSON(fs.readFileSync(path.join(directory,f),'utf8'));if(f!==`${s.season}.json`)fail(`season filename mismatch ${f}`);return[s.season,s]}))
 return {registry,history,managerIds:registry.managers.map(m=>m.id)}
}
export function verifyArtifacts(s,artifactsRoot) {
 if(s.schemaVersion!==2)return
 const allowed=fs.realpathSync(artifactsRoot)
 for(const [id,e]of Object.entries(s.evidence)){
  const candidate=path.resolve(allowed,e.artifactRef),actual=fs.realpathSync(candidate)
  if(actual!==allowed&&!actual.startsWith(`${allowed}${path.sep}`))fail(`evidence ${id}: artifact escapes approved root`)
  if(fileHash(fs.readFileSync(actual))!==e.artifactSha256)fail(`evidence ${id}: artifact hash mismatch (${e.artifactRef})`)
 }
}
const semantic=s=>{if(!s)return null;const {revision:ignoredRevision,...facts}=s;void ignoredRevision;return digest(facts)}
export function assertTransition(before,after,{operation,reason,migrationReplay=false}={}) {
 const actions=['initialize','import_results','migrate','certify_regular','start_postseason','finalize','amend_finalized']
 if(!actions.includes(operation))fail(`unsupported operation ${operation}`)
 if(!before){if(operation!=='initialize'||after.schemaVersion!==2||after.lifecycle.phase!=='regular_season'||after.matchups.some(g=>g.status==='completed')||after.revision!==1)fail('initialization requires a new v2 season with zero completed games and revision 1');return}
 if(before.season!==after.season)fail('operation cannot change season identity')
 if(operation==='initialize')fail('season already exists; initialize cannot overwrite it')
 if(operation==='migrate'){
  if(migrationReplay&&before.schemaVersion===2&&canonicalString(before)===canonicalString(after))return
  if(before.schemaVersion!=null||after.schemaVersion!==2||before.season!==2026||after.revision!==1||after.lifecycle.phase!=='regular_season')fail('migration supports only the existing unversioned 2026 snapshot, without certification/finalization')
  if(canonicalString(before.seasonTeams)!==canonicalString(after.seasonTeams)||canonicalString(before.matchups.map(g=>({week:g.week,home:g.home,away:g.away})))!==canonicalString(after.matchups.map(g=>({week:g.week,home:g.home,away:g.away})))||before.completedThroughWeek!==after.completedThroughWeek)fail('migration changed identities, schedule, scores or completion information')
  for(const row of before.standings){const r=after.standings.find(t=>t.managerId===row.managerId);for(const [k,v]of Object.entries(row))if(canonicalString(v)!==canonicalString(r?.[k]))fail(`migration changed standing ${row.managerId}.${k}`)}
  return
 }
 if(before.schemaVersion!==after.schemaVersion)fail('use explicit migration; import cannot change schemaVersion')
 if(before.schemaVersion==null&&LEGACY_COMPLETED_SEASONS.includes(before.season)){if(operation!=='import_results'||semantic(before)!==semantic(after))fail('Legacy snapshot changes require separate historical review/migration; unchanged file replays remain supported');return}
 if(before.schemaVersion!==2){if(operation!=='import_results'||before.season!==2026||after.seasonStatus!=='in_progress'||canonicalString(before.podium)!==canonicalString(after.podium)||before.regularSeasonStartWeek!==after.regularSeasonStartWeek||before.regularSeasonEndWeek!==after.regularSeasonEndWeek)fail('unversioned compatibility permits only reviewed 2026 weekly results; lifecycle actions require migration');return}
 const previous=before.lifecycle.phase,next=after.lifecycle.phase
 if(operation==='import_results'&&previous==='finalized')fail('finalized results require explicit amend_finalized action')
 const routes={import_results:[previous,previous],certify_regular:['regular_season','postseason_pending'],start_postseason:['postseason_pending','postseason'],finalize:[['postseason_pending','postseason'],'finalized'],amend_finalized:['finalized','finalized']}
 const route=routes[operation]
 if(!route||!(Array.isArray(route[0])?route[0].includes(previous):route[0]===previous)||route[1]!==next)fail(`illegal transition ${previous} → ${next} for ${operation}`)
 if(operation==='amend_finalized'&&!reason?.trim())fail('finalized amendments require a recorded reason')
 const core=s=>{const c=configurationFacts(s);return {...c,competition:{...c.competition,placementPolicy:null,unresolvedRules:[]}}}
 if(canonicalString(core(before))!==canonicalString(core(after))||canonicalString(scheduleFacts(before))!==canonicalString(scheduleFacts(after))||canonicalString(before.seasonTeams)!==canonicalString(after.seasonTeams))fail('existing configuration, roster and regular schedule are protected; use a separately reviewed migration')
 if(semantic(before)!==semantic(after)&&after.revision!==before.revision+1)fail(`stale revision: expected candidate revision ${before.revision+1}`)
 if(semantic(before)===semantic(after)&&![before.revision,before.revision+1].includes(after.revision))fail('stale revision on replay')
}
export function prepareImport(root,candidate,{operation='import_results',reason,registryCandidate,artifactsRoot=root,checkArtifacts=true}={}) {
 const configuration=readLiveConfiguration(root)
 assertSeasonConfiguration(candidate,configuration)
 const original=readRepository(root),before=original.history[candidate.season],next=structuredClone(candidate)
 const registry=registryCandidate??original.registry
 for(const manager of original.registry.managers)if(canonicalString(registry.managers.find(m=>m.id===manager.id))!==canonicalString(manager))fail('existing manager mappings/aliases cannot change')
 if(new Set(registry.managers.map(m=>m.id)).size!==registry.managers.length||registry.managers.some(m=>!m.id||!m.displayName||!Array.isArray(m.aliases)))fail('invalid registry additions')
 if(registryCandidate&&operation!=='initialize')fail('registry additions are only supported with reviewed initialization')
 const replayRecord=operation==='migrate'&&before?.schemaVersion===2?verifiedMigrationReplay(root,next):null
 assertTransition(before,next,{operation,reason,migrationReplay:Boolean(replayRecord)})
 const managerIds=registry.managers.map(m=>m.id)
 const report=validateSeasonData(next,{managerIds})
 buildHistoryScopes({...original.history,[next.season]:next},{managerIds})
 if(checkArtifacts)verifyArtifacts(next,artifactsRoot)
 const replay=Boolean(before&&semantic(before)===semantic(next)),actual=replay?before:next
 const changes=[]
 for(const g of before?.matchups??[]){const updated=actual.matchups.find(n=>matchupIdentity(actual.season,n)===matchupIdentity(before.season,g));const complete=before.schemaVersion===2?g.status==='completed':LEGACY_COMPLETED_SEASONS.includes(before.season)||g.week<=before.completedThroughWeek;if(complete&&(!updated||canonicalString(resultFacts({...g,id:g.id??`${g.week}`}))!==canonicalString(resultFacts({...updated,id:g.id??`${g.week}`}))||(before.schemaVersion===2?updated.status!=='completed':updated.week>actual.completedThroughWeek)))changes.push({week:g.week,managerIds:[g.home.managerId,g.away.managerId],before:g,after:updated??null})}
 const file=path.join('src/data/history/seasons',`${actual.season}.json`),previousBytes=before?fs.readFileSync(path.join(root,file),'utf8'):null
 const files=[{file,before:previousBytes,after:replay?previousBytes:seasonBytes(actual)}]
 if(registryCandidate)files.unshift({file:'src/data/history/managers.json',before:fs.readFileSync(path.join(root,'src/data/history/managers.json'),'utf8'),after:seasonBytes(registry)})
 const audit=auditState(root,actual.season)
 return withPublicationIntent({configuration,configurationIdentity:configuration.identity,changeKind:classifyChange(before,next),auditHead:audit.head,auditCount:audit.records.length,migrationId:replayRecord?.migrationId??(operation==='migrate'?migrationIdentity(actual.season,fileHash(previousBytes),fileHash(files.at(-1).after),configuration.identity):null),operation,reason:reason??null,season:actual.season,expectedRevision:before?.revision??null,baseSha256:previousBytes==null?null:fileHash(previousBytes),candidateSha256:fileHash(files.at(-1).after),noop:files.every(f=>f.before===f.after),corrections:changes,report,beforeReport:before?validateSeasonData(before,{managerIds}):null,files,registryBaseSha256:fileHash(fs.readFileSync(path.join(root,'src/data/history/managers.json'))),registryCandidateSha256:registryCandidate?fileHash(seasonBytes(registry)):null,artifactsRoot,root})
}
export function writeImportPreview(plan,out) {
 out=path.resolve(out);if(out===path.join(plan.root,'src')||out.startsWith(`${path.join(plan.root,'src')}${path.sep}`))fail('Review artifacts must be outside src; preview files must never enter the application data glob')
 fs.mkdirSync(out,{recursive:true})
 const realOut=fs.realpathSync(out),sourceRoot=fs.realpathSync(path.join(plan.root,'src'));if(realOut===sourceRoot||realOut.startsWith(`${sourceRoot}${path.sep}`))fail('Review artifacts must be outside src, including through symlinks')
 const candidate=path.join(out,`${plan.season}.candidate.json`);fs.writeFileSync(candidate,plan.files.at(-1).after)
 const diffs=[]
 for(const [i,f]of plan.files.entries()){const a=path.join(out,`${i}.before`),b=path.join(out,`${i}.after`);fs.writeFileSync(a,f.before??'');fs.writeFileSync(b,f.after);const r=spawnSync('diff',['-u','--label',`a/${f.file}`,'--label',`b/${f.file}`,a,b],{encoding:'utf8'});if(r.status>1||r.error)fail('cannot create review diff');diffs.push(r.stdout);if(f.before!==null&&!plan.noop){const archive=path.join(out,`before-${fileHash(f.before)}.json`);if(fs.existsSync(archive)&&fileHash(fs.readFileSync(archive))!==fileHash(f.before))fail('immutable before-image archive conflict');if(!fs.existsSync(archive))fs.writeFileSync(archive,f.before)};fs.unlinkSync(a);fs.unlinkSync(b)}
 fs.writeFileSync(path.join(out,'canonical.diff'),diffs.join('\n'))
 const {files,root,artifactsRoot,...receipt}=plan;void files;void root;void artifactsRoot
 fs.writeFileSync(path.join(out,'review.template.json'),seasonBytes({writeSetIdentity:plan.writeSetIdentity,configurationIdentity:plan.configurationIdentity,auditHead:plan.auditHead,migrationId:plan.migrationId,operation:plan.operation,season:plan.season,expectedRevision:plan.expectedRevision,baseSha256:plan.baseSha256,candidateSha256:plan.candidateSha256,registryBaseSha256:plan.registryBaseSha256,registryCandidateSha256:plan.registryCandidateSha256,sourceManifestSha256:plan.sourceArtifacts?.length?digest(plan.sourceArtifacts):null,approvedBy:null,approvedAt:null,reason:plan.reason,allowCorrections:false,offline:false}));
 fs.writeFileSync(path.join(out,'reconciliation.json'),seasonBytes(receipt));fs.writeFileSync(path.join(out,'reconciliation.md'),`# ${plan.operation} ${plan.season} — ${plan.noop?'idempotent no-op':'DRY RUN'}\n\n${formatValidationReport(plan.report)}\n\nRetroactive corrections: ${plan.corrections.length}\n\nBase SHA: ${plan.baseSha256}\nCandidate SHA: ${plan.candidateSha256}\nExpected revision: ${plan.expectedRevision}\n`)
 const correctionLines=plan.corrections.map(c=>`- Week ${c.week}, ${c.managerIds.join(' vs ')}: ${c.before.home.score}–${c.before.away.score} → ${c.after?`${c.after.home.score}–${c.after.away.score} (${c.after.status??'cutoff-based'})`:'removed'}`)
 fs.appendFileSync(path.join(out,'reconciliation.md'),`\n## Before\n\n${plan.beforeReport?formatValidationReport(plan.beforeReport):'No previous season'}\n\n## Review details\n\nReason: ${plan.reason??'not supplied'}\n\n${correctionLines.join('\n')||'No retroactive scoring corrections.'}\n\nChanged files: ${plan.files.filter(f=>f.before!==f.after).map(f=>f.file).join(', ')||'none'}\n`)
 return candidate
}
const journalDirectory=root=>path.join(root,'.season-import-transaction')
function atomicWrite(file,bytes){fs.mkdirSync(path.dirname(file),{recursive:true});const tmp=`${file}.season-import-tmp`;try{const fd=fs.openSync(tmp,'wx');try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}fs.renameSync(tmp,file);const parent=fs.openSync(path.dirname(file),'r');try{fs.fsyncSync(parent)}finally{fs.closeSync(parent)}}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}}
export function recoverPublication(root,{ownedLock=false}={}){
 const lockPath=path.join(root,'.season-import.lock')
 if(fs.existsSync(lockPath)&&!ownedLock){const pid=Number(fs.readFileSync(lockPath,'utf8'));if(Number.isInteger(pid)&&pid>0){try{process.kill(pid,0);fail('publisher is still running; recovery requires stopped consumers/publisher')}catch(e){if(e.code!=='ESRCH')throw e}}}
 const directory=journalDirectory(root),manifest=path.join(directory,'manifest.json')
 if(!fs.existsSync(manifest))fail('no recovery journal; inspect stale lock/temp files before manual cleanup')
 const record=parseNumericJSON(fs.readFileSync(manifest,'utf8'))
 if(!ownedLock)verifyLiveConfiguration(root,record.configuration)
 for(const f of record.files){const file=path.resolve(root,f.file);if(!file.startsWith(`${path.resolve(root)}/src/data/history/`)&&!/^\.season-import-audit\/\d+\/\d{6}-[a-f0-9]{64}\.json$/.test(f.file))fail('invalid recovery path');const now=fs.existsSync(file)?fileHash(fs.readFileSync(file)):null;if(now!==f.beforeHash&&now!==f.afterHash)fail(`recovery blocked by external changes: ${f.file}`);if(f.beforeHash!==null){const i=record.files.indexOf(f);if(fileHash(fs.readFileSync(path.join(directory,`${i}.before`)))!==f.beforeHash)fail('recovery backup hash mismatch')}}
 for(const [i,f]of record.files.entries()){const file=path.join(root,f.file),temp=`${file}.season-import-tmp`;if(fs.existsSync(temp))fs.unlinkSync(temp);if(f.beforeHash===null){if(fs.existsSync(file))fs.unlinkSync(file)}else{const bytes=fs.readFileSync(path.join(directory,`${i}.before`));if(fileHash(bytes)!==f.beforeHash)fail('recovery backup hash mismatch');atomicWrite(file,bytes)}}
 fs.rmSync(directory,{recursive:true});const lock=path.join(root,'.season-import.lock');if(fs.existsSync(lock))fs.unlinkSync(lock)
 return {recovered:true,files:record.files.map(f=>f.file)}
}
export function applyImport(plan,review,{fault}={}) {
 for(const key of['operation','season','expectedRevision','baseSha256','candidateSha256','auditHead','migrationId','configurationIdentity','writeSetIdentity'])if(review[key]!==plan[key])fail(`review mismatch: ${key}`)
 if(typeof review.approvedBy!=='string'||!review.approvedBy.trim()||!isUtcTimestamp(review.approvedAt))fail('explicit apply requires reviewed approvedBy/approvedAt')
 if(plan.corrections.length&&(!review.allowCorrections||!(review.reason??plan.reason)?.trim()))fail('retroactive corrections require allowCorrections review and a reason')
 if(review.registryBaseSha256!==plan.registryBaseSha256||review.registryCandidateSha256!==plan.registryCandidateSha256)fail('review must bind registry base and proposed additions')
 if(plan.sourceArtifacts?.length){if(review.sourceManifestSha256!==digest(plan.sourceArtifacts))fail('review must bind FRB source artifact manifest');for(const a of plan.sourceArtifacts)if(fileHash(fs.readFileSync(a.file))!==a.sha256)fail('FRB source changed since dry run')}
 if(plan.operation==='amend_finalized'&&review.reason!==plan.reason)fail('amendment reason must match review')
 if(fileHash(plan.files.at(-1).after)!==plan.candidateSha256)fail('candidate bytes changed after review')
 const allowed=new Set([`src/data/history/seasons/${plan.season}.json`,'src/data/history/managers.json']);if(plan.files.some(f=>!allowed.has(f.file))||new Set(plan.files.map(f=>f.file)).size!==plan.files.length)fail('invalid publication paths')
 verifyLiveConfiguration(plan.root,plan.configuration)
 const intent=withPublicationIntent(plan)
 if(intent.writeSetIdentity!==plan.writeSetIdentity||canonicalString(intent.publicationIntent)!==canonicalString(plan.publicationIntent))fail('publication write set changed after review')
 const {writes:changed,record}=resolvePublicationWrites(plan,review)
 if(changed.length>1&&review.offline!==true)fail('multi-file publication requires offline consumer maintenance; independent renames are not atomic (complete write set includes audit receipt)')
 const lock=path.join(plan.root,'.season-import.lock'),directory=journalDirectory(plan.root)
 if(fs.existsSync(directory))fail('unfinished publication journal exists; explicit recovery required')
 const fd=fs.openSync(lock,'wx');fs.writeFileSync(fd,String(process.pid));fs.closeSync(fd)
 let journal=false
 try{
  verifyLiveConfiguration(plan.root,plan.configuration)
  if(fileHash(fs.readFileSync(path.join(plan.root,'src/data/history/managers.json')))!==plan.registryBaseSha256)fail('stale registry snapshot')
  for(const f of plan.files){const file=path.join(plan.root,f.file),current=fs.existsSync(file)?fs.readFileSync(file,'utf8'):null;if(current!==f.before)fail(`stale canonical snapshot: ${f.file}`)}
  const candidate=parseNumericJSON(plan.files.at(-1).after),registry=parseNumericJSON(plan.files.find(f=>f.file.endsWith('managers.json'))?.after??fs.readFileSync(path.join(plan.root,'src/data/history/managers.json'),'utf8'))
  const current=readRepository(plan.root);const audit=auditState(plan.root,plan.season);if(audit.head!==plan.auditHead||audit.records.length!==plan.auditCount)fail('stale publication audit head');if(plan.operation==='rollback_migration'){const checked=prepareRollback(plan.root,{migrationId:plan.migrationId,expectedRevision:plan.expectedRevision,currentSha256:plan.migratedSha256});if(checked.candidateSha256!==plan.candidateSha256||checked.auditHead!==plan.auditHead)fail('rollback plan changed')}else assertTransition(current.history[candidate.season],candidate,{operation:plan.operation,reason:plan.reason,migrationReplay:plan.operation==='migrate'&&current.history[candidate.season]?.schemaVersion===2?Boolean(verifiedMigrationReplay(plan.root,candidate)):false});for(const manager of current.registry.managers)if(canonicalString(registry.managers.find(m=>m.id===manager.id))!==canonicalString(manager))fail('review cannot change existing identities');
  validateVersionedOrCompatibility(candidate,registry.managers.map(m=>m.id));verifyArtifacts(candidate,plan.artifactsRoot)
  const all=readRepository(plan.root).history;buildHistoryScopes({...all,[candidate.season]:candidate},{managerIds:registry.managers.map(m=>m.id)})
  if(!changed.length)return {applied:false,noop:true}
  if(candidate.schemaVersion===2)for(const e of Object.values(candidate.evidence)){const source=fs.realpathSync(path.resolve(plan.artifactsRoot,e.artifactRef));if(changed.some(f=>path.resolve(plan.root,f.file)===source))fail('Archive provenance outside publication targets before apply')}
  if(plan.registryCandidateSha256!=null&&fileHash(plan.files.find(f=>f.file.endsWith('managers.json')).after)!==plan.registryCandidateSha256)fail('registry bytes changed after review')
  const auditFile=changed.at(-1).file;if(fs.existsSync(path.join(plan.root,auditFile)))fail('publication audit record already exists')
  fs.mkdirSync(directory)
  for(const [i,f]of changed.entries())if(f.before!==null)atomicWrite(path.join(directory,`${i}.before`),f.before)
  atomicWrite(path.join(directory,'manifest.json'),seasonBytes({operation:plan.operation,season:plan.season,reason:plan.reason,review,configuration:plan.configuration,writeSetIdentity:plan.writeSetIdentity,files:changed.map(f=>({file:f.file,beforeHash:f.before===null?null:fileHash(f.before),afterHash:fileHash(f.after)}))}));journal=true
  for(const [i,f]of changed.entries()){fault?.('beforeWrite',i);verifyLiveConfiguration(plan.root,plan.configuration);atomicWrite(path.join(plan.root,f.file),f.after);fault?.('afterWrite',i);verifyLiveConfiguration(plan.root,plan.configuration)}
  fault?.('beforeReceipt',changed.length)
  verifyLiveConfiguration(plan.root,plan.configuration)
  fs.rmSync(directory,{recursive:true});journal=false
  return {applied:true,noop:false,files:changed.map(f=>f.file),auditId:record.id,migrationId:plan.migrationId,publicationFiles:changed.map(f=>f.file),review}
 }catch(error){if(journal){try{recoverPublication(plan.root,{ownedLock:true});journal=false}catch(recovery){throw new Error(`${error.message}; recovery required: ${recovery.message}`)}}throw error}
 finally{if(fs.existsSync(lock))fs.unlinkSync(lock)}
}
function validateVersionedOrCompatibility(s,managerIds){if(s.schemaVersion===2)validateVersionedSeason(s,{managerIds});validateSeasonData(s,{managerIds})}

// Successful rollback is distinct from recovery of an unfinished journal.
export function prepareRollback(root,{migrationId,expectedRevision,currentSha256}={}) {
 if(!/^[a-f0-9]{64}$/.test(migrationId??'')||!Number.isInteger(expectedRevision)||expectedRevision<1||!/^[a-f0-9]{64}$/.test(currentSha256??''))fail('rollback requires migration identity, original migrated revision and content hash')
 const configuration=readLiveConfiguration(root)
 const original=readRepository(root),season=2026,audit=auditState(root,season),last=audit.records.at(-1)
 const migration=audit.records.findLast(r=>r.operation==='migrate'&&r.migrationId===migrationId)
 if(!migration)fail('verified migration snapshot missing or incorrect migration identity')
 if(!migration.configurationIdentity||migration.configurationIdentity!==configuration.identity)fail('rollback live configuration drift or missing reviewed binding')
 const currentBytes=fs.readFileSync(path.join(root,'src/data/history/seasons/2026.json'),'utf8')
 if(currentSha256!==migration.afterHash||expectedRevision!==parseNumericJSON(migration.after).revision)fail('rollback expected current revision/hash does not match migration')
 if(fileHash(fs.readFileSync(path.join(root,'src/data/history/managers.json')))!==migration.registryHash)fail('rollback registry has changed')
 const replay=last.operation==='rollback_migration'&&last.migrationId===migrationId&&fileHash(currentBytes)===migration.beforeHash
 if(!replay&&(last.id!==migration.id||fileHash(currentBytes)!==migration.afterHash||original.history[season].revision!==expectedRevision))fail('unsafe rollback: subsequent revision or canonical content changed')
 const restored=parseNumericJSON(migration.before),managerIds=original.managerIds
 const report=validateSeasonData(restored,{managerIds});buildHistoryScopes({...original.history,[season]:restored},{managerIds})
 return withPublicationIntent({configuration,configurationIdentity:configuration.identity,migratedSha256:migration.afterHash,operation:'rollback_migration',season,reason:'Restore verified pre-migration snapshot',expectedRevision,baseSha256:fileHash(currentBytes),candidateSha256:migration.beforeHash,registryBaseSha256:migration.registryHash,registryCandidateSha256:null,noop:replay,corrections:[],report,beforeReport:validateSeasonData(original.history[season],{managerIds}),files:[{file:'src/data/history/seasons/2026.json',before:currentBytes,after:migration.before}],root,artifactsRoot:root,auditHead:audit.head,auditCount:audit.records.length,migrationId})
}

function verifiedMigrationReplay(root,candidate){
 const audit=auditState(root,candidate.season),last=audit.records.at(-1),targetHash=fileHash(seasonBytes(candidate))
 const current=fs.readFileSync(path.join(root,`src/data/history/seasons/${candidate.season}.json`),'utf8')
 if(!last?.configurationIdentity||last.configurationIdentity!==readLiveConfiguration(root).identity)fail('migration replay live configuration drift or missing reviewed binding')
 if(!last||last.operation!=='migrate'||last.afterHash!==targetHash||fileHash(current)!==last.afterHash)fail('stale or conflicting migration replay: verified migrated state no longer current')
 return last
}

export function classifyChange(before,after){
 if(!before)return 'initialization'
 if(semantic(before)===semantic(after))return 'identical'
 if(before.schemaVersion!==after.schemaVersion)return 'schema_migration'
 const statistics=s=>({games:s.matchups.map(g=>({...resultFacts({...g,id:g.id??matchupIdentity(s.season,g)}),status:g.status??(g.week<=s.completedThroughWeek?'completed':'scheduled')})),standings:s.standings.map(r=>({managerId:r.managerId,wins:r.wins,losses:r.losses,ties:r.ties,games:r.games,pointsFor:r.pointsFor,pointsAgainst:r.pointsAgainst}))})
 if(digest(statistics(before))!==digest(statistics(after)))return 'statistical'
 const lifecycleFacts=s=>({lifecycle:s.lifecycle,qualification:s.playoffQualification,podium:s.podium,placements:s.postseasonResults,standingsVerification:s.regularStandingsVerification})
 if(digest(lifecycleFacts(before))!==digest(lifecycleFacts(after)))return 'lifecycle'
 if(digest(before.evidence??null)!==digest(after.evidence??null))return 'evidence_only'
 return 'metadata'
}

function withPublicationIntent(plan){
 const files=plan.files.filter(f=>f.before!==f.after).map(f=>({file:f.file,beforeSha256:f.before===null?null:fileHash(f.before),afterSha256:fileHash(f.after)}))
 const receipt=files.length?{directory:`.season-import-audit/${plan.season}`,sequence:plan.auditCount+1,parent:plan.auditHead,filename:'SEQUENCE-SHA256(approved publication record).json'}:null
 const publicationIntent={version:1,canonicalFiles:files,auditReceipt:receipt,journal:files.length?'.season-import-transaction/manifest.json':null,staging:files.length?'one numbered before-image per existing changed file; same-directory .season-import-tmp per write; .season-import.lock':null}
 return {...plan,publicationIntent,writeSetIdentity:digest(publicationIntent),requiresOffline:files.length>0}
}
// Resolved BEFORE offline approval or any lock/journal/canonical write. The
// receipt hash/path depends on the filled review, so the preview binds its
// namespace/sequence/parent and exact canonical write hashes without a hash cycle.
export function resolvePublicationWrites(plan,review){
 const writes=plan.files.filter(f=>f.before!==f.after)
 if(!writes.length)return {writes:[],record:null}
 const {record,file}=publicationRecord(plan,review)
 return {writes:[...writes,{file,before:null,after:seasonBytes(record)}],record}
}

export function describePublicationWriteSet(plan,review){
 const {writes}=resolvePublicationWrites(plan,review)
 if(!writes.length)return {committedFiles:[],stagingFiles:[],requiresOffline:false}
 const staging=['.season-import.lock','.season-import-transaction/manifest.json','.season-import-transaction/manifest.json.season-import-tmp']
 for(const [i,f]of writes.entries()){
  staging.push(`${f.file}.season-import-tmp`)
  if(f.before!==null)staging.push(`.season-import-transaction/${i}.before`,`.season-import-transaction/${i}.before.season-import-tmp`)
 }
 return {committedFiles:writes.map(f=>({file:f.file,beforeSha256:f.before===null?null:fileHash(f.before),afterSha256:fileHash(f.after)})),stagingFiles:staging,requiresOffline:writes.length>1}
}
