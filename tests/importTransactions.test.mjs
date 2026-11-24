import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {prepareImport,applyImport,recoverPublication,readRepository,writeImportPreview,seasonBytes} from '../scripts/history/import-transaction.mjs'
import {initialized,refresh} from './helpers/lifecycleFixtures.mjs'
import {repository,attach,writeSeason,review} from './helpers/importFixtures.mjs'
const clean=root=>fs.rmSync(root,{recursive:true,force:true})
test('imports are dry-run candidates first, revision/hash checked and idempotent; reviewed corrections recompute once',()=>{
 const root=repository();try{
  const s=attach(initialized(),root),plan=prepareImport(root,s,{operation:'initialize'});writeImportPreview(plan,path.join(root,'preview'));assert.equal(fs.existsSync(path.join(root,'src/data/history/seasons/2027.json')),false)
  applyImport(plan,review(plan));const next=readRepository(root).history[2027];next.matchups[0].status='completed';next.matchups[0].home.score=0;next.matchups[0].away.score=0;next.revision++;refresh(next);attach(next,root)
  const imported=prepareImport(root,next);assert.equal(imported.report.teamGameObservations,2);applyImport(imported,review(imported))
  const replay=prepareImport(root,next);assert.equal(replay.noop,true);assert.equal(applyImport(replay,review(replay)).noop,true)
  const correction=structuredClone(next);correction.matchups[0].home.score=12;correction.revision++;refresh(correction);attach(correction,root)
  const changed=prepareImport(root,correction,{reason:'Authoritative scoring correction'});assert.equal(changed.corrections.length,1)
  assert.throws(()=>applyImport(changed,{...review(changed),allowCorrections:false}),/corrections/)
  applyImport(changed,review(changed));assert.equal(readRepository(root).history[2027].revision,3)
  assert.throws(()=>applyImport(imported,review(imported)),/stale/)
 }finally{clean(root)}
})
test('invalid candidate, tampered review, missing provenance and publication errors leave canonical bytes unchanged',()=>{
 const root=repository();try{
  writeSeason(root,initialized());const file=path.join(root,'src/data/history/seasons/2027.json'),before=fs.readFileSync(file,'utf8'),s=JSON.parse(before);s.revision=2;s.matchups[0].status='completed';s.matchups[0].home.score=110;s.matchups[0].away.score=100;refresh(s);attach(s,root)
  const bad=structuredClone(s);bad.standings[0].pointsFor=1;assert.throws(()=>prepareImport(root,bad),/reconcile/)
  const plan=prepareImport(root,s);fs.symlinkSync(path.join(root,'src/data/history/seasons'),path.join(root,'preview-alias'),'dir');assert.throws(()=>writeImportPreview(plan,path.join(root,'preview-alias')),/outside src/);assert.equal(fs.existsSync(path.join(root,'src/data/history/seasons/2027.candidate.json')),false);assert.throws(()=>applyImport(plan,{...review(plan),candidateSha256:'fake'}),/review mismatch/)
  fs.appendFileSync(path.join(root,'data-import/fixture.txt'),'changed');assert.throws(()=>applyImport(plan,review(plan)),/hash mismatch/);fs.writeFileSync(path.join(root,'data-import/fixture.txt'),'Synthetic reviewed test evidence only\n')
  assert.throws(()=>applyImport(plan,review(plan),{fault:stage=>{if(stage==='afterWrite')throw new Error('simulated I/O failure')}}),/I\/O/)
  assert.equal(fs.readFileSync(file,'utf8'),before);assert.equal(fs.existsSync(path.join(root,'.season-import-transaction')),false)
 }finally{clean(root)}
})
test('interrupted process leaves a recoverable journal; explicit recovery restores previous snapshot',()=>{
 const root=repository();try{
  const s=attach(initialized(),root),file=path.join(root,'candidate.json');fs.writeFileSync(file,seasonBytes(s))
  const code=`import fs from 'node:fs';import {prepareImport,applyImport} from './scripts/history/import-transaction.mjs';import {review} from './tests/helpers/importFixtures.mjs';const p=prepareImport(process.argv[1],JSON.parse(fs.readFileSync(process.argv[2])),{operation:'initialize'});applyImport(p,review(p),{fault:s=>{if(s==='afterWrite')process.exit(66)}})`
  const result=spawnSync(process.execPath,['--input-type=module','-e',code,root,file],{cwd:process.cwd(),encoding:'utf8'});assert.equal(result.status,66,result.stderr)
  assert.ok(fs.existsSync(path.join(root,'.season-import-transaction/manifest.json')))
  fs.writeFileSync(path.join(root,'src/data/history/seasons/2027.json.season-import-tmp'),'interrupted write')
  recoverPublication(root);assert.equal(fs.existsSync(path.join(root,'src/data/history/seasons/2027.json.season-import-tmp')),false);assert.equal(fs.existsSync(path.join(root,'src/data/history/seasons/2027.json')),false)
 }finally{clean(root)}
})
test('new manager plus season requires bound review/offline maintenance and rolls back multi-file failure',()=>{
 const root=repository();try{
  const {registry}=readRepository(root);registry.managers.push({id:'rookie',displayName:'New manager',aliases:['Rookie'],status:'active'})
  const s=initialized();s.seasonTeams[3]={managerId:'rookie',teamName:'Rookie team'};for(const g of s.matchups)for(const side of[g.home,g.away])if(side.managerId==='yaron')side.managerId='rookie';s.matchups.forEach(g=>g.id=`2027:${g.week}:${[g.home.managerId,g.away.managerId].sort().join(':')}`);refresh(s);attach(s,root)
  const plan=prepareImport(root,s,{operation:'initialize',registryCandidate:registry}),original=fs.readFileSync(path.join(root,'src/data/history/managers.json'),'utf8')
  assert.throws(()=>applyImport(plan,{...review(plan),offline:false}),/not atomic/)
  assert.throws(()=>applyImport(plan,review(plan),{fault:(stage,i)=>{if(stage==='afterWrite'&&i===0)throw new Error('second-file failure')}}),/failure/)
  assert.equal(fs.readFileSync(path.join(root,'src/data/history/managers.json'),'utf8'),original)
  applyImport(plan,review(plan));assert.equal(readRepository(root).managerIds.includes('rookie'),true)
 }finally{clean(root)}
})
