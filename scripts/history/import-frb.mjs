import {parseNumericJSON} from '../../src/utils/decimal.js'
import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {options} from './cli-options.mjs'
import {readRepository,prepareImport,writeImportPreview,applyImport,recoverPublication} from './import-transaction.mjs'
import {frbCandidate} from './frb-candidate.mjs'
import {formatValidationReport} from '../../src/utils/seasonValidation.js'
export function runImport(args){
 const opt=options(args),root=path.resolve(opt.root)
 if(opt.recover){if(!opt.apply)throw new Error('Recovery requires explicit --apply during stopped-consumer maintenance');return recoverPublication(root)}
 const {registry,history}=readRepository(root);let candidate,missingSourceMatchups=[],sourceArtifacts=[]
 if(opt.candidate)candidate=parseNumericJSON(fs.readFileSync(opt.candidate,'utf8'))
 else {
  const manifest=opt.manifest?parseNumericJSON(fs.readFileSync(opt.manifest,'utf8')):null,year=Number(opt.positionals[0]),base=manifest?.season??history[year]
  if(!base)throw new Error('Provide --candidate, or an existing season plus FRB directory; new seasons require v2 initialize')
  const directory=opt['source-dir']??path.join(root,'data-import/frb',opt.positionals[1]??String(base.season))
  const mappings=parseNumericJSON(fs.readFileSync(path.join(root,'src/data/history/frb-hidden-mappings.json'),'utf8')).mappings
  const result=frbCandidate({directory,base,registry,mappings,statuses:manifest?.statuses,throughWeek:opt['through-week'],partial:opt.partial});candidate=result.candidate;missingSourceMatchups=result.missingSourceMatchups;sourceArtifacts=result.sourceArtifacts
  if(candidate.schemaVersion===2&&history[candidate.season])candidate.revision=history[candidate.season].revision+1
 }
 const plan=prepareImport(root,candidate,{operation:opt.operation??'import_results',reason:opt.reason,registryCandidate:opt['registry-candidate']?parseNumericJSON(fs.readFileSync(opt['registry-candidate'],'utf8')):undefined,artifactsRoot:opt['artifacts-root']??root})
 plan.missingSourceMatchups=missingSourceMatchups;plan.sourceArtifacts=sourceArtifacts
 const out=path.resolve(opt.out??`/tmp/clownsters-import-${candidate.season}`);writeImportPreview(plan,out)
 console.log(formatValidationReport(plan.report));console.log(`Corrections: ${plan.corrections.length}; missing source fixtures: ${missingSourceMatchups.length}; ${plan.noop?'idempotent no-op':'dry-run candidate'}; report ${out}`)
 if(opt.apply){if(!opt.review)throw new Error('--apply requires --review <review.json>');return applyImport(plan,parseNumericJSON(fs.readFileSync(opt.review,'utf8')))}
 return {dryRun:true,plan}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{const result=runImport();if(result.applied)console.log('Applied reviewed candidate; no commit/push/deploy performed')}catch(e){console.error(e.message);process.exitCode=1}}
