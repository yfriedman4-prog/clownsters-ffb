import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {loadHistory} from './helpers/historyBaseline.mjs'
import {currentSeasonCompatibility} from '../src/utils/currentSeasonAdapter.js'
import {validateSeason} from '../src/utils/playoffs/seasonState.js'
import {initialized,fixtureManagers} from './helpers/lifecycleFixtures.mjs'
const history=loadHistory(),managerIds=JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m=>m.id)
test('supported canonical Current Season and solver projection preserve exact 2026 inputs',()=>{
 const c=currentSeasonCompatibility(history,managerIds);assert.equal(c.supported,true);assert.deepEqual(c.season,history[2026]);assert.deepEqual(validateSeason(c.playoffSeason),validateSeason(history[2026]))
})
test('offseason, new season and zero games never substitute another season or enter unsupported calculations',()=>{
 const completed=Object.fromEntries(Object.entries(history).filter(([y])=>y!=='2026'))
 assert.equal(currentSeasonCompatibility(completed,managerIds).supported,false)
 const future=currentSeasonCompatibility({2027:initialized()},fixtureManagers);assert.equal(future.supported,false);assert.equal(future.season.season,2027)
 const zero=structuredClone(history[2026]);zero.completedThroughWeek=0;assert.equal(currentSeasonCompatibility({2026:zero},managerIds).supported,false)
 const tied=structuredClone(history[2026]);tied.matchups[0].away.score=tied.matchups[0].home.score;assert.equal(currentSeasonCompatibility({2026:tied},managerIds).supported,false)
})
