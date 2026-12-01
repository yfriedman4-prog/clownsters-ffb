// Fixed Week 10 regression coverage; see canonicalHistory.test.mjs for live-data integration.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { captureHistoryBaseline,loadWeek10History as loadHistory } from './helpers/historyBaseline.mjs'
const expected=JSON.parse(fs.readFileSync(new URL('./fixtures/history-baseline.json',import.meta.url)))
const actual=JSON.parse(JSON.stringify(captureHistoryBaseline(loadHistory())))
for(const key of Object.keys(expected).filter(k=>k!=='metadata')) test(`historical production regression: ${key}`,()=>assert.deepEqual(actual[key],expected[key]))
test('baseline fixture records 18 legacy seasons, 2025 validation and distinct H2H scopes',()=>{
 assert.equal(expected.metadata.legacyYears.length,18)
 assert.equal(actual.validated2025.gameCount,84)
 assert.equal(actual.h2hActiveInclusive.matchupCount-actual.h2hCompleted.matchupCount,60)
 const s=loadHistory()[2025]
 for(const t of actual.validated2025.standings)for(const key of ['wins','losses','pointsFor','pointsAgainst'])assert.equal(t[key],s.standings.find(s=>s.managerId===t.managerId)[key])
})
