import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {migrationCandidate} from '../../scripts/history/migrate-season.mjs'
import {prepareImport,applyImport} from '../../scripts/history/import-transaction.mjs'
import {review} from './importFixtures.mjs'
export function migrationRepository(){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'clownsters-migration-')),archive=path.join(root,'archive')
 fs.cpSync('src/data/history',path.join(root,'src/data/history'),{recursive:true})
 fs.mkdirSync(path.join(root,'src/config'),{recursive:true});fs.copyFileSync('src/config/playoffs2026.js',path.join(root,'src/config/playoffs2026.js'))
 const candidate=migrationCandidate(process.cwd(),archive),plan=prepareImport(root,candidate,{operation:'migrate',artifactsRoot:archive})
 const original=fs.readFileSync(path.join(root,'src/data/history/seasons/2026.json'),'utf8')
 return {root,archive,candidate,plan,original,apply:()=>applyImport(plan,review(plan))}
}
