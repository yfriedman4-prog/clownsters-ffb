import fs from 'node:fs'
import {loadHistory} from './historyBaseline.mjs'
import {buildHistoryScopes} from '../../src/utils/historyScopes.js'
import {buildRecordBook,buildWeeklyHighScoreRows} from '../../src/utils/recordAnalytics.js'
import {getRivalryDetails} from '../../src/utils/headToHeadAnalytics.js'
import {embeddedH2HSeasons} from '../../src/utils/historyIntegration.js'
const data=loadHistory(),managerIds=JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m=>m.id)
const on=buildHistoryScopes(data,{managerIds}),off=buildHistoryScopes(data,{managerIds,includeCurrentSeason:false})
const before=buildRecordBook(data,{scopes:off}),after=buildRecordBook(data,{scopes:on})
const report={gameNewEntries:{},careerChanges:{},weeklyAwards:{},streakChanges:[],unchangedSeasonRecords:JSON.stringify(before.season)===JSON.stringify(after.season)}
for(const [key,rows] of Object.entries(after.leaderboards.game)) report.gameNewEntries[key]=rows.filter(r=>r.season===on.activeSeason.season)
for(const [key,rows] of Object.entries(after.leaderboards.career))report.careerChanges[key]=rows.map((r,index)=>{const old=before.leaderboards.career[key].find(t=>t.managerId===r.managerId);return{managerId:r.managerId,before:old?.[key]??null,after:r[key],rank:rows.findIndex(t=>t[key]===r[key])+1,beforeRank:old?before.leaderboards.career[key].findIndex(t=>t[key]===old[key])+1:null}}).filter(r=>r.before!==r.after||r.rank!==r.beforeRank)
const a=buildWeeklyHighScoreRows(data,{scopes:on}),b=buildWeeklyHighScoreRows(data,{scopes:off})
for(const row of a.seasonCounts.values())if(row.season===on.activeSeason.season)report.weeklyAwards[row.managerId]={active:row.weeklyHighScores,before:b.careerCounts.get(row.managerId)??0,after:a.careerCounts.get(row.managerId)}
for(let i=0;i<managerIds.length;i++)for(let j=i+1;j<managerIds.length;j++){
 const a=getRivalryDetails(embeddedH2HSeasons(on),managerIds[i],managerIds[j]),b=getRivalryDetails(embeddedH2HSeasons(off),managerIds[i],managerIds[j])
 if(JSON.stringify(a.longestStreak)!==JSON.stringify(b.longestStreak)||JSON.stringify(a.currentStreak)!==JSON.stringify(b.currentStreak))report.streakChanges.push({managerId:a.managerId,opponentId:a.opponentId,before:{longest:b.longestStreak,current:b.currentStreak},after:{longest:a.longestStreak,current:a.currentStreak}})
}
report.modernGameNewEntries={}
const modernBefore=buildRecordBook(data,{scopes:off,startSeason:2018}),modernAfter=buildRecordBook(data,{scopes:on,startSeason:2018})
for(const [key,rows]of Object.entries(modernAfter.leaderboards.game))report.modernGameNewEntries[key]=rows.filter(r=>r.season===on.activeSeason.season).map(r=>({...r,rank:rows.findIndex(t=>t[key==='highestScore'||key==='lowestScore'?'score':'margin']===r[key==='highestScore'||key==='lowestScore'?'score':'margin'])+1}))
report.modernPreviousCutoffs=Object.fromEntries(Object.entries(modernBefore.leaderboards.game).map(([key,rows])=>[key,rows.at(-1)]))
const out=process.env.ARTIFACT_DIR??'/workspace/artifacts/phase4';fs.mkdirSync(out,{recursive:true});fs.writeFileSync(`${out}/record-impact.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2))
