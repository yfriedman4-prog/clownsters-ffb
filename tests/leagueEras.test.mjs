import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {loadHistory} from './helpers/historyBaseline.mjs'
import {buildHistoryScopes} from '../src/utils/historyScopes.js'
import {LEAGUE_ERAS,resolveLeagueEras} from '../src/config/leagueEras.js'
const history=loadHistory(),managerIds=JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m=>m.id)
const resolve=collection=>Object.fromEntries(resolveLeagueEras(collection).map(e=>[e.id,e]))
test('fixed High School and Revival definitions remain unchanged while scope resolves All Time/Modern',()=>{
 const scopes=buildHistoryScopes(history,{managerIds})
 const completed=resolve(scopes.completedLeagueSeasons),inclusive=resolve(scopes.gameEligibleSeasons)
 assert.deepEqual([completed.all.start,completed.all.end],[2006,2025]);assert.equal(completed.modern.end,2025)
 assert.equal(inclusive.all.end,2026);assert.equal(inclusive.modern.end,2026)
 assert.deepEqual([inclusive['high-school'].start,inclusive['high-school'].end],[2006,2009])
 assert.deepEqual([inclusive.revival.start,inclusive.revival.end],[2012,2017])
 assert.ok(!inclusive.all.years.includes(2010)&&!inclusive.all.years.includes(2011))
})
test('inclusion preference and lifecycle eligibility control resolved years, not the calendar',()=>{
 const off=buildHistoryScopes(history,{managerIds,includeCurrentSeason:false})
 assert.equal(resolve(off.gameEligibleSeasons).modern.end,2025)
 const next=structuredClone(history[2026]);next.season=2031;delete next.lifecycle // A future cutoff alone is not certification.
 const all={...history};delete all[2026];all[2031]=next
 const future=buildHistoryScopes(all,{managerIds})
 assert.equal(resolve(future.gameEligibleSeasons).modern.end,2031)
 assert.equal(resolve(future.completedRegularSeasons).modern.end,2025)
})
test('explicit user ranges are intersected, never silently widened',()=>{
 const eras=Object.fromEntries(resolveLeagueEras(history,{startSeason:2014,endSeason:2020}).map(e=>[e.id,e]))
 assert.deepEqual([eras.all.start,eras.all.end],[2014,2020])
 assert.deepEqual([eras.revival.start,eras.revival.end],[2014,2017])
 assert.deepEqual([eras.modern.start,eras.modern.end],[2018,2020])
 assert.deepEqual(eras['high-school'].years,[]);assert.equal(eras['high-school'].start,null)
 const gap=resolveLeagueEras(history,{startSeason:2010,endSeason:2011})
 assert.ok(gap.every(e=>e.years.length===0&&e.start===null&&e.end===null))
 assert.throws(()=>resolveLeagueEras(history,{startSeason:2025,endSeason:2020}),/reversed/)
})
test('empty scopes, missing years, invalid ranges, and immutable outputs are explicit',()=>{
 const before=structuredClone(history),eras=resolveLeagueEras(history)
 assert.deepEqual(history,before);assert.ok(Object.isFrozen(LEAGUE_ERAS));assert.ok(Object.isFrozen(eras[0].years))
 assert.throws(()=>eras[0].years.push(2035),TypeError)
 assert.ok(resolveLeagueEras({}).every(e=>e.start===null&&e.end===null))
 assert.throws(()=>resolveLeagueEras(history,{endSeason:Infinity}),/positive integer/)
 assert.throws(()=>resolveLeagueEras([{season:'2030'}]),/valid years/)
})
