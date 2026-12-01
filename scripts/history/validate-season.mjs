import {parseNumericJSON} from '../../src/utils/decimal.js'
import fs from 'node:fs'
import path from 'node:path'
import {options} from './cli-options.mjs'
import {readRepository,verifyArtifacts} from './import-transaction.mjs'
import {validateSeasonData,formatValidationReport} from '../../src/utils/seasonValidation.js'
try{
 const opt=options(),{managerIds,history}=readRepository(opt.root),s=opt.candidate?parseNumericJSON(fs.readFileSync(path.resolve(opt.candidate),'utf8')):history[Number(opt.positionals[0])]
 if(!s)throw new Error('Usage: node scripts/history/validate-season.mjs <season> [--root path] [--candidate file] [--json]')
 const report=validateSeasonData(s,{managerIds});verifyArtifacts(s,opt['artifacts-root']??opt.root);console.log(opt.json?JSON.stringify(report,null,2):`${formatValidationReport(report)}\nValidation PASSED`)
}catch(e){console.error(e.message);process.exitCode=1}
