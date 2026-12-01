import fs from 'node:fs'
import path from 'node:path'
import {parseArgs} from 'node:util'
import {parseScoringJSON} from '../../src/utils/scoringCents.js'
import {validateSeasonData} from '../../src/utils/seasonValidation.js'
try {
  const {values,positionals}=parseArgs({allowPositionals:true,options:{root:{type:'string',default:process.cwd()},candidate:{type:'string'}}})
  const root=path.resolve(values.root),file=values.candidate??path.join(root,`src/data/history/seasons/${Number(positionals[0])}.json`)
  const season=parseScoringJSON(fs.readFileSync(file,'utf8')),registry=parseScoringJSON(fs.readFileSync(path.join(root,'src/data/history/managers.json'),'utf8'))
  console.log(JSON.stringify(validateSeasonData(season,{managerIds:registry.managers.map(m=>m.id)}),null,2))
  console.log('Validation PASSED')
} catch(error){console.error(error.message);process.exitCode=1}
