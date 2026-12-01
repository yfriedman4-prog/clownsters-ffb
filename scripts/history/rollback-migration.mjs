import {parseNumericJSON} from '../../src/utils/decimal.js'
import fs from 'node:fs'
import path from 'node:path'
import {options} from './cli-options.mjs'
import {prepareRollback,writeImportPreview,applyImport} from './import-transaction.mjs'
try{
 const opt=options(),root=path.resolve(opt.root)
 const plan=prepareRollback(root,{migrationId:opt['migration-id'],expectedRevision:Number(opt['expected-revision']),currentSha256:opt['current-sha256']})
 writeImportPreview(plan,path.resolve(opt.out??'/tmp/clownsters-rollback-review'))
 if(opt.apply){if(!opt.review)throw new Error('--apply requires --review');console.log(JSON.stringify(applyImport(plan,parseNumericJSON(fs.readFileSync(opt.review,'utf8')))))}else console.log(JSON.stringify({dryRun:true,noop:plan.noop,migrationId:plan.migrationId,baseSha256:plan.baseSha256,candidateSha256:plan.candidateSha256}))
}catch(e){console.error(e.message);process.exitCode=1}
