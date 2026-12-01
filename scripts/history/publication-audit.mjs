import {parseNumericJSON} from '../../src/utils/decimal.js'
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {digest} from '../../src/utils/seasonContract.js'
const hash=b=>createHash('sha256').update(b).digest('hex')
export const migrationIdentity=(season,beforeHash,afterHash,configurationIdentity)=>digest(configurationIdentity?{kind:'season-schema-migration-v2',season,beforeHash,afterHash,configurationIdentity}:{kind:'season-schema-migration-v1',season,beforeHash,afterHash})
export const auditDirectory=(root,season)=>path.join(root,'.season-import-audit',String(season))
export function auditState(root,season){
 const directory=auditDirectory(root,season),records=[];let head=null
 if(fs.existsSync(directory))for(const file of fs.readdirSync(directory).sort()){
  if(!/^\d{6}-[a-f0-9]{64}\.json$/.test(file))throw new Error('Publication audit: unexpected record filename')
  const record=parseNumericJSON(fs.readFileSync(path.join(directory,file),'utf8')),{id,...facts}=record
  if(id!==digest(facts)||file!==`${String(records.length+1).padStart(6,'0')}-${id}.json`||record.parent!==head||record.season!==season||record.sequence!==records.length+1||hash(record.after)!==record.afterHash||(record.before===null?record.beforeHash!==null:hash(record.before)!==record.beforeHash))throw new Error('Publication audit: corrupt record, snapshot or chain')
  if(record.writeSetIdentity&&digest(record.publicationIntent)!==record.writeSetIdentity)throw new Error('Publication audit: corrupt write-set binding')
  if(record.operation==='migrate'&&record.migrationId!==migrationIdentity(season,record.beforeHash,record.afterHash,record.configurationIdentity))throw new Error('Publication audit: incorrect migration identity')
  records.push(record);head=id
 }
 return {head,records}
}
export function publicationRecord(plan,review){
 const after=plan.files.at(-1).after,before=plan.files.at(-1).before
 const facts={version:1,writeSetIdentity:plan.writeSetIdentity,publicationIntent:plan.publicationIntent,sequence:plan.auditCount+1,parent:plan.auditHead,configuration:plan.configuration,configurationIdentity:plan.configurationIdentity,operation:plan.operation,changeKind:plan.changeKind??plan.operation,season:plan.season,migrationId:plan.migrationId??null,beforeHash:before===null?null:hash(before),afterHash:hash(after),before,after,expectedRevision:plan.expectedRevision,registryHash:plan.registryBaseSha256,review,sourceArtifacts:plan.sourceArtifacts??[]}
 const id=digest(facts),record={id,...facts}
 return {record,file:path.join('.season-import-audit',String(plan.season),`${String(facts.sequence).padStart(6,'0')}-${id}.json`)}
}
