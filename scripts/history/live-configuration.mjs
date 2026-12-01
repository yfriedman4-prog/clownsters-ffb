import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {digest,canonicalString} from '../../src/utils/seasonContract.js'
import {parseNumericJSON} from '../../src/utils/decimal.js'
const fail=m=>{throw new Error(`Live configuration: ${m}`)}
// This application currently has one standalone literal rules module. Parse that
// closed form, never evaluate arbitrary JS or silently ignore imports/dependencies.
function literalRules(source){
 const lexer=/\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\[\s\S]|[^"\\])*"|'[^'\\\r\n]*'|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|[A-Za-z_$][\w$]*|[{}\[\]:,.();=]/y
 const tokens=[];let index=0
 while(index<source.length){lexer.lastIndex=index;const m=lexer.exec(source);if(!m)fail('unsupported rules syntax/dependency; require a standalone literal export');index=lexer.lastIndex;if(!/^\s|^\/\//.test(m[0])&&!m[0].startsWith('/*'))tokens.push(m[0])}
 const prefix=['export','const','playoffRules','=','Object','.','freeze','(']
 if(tokens.at(-1)===';')tokens.pop()
 if(prefix.some((t,i)=>tokens[i]!==t)||tokens.at(-1)!==')')fail('rules must be the standalone literal playoffRules export; imports/reexports are unsupported')
 const body=tokens.slice(prefix.length,-1)
 const json=body.map((t,i)=>t[0]==="'"?JSON.stringify(t.slice(1,-1)):/^[A-Za-z_$]/.test(t)&&body[i+1]===':'?JSON.stringify(t):t).join(' ').replace(/,\s*([}\]])/g,'$1')
 let rules;try{rules=parseNumericJSON(json)}catch(e){fail(`unsupported literal rules: ${e.message}`)}
 const check=value=>{if(value&&typeof value==='object')for(const key of Object.keys(value)){if(key==='__proto__')fail('prototype literal keys are unsupported');check(value[key])}};check(rules)
 if(!rules||!Array.isArray(rules.ranking)||!Array.isArray(rules.playoffWeeks)||!Array.isArray(rules.unresolved)||!Number.isInteger(rules.byes)||rules.byes<0)fail('invalid effective rules')
 return rules
}
export function readLiveConfiguration(root){
 const file='src/config/playoffs2026.js',absolute=path.join(root,file)
 if(!fs.existsSync(absolute))fail(`missing ${file}`)
 const realRoot=fs.realpathSync(root),real=fs.realpathSync(absolute)
 if(!real.startsWith(realRoot+path.sep))fail('rules path escapes repository')
 const bytes=fs.readFileSync(real),files=[{file,sha256:createHash('sha256').update(bytes).digest('hex')}],rules=literalRules(bytes.toString('utf8'))
 return {version:1,files,rules,identity:digest({kind:'effective-playoff-configuration-v1',files,rules})}
}
export function verifyLiveConfiguration(root,expected){
 const current=readLiveConfiguration(root)
 if(!expected||canonicalString(current)!==canonicalString(expected))fail('drift from reviewed effective configuration; restore reviewed source or obtain a fresh review')
 return current
}
export function assertSeasonConfiguration(season,configuration){
 if(season.season!==2026)return
 const c=season.competition??{teamCount:12,playoffBerths:6,byeSeeds:[1,2],playoffWeeks:[15,16,17],divisions:false,standingsOrder:['wins','pointsFor']},r=configuration.rules
 const expected={teams:c.teamCount,berths:c.playoffBerths,byes:c.byeSeeds.length,regularSeasonEnd:season.regularSeasonEndWeek,playoffWeeks:c.playoffWeeks,divisions:c.divisions,ranking:c.standingsOrder}
 for(const [key,value]of Object.entries(expected))if(canonicalString(value)!==canonicalString(r[key]))fail(`effective ${key} contradicts the verified season contract`)
}
