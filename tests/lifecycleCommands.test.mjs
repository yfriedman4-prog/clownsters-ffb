import {buildHistoryScopes} from '../src/utils/historyScopes.js'
import {getManagerProfile} from '../src/utils/managerAnalytics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {completedRegular,initialized,finalReady,finalized,refresh,fixtureManagers as managerIds} from './helpers/lifecycleFixtures.mjs'
import {repository,attach,writeSeason,review} from './helpers/importFixtures.mjs'
import {seasonBytes,readRepository} from '../scripts/history/import-transaction.mjs'
const command=(script,args)=>spawnSync(process.execPath,[`scripts/history/${script}.mjs`,...args],{encoding:'utf8'})
const save=(root,name,value)=>{const file=path.join(root,name);fs.writeFileSync(file,seasonBytes(value));return file}
function approve(root,out){const receipt=JSON.parse(fs.readFileSync(path.join(out,'reconciliation.json')));return save(root,'review.json',review(receipt))}
test('initialize and certification CLI default to dry-run, require exact apply review, reject stale action revisions',()=>{
 const root=repository();try{
  const candidate=save(root,'init.json',attach(initialized(),root)),out=path.join(root,'preview')
  let r=command('transition-season',['initialize','2027','--root',root,'--candidate',candidate,'--out',out]);assert.equal(r.status,0,r.stderr);assert.equal(Object.keys(readRepository(root).history).length,0)
  r=command('transition-season',['initialize','2027','--root',root,'--candidate',candidate,'--out',out,'--apply']);assert.equal(r.status,1);assert.match(r.stderr,/review/)
  const s=completedRegular();s.lifecycle=initialized().lifecycle;refresh(s);writeSeason(root,s)
  const target=attach(completedRegular(),root),manifest=save(root,'cert.json',{expectedRevision:1,evidenceId:'regular_results',patch:{evidence:target.evidence}}),args=['certify_regular','2027','--root',root,'--manifest',manifest,'--out',out]
  r=command('transition-season',args);assert.equal(r.status,0,r.stderr);assert.equal(readRepository(root).history[2027].lifecycle.phase,'regular_season')
  r=command('transition-season',[...args,'--apply','--review',approve(root,out)]);assert.equal(r.status,0,r.stderr);assert.equal(readRepository(root).history[2027].lifecycle.phase,'postseason_pending')
  r=command('transition-season',args);assert.equal(r.status,1);assert.match(r.stderr,/Stale lifecycle revision/)
 }finally{fs.rmSync(root,{recursive:true,force:true})}
})
test('explicit finalization and reviewed amendment work on isolated copies, without duplicate achievements',()=>{
 const root=repository();try{
  writeSeason(root,finalReady());const target=attach(finalized(),root),out=path.join(root,'preview'),manifest=save(root,'final.json',{expectedRevision:1,evidenceId:'finalization',patch:{evidence:target.evidence}}),args=['finalize','2027','--root',root,'--manifest',manifest,'--out',out]
  let r=command('transition-season',args);assert.equal(r.status,0,r.stderr);assert.equal(readRepository(root).history[2027].lifecycle.phase,'postseason')
  r=command('transition-season',[...args,'--apply','--review',approve(root,out)]);assert.equal(r.status,0,r.stderr)
  const changed=readRepository(root).history[2027];changed.matchups[0].home.score=120;refresh(changed);attach(changed,root)
  const amend=save(root,'amend.json',{expectedRevision:2,reason:'Reviewed authoritative correction',evidenceId:'finalization',patch:{matchups:changed.matchups,standings:changed.standings,evidence:changed.evidence}}),amendArgs=['amend_finalized','2027','--root',root,'--manifest',amend,'--out',out]
  r=command('transition-season',amendArgs);assert.equal(r.status,0,r.stderr)
  r=command('transition-season',[...amendArgs,'--apply','--review',approve(root,out)]);assert.equal(r.status,0,r.stderr);assert.equal(readRepository(root).history[2027].revision,3)
  const history=readRepository(root).history,scopes=buildHistoryScopes(history,{managerIds});assert.equal(getManagerProfile(history,'max',{scopes}).career.championships,1)
 }finally{fs.rmSync(root,{recursive:true,force:true})}
})
