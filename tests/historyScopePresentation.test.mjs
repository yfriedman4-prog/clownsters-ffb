// Fixed Week 10 regression coverage; see canonicalHistory.test.mjs for live-data integration.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {loadWeek10History as loadHistory} from './helpers/historyBaseline.mjs'
import {buildHistoryScopes} from '../src/utils/historyScopes.js'
import {embeddedH2HSeasons} from '../src/utils/historyIntegration.js'

test('shared control, matrix filters and record eras render future active year/week from canonical scopes',async()=>{
 const {createServer}=await import('vite'),server=await createServer({server:{middlewareMode:true},logLevel:'error'})
 try {
  const {default:Control}=await server.ssrLoadModule('/src/components/history/HistoryInclusionControl.jsx')
  const {default:Matrix}=await server.ssrLoadModule('/src/pages/history/HeadToHeadMatrix.jsx')
  const {default:Records}=await server.ssrLoadModule('/src/pages/history/RecordBook.jsx')
  const managerIds=JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m=>m.id)
  const active=structuredClone(loadHistory()[2026]);active.season=2030;active.completedThroughWeek=4
  const history={2030:active}
  for(const includeCurrentSeason of [true,false]){
   const scopes=buildHistoryScopes(history,{managerIds,includeCurrentSeason})
   const control=React.createElement(Control,{scopes,onChange:()=>{}})
   const label=renderToStaticMarkup(control)
   if(includeCurrentSeason){assert.match(label,/2030 · In progress · Through Week 4/);assert.doesNotMatch(label,/2026/)}else assert.match(label,/Completed seasons only/)
   const props={scopes,inclusionControl:control,historicalSeasons:embeddedH2HSeasons(scopes),getManagerName:id=>id,onSelectManager:()=>{}}
   const matrix=renderToStaticMarkup(React.createElement(Matrix,props)),records=renderToStaticMarkup(React.createElement(Records,props))
   if(includeCurrentSeason){assert.match(matrix,/<option value="2030"/);assert.match(records,/2018–2030/);assert.match(records,/2030 · Week/)}else{assert.doesNotMatch(matrix,/<option value="2030"/);assert.doesNotMatch(records,/2030 · Week/)}
  }
 }finally{await server.close()}
})
