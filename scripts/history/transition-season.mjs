import {parseNumericJSON} from '../../src/utils/decimal.js'
import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {options} from './cli-options.mjs'
import {readRepository,prepareImport,writeImportPreview,applyImport} from './import-transaction.mjs'
import {transitionSeason} from '../../src/utils/seasonTransitions.js'
export function runTransition(args){
 const opt=options(args),operation=opt.positionals[0],year=Number(opt.positionals[1]),root=path.resolve(opt.root),{history,managerIds}=readRepository(root)
 let candidate
 if(operation==='initialize'){
  if(!opt.candidate)throw new Error('initialize requires --candidate <new-v2-season.json>')
  candidate=parseNumericJSON(fs.readFileSync(opt.candidate,'utf8'));if(year&&candidate.season!==year)throw new Error('Candidate year mismatch')
 }else{
  if(!history[year]||!opt.manifest)throw new Error('Provide an existing year and --manifest <action-evidence.json>')
  const request=parseNumericJSON(fs.readFileSync(opt.manifest,'utf8'))
  if(request.expectedRevision!==history[year].revision)throw new Error(`Stale lifecycle revision: expected ${history[year].revision}`)
  candidate=transitionSeason(history[year],operation,{...request,reason:opt.reason??request.reason,managerIds})
 }
 const registryCandidate=opt['registry-candidate']?parseNumericJSON(fs.readFileSync(opt['registry-candidate'],'utf8')):undefined
 const plan=prepareImport(root,candidate,{operation,reason:opt.reason??(opt.manifest?parseNumericJSON(fs.readFileSync(opt.manifest,'utf8')).reason:undefined),registryCandidate,artifactsRoot:opt['artifacts-root']??root})
 const out=path.resolve(opt.out??`/tmp/clownsters-${operation}-${candidate.season}`);writeImportPreview(plan,out);console.log(`${operation}: validated dry run; report ${out}`)
 if(opt.apply){if(!opt.review)throw new Error('--apply requires --review <review.json>');return applyImport(plan,parseNumericJSON(fs.readFileSync(opt.review,'utf8')))}return {dryRun:true,plan}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{console.log(runTransition().applied?'Reviewed lifecycle action applied; no commit/push/deploy':'No canonical writes')}catch(e){console.error(e.message);process.exitCode=1}}
