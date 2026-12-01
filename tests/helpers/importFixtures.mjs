import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {fileHash,seasonBytes} from '../../scripts/history/import-transaction.mjs'
import {fixtureManagers} from './lifecycleFixtures.mjs'
export function repository(){const root=fs.mkdtempSync(path.join(os.tmpdir(),'clownsters-lifecycle-'));fs.mkdirSync(path.join(root,'src/data/history/seasons'),{recursive:true});fs.mkdirSync(path.join(root,'data-import'));fs.writeFileSync(path.join(root,'data-import/fixture.txt'),'Synthetic reviewed test evidence only\n');fs.writeFileSync(path.join(root,'src/data/history/managers.json'),seasonBytes({managers:fixtureManagers.map(id=>({id,displayName:id,aliases:[id],status:'active'}))}));fs.writeFileSync(path.join(root,'src/data/history/frb-hidden-mappings.json'),JSON.stringify({mappings:[]}));return root}
export function attach(s,root){const bytes=fs.readFileSync(path.join(root,'data-import/fixture.txt'));for(const e of Object.values(s.evidence)){e.artifactRef='data-import/fixture.txt';e.artifactSha256=fileHash(bytes)}return s}
export function writeSeason(root,s){fs.writeFileSync(path.join(root,`src/data/history/seasons/${s.season}.json`),seasonBytes(attach(s,root)))}
export const review=plan=>({auditHead:plan.auditHead,migrationId:plan.migrationId,operation:plan.operation,season:plan.season,expectedRevision:plan.expectedRevision,baseSha256:plan.baseSha256,candidateSha256:plan.candidateSha256,registryBaseSha256:plan.registryBaseSha256,registryCandidateSha256:plan.registryCandidateSha256,approvedBy:'test-reviewer',approvedAt:'2027-01-01T00:00:00Z',reason:plan.reason??'Synthetic test review',allowCorrections:true,offline:true})
