import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { aggregateHistory } from '../../src/utils/historyAnalytics.js'
import { getManagerProfile } from '../../src/utils/managerAnalytics.js'
import { buildRecordBook } from '../../src/utils/recordAnalytics.js'
import { buildScoringTrends,buildScoringDistributions,buildTopScoringSeasons,buildScoringHeatmap } from '../../src/utils/scoringAnalytics.js'
import { buildEraComparisons } from '../../src/utils/eraComparisons.js'
import { buildHeadToHeadMatrix,getRivalryDetails,getCompletedH2HMatchups } from '../../src/utils/headToHeadAnalytics.js'
import { calculateStandings } from '../../src/utils/standings.js'
export function loadHistory() {
  return Object.fromEntries(fs.readdirSync(new URL('../../src/data/history/seasons/',import.meta.url)).filter(f=>f.endsWith('.json')).sort().map(f=>{const s=JSON.parse(fs.readFileSync(new URL('../../src/data/history/seasons/'+f,import.meta.url)));return[s.season,s]}))
}
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
function h2h(history) {
  const matrix=buildHeadToHeadMatrix(history)
  const pairs=[]
  for(let i=0;i<matrix.managerIds.length;i++)for(let j=i+1;j<matrix.managerIds.length;j++){
    const a=matrix.managerIds[i],b=matrix.managerIds[j],r=getRivalryDetails(history,a,b)
    const {matchups,cumulative,...summary}=r
    pairs.push({...summary,matchupDigest:digest(matchups),cumulativeDigest:digest(cumulative)})
  }
  return {managerIds:matrix.managerIds,matchupCount:matrix.matchupCount,matrixDigest:digest(matrix.matrix),pairs}
}
export function captureHistoryBaseline(all=loadHistory()) {
  const registry=JSON.parse(fs.readFileSync(new URL('../../src/data/history/managers.json',import.meta.url))).managers
  const completed=Object.fromEntries(Object.entries(all).filter(([,s])=>s.seasonStatus!=='in_progress'))
  const years=Object.keys(completed).map(Number).sort((a,b)=>a-b)
  const summarize=(from,to)=>{const {seasons,...stats}=aggregateHistory(completed,from,to);return {...stats,seasonYears:seasons.map(s=>s.season)}}
  const overview=Object.fromEntries([['all',years[0],years.at(-1)],['highSchool',2006,2009],['revival',2012,2017],['modern',2018,2025]].map(([id,from,to])=>[id,summarize(from,to)]))
  const names=Object.fromEntries(registry.map(m=>[m.id,m.displayName]))
  const leaderboards=Object.fromEntries(['championships','podiums','winPercentage','wins','pointsFor','pointsPerGame'].map(key=>[key,[...overview.all.managers].filter(m=>key==='championships'?m.championships>0:key==='podiums'?m.podiums>0:['winPercentage','pointsPerGame'].includes(key)?m.seasons>=3&&m.games>0:m.games>0).sort((a,b)=>b[key]-a[key]||b.wins-a.wins||names[a.managerId].localeCompare(names[b.managerId]))]))
  const legacySeasonData=JSON.parse(fs.readFileSync(new URL('../../src/data/2025.json',import.meta.url)))
  const legacyMatchupData=JSON.parse(fs.readFileSync(new URL('../../src/data/2025-matchups.json',import.meta.url)))
  const s=all[2025],games=getCompletedH2HMatchups({2025:s})
  const standings=s.standings.map(t=>{
    const own=games.filter(g=>[g.home.managerId,g.away.managerId].includes(t.managerId))
    const values=own.map(g=>g.home.managerId===t.managerId?[g.home.score,g.away.score]:[g.away.score,g.home.score])
    return {managerId:t.managerId,games:values.length,wins:values.filter(([a,b])=>a>b).length,losses:values.filter(([a,b])=>a<b).length,ties:values.filter(([a,b])=>a===b).length,pointsFor:+values.reduce((n,[a])=>n+a,0).toFixed(2),pointsAgainst:+values.reduce((n,[,b])=>n+b,0).toFixed(2)}
  })
  return {
    metadata:{sourceCommit:'89d38106e9d43d82f27a298bb04df07660b4cf44',legacyYears:years,activeInclusiveYears:Object.keys(all).map(Number)},
    overview,leaderboards,directory:[...overview.all.managers].sort((a,b)=>names[a.managerId].localeCompare(names[b.managerId])),
    profiles:Object.fromEntries(registry.map(m=>[m.id,getManagerProfile(completed,m.id)])),
    recordBook:buildRecordBook(completed),
    scoring:{trends:buildScoringTrends(completed,years[0],years.at(-1)),distributions:buildScoringDistributions(completed,years[0],years.at(-1)),topSeasons:buildTopScoringSeasons(completed,years[0],years.at(-1)),heatmap:buildScoringHeatmap(completed,years[0],years.at(-1))},
    eras:buildEraComparisons(completed),h2hCompleted:h2h(completed),h2hActiveInclusive:h2h(all),
    validated2025:{standings,podium:s.podium,gameCount:games.length,gameDigest:digest(games),legacyDashboardStandings:calculateStandings(legacySeasonData,legacyMatchupData)},
  }
}

// Fixed Phase 2–6B regression snapshot; canonical integration lives in canonicalHistory.test.mjs.
export function loadWeek10History(){return {...loadHistory(),2026:JSON.parse(fs.readFileSync(new URL("../fixtures/2026-week10.json",import.meta.url)))}}
