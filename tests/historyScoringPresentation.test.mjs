// Fixed Week 10 regression coverage; see canonicalHistory.test.mjs for live-data integration.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {loadWeek10History as loadHistory} from './helpers/historyBaseline.mjs'
import {buildHistoryScopes} from '../src/utils/historyScopes.js'

test('scoring and era pages render shared future-year status, partial observations, protected leaderboards and safe zero baselines',async()=>{
 const {createServer}=await import('vite'),server=await createServer({server:{middlewareMode:true},logLevel:'error'})
 try {
  const {default:Scoring}=await server.ssrLoadModule('/src/pages/history/ScoringAnalytics.jsx')
  const {default:Eras}=await server.ssrLoadModule('/src/pages/history/EraComparisons.jsx')
  const {default:Control}=await server.ssrLoadModule('/src/components/history/HistoryInclusionControl.jsx')
  const managerIds=JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m=>m.id)
  const active=structuredClone(loadHistory()[2026]);active.season=2030;active.completedThroughWeek=4
  for(const zeroScores of [false,true]){
   if(zeroScores)for(const g of active.matchups)for(const side of [g.home,g.away])side.score=0
   for(const includeCurrentSeason of [true,false]){
    const history={2030:active},scopes=buildHistoryScopes(history,{managerIds,includeCurrentSeason})
    const inclusionControl=React.createElement(Control,{scopes,onChange:()=>{}}),props={historicalSeasons:history,scopes,inclusionControl,getManagerName:id=>id}
    const scoring=renderToStaticMarkup(React.createElement(Scoring,props)),eras=renderToStaticMarkup(React.createElement(Eras,props))
    for(const html of [scoring,eras]){assert.equal((html.match(/role="switch"/g)??[]).length,1);assert.doesNotMatch(html,/NaN|Infinity|2026/);assert.match(html,includeCurrentSeason?/2030 · In progress · Through Week 4/:/Completed seasons only/)}
    if(includeCurrentSeason){
     assert.match(scoring,/2030\*/);assert.match(scoring,/48 scores/);assert.match(scoring,/No eligible scoring seasons in this range/)
     assert.match(eras,/2018–2030/);assert.match(eras,/1 season.*0 finalized/)
     if(zeroScores){assert.match(scoring,/relative scoring unavailable/);assert.match(eras,/50.0%/)}
    }else{assert.match(scoring,/No eligible completed regular-season games in this range/);assert.doesNotMatch(scoring,/2030\*/)}
   }
  }
 }finally{await server.close()}
})
