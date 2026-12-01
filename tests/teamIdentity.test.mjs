import test from 'node:test'
import assert from 'node:assert/strict'
import {calculateStandings} from '../src/utils/standings.js'
for(const id of ['jeff','max'])test(`standings retain canonical ${id} through repeated display renames`,()=>{const other=id==='jeff'?'max':'jeff';const data={year:2026,teams:[id,other],scores:{[id]:[100.1,110.2],[other]:[90.1,120.2]}};const matchups={matchups:[1,2].map(week=>({week,games:[[id,other]]}))};for(const name of ['Original name','First rename','Second rename']){const rows=calculateStandings({...data,teamNames:{[id]:name,[other]:'Other'}},matchups);const row=rows.find(t=>t.managerId===id);assert.equal(row.team,name);assert.equal(row.pointsFor,210.3);assert.equal(row.wins,1);assert.equal(row.losses,1);assert.equal(rows.length,2)}})
