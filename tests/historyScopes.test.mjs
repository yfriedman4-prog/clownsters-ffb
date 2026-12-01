// Fixed Week 10 regression coverage; see canonicalHistory.test.mjs for live-data integration.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {loadWeek10History as loadHistory} from './helpers/historyBaseline.mjs'
import {buildHistoryScopes,LEGACY_COMPLETED_SEASONS,eligibleForCompletedRegularStatistics,eligibleForPostseasonAchievement,getPlayoffQualification,getParticipation,meetsMinimumSeasonThreshold} from '../src/utils/historyScopes.js'
const history=loadHistory(),managerIds=JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m=>m.id)
const scopes=(h=history,options={})=>buildHistoryScopes(h,{managerIds,...options})
const tiny=(year=2030)=>({season:year,seasonStatus:'in_progress',completedThroughWeek:1,regularSeasonStartWeek:1,regularSeasonEndWeek:2,regularSeasonWeeks:2,seasonTeams:[{managerId:'max'},{managerId:'yaakov'},{managerId:'jeremy'},{managerId:'yaron'}],standings:[],podium:null,matchups:[
 {week:1,home:{managerId:'max',score:0},away:{managerId:'yaakov',score:0}},
 {week:1,home:{managerId:'jeremy',score:100},away:{managerId:'yaron',score:90}},
 {week:2,home:{managerId:'max',score:0},away:{managerId:'jeremy',score:0}},
 {week:2,home:{managerId:'yaakov',score:0},away:{managerId:'yaron',score:0}},
]})
function finishRegular(s,phase='postseason_pending') {
 s.completedThroughWeek=2;s.lifecycle={phase,regularSeasonComplete:true,leagueSeasonComplete:phase==='finalized'}
 if(phase==='finalized')s.seasonStatus='complete'
 for(const g of s.matchups.filter(g=>g.week===2)){g.home.score=110;g.away.score=80}
 return s
}
test('all 18 explicit legacy seasons remain completed; active regular season stays separate',()=>{
 const s=scopes()
 assert.deepEqual(Object.keys(s.completedLeagueSeasons).map(Number),LEGACY_COMPLETED_SEASONS)
 assert.equal(Object.keys(s.completedRegularSeasons).length,18);assert.equal(s.activeSeason.season,2026)
 assert.equal(s.lifecycles[2026].state,'active_regular_season')
 assert.ok(!eligibleForCompletedRegularStatistics(s,2026));assert.ok(!eligibleForPostseasonAchievement(s,2026))
 assert.ok(eligibleForPostseasonAchievement(s,2025));assert.equal(s.validationWarnings.length,0)
 assert.equal(getPlayoffQualification(s,2026,'yaakov'),'unknown');assert.equal(getPlayoffQualification(s,2025,'yaakov'),'unknown')
})
test('active dataset reconciles 60 games/120 observations, actual W-L, PF/PA and PPG',()=>{
 const s=scopes(),games=s.completedRegularSeasonMatchups.filter(g=>g.season===2026),totals={}
 assert.equal(games.length,60);assert.equal(s.unplayedMatchups.filter(g=>g.season===2026).length,24)
 for(const g of games)for(const [a,b]of[[g.home,g.away],[g.away,g.home]]){
  const t=totals[a.managerId]??={games:0,wins:0,losses:0,ties:0,pf:0,pa:0};t.games++;t.wins+=Number(a.score>b.score);t.losses+=Number(a.score<b.score);t.ties+=Number(a.score===b.score);t.pf+=a.score;t.pa+=b.score
 }
 const sum=k=>Object.values(totals).reduce((n,t)=>n+t[k],0)
 assert.equal(sum('games'),120);assert.equal(sum('wins'),60);assert.equal(sum('losses'),60);assert.equal(sum('ties'),0)
 assert.equal(+sum('pf').toFixed(2),15862.98);assert.equal(+sum('pa').toFixed(2),15862.98)
 assert.equal(totals.yaakov.wins,9);assert.equal(totals.yaakov.losses,1);assert.equal(totals.yaakov.games,10);assert.equal(+(totals.yaakov.pf/10).toFixed(2),144.43)
 for(const t of history[2026].standings){const a=totals[t.managerId];assert.equal(a.wins,t.wins);assert.equal(a.losses,t.losses);assert.equal(+a.pf.toFixed(2),t.pointsFor);assert.equal(+a.pa.toFixed(2),t.pointsAgainst)}
})
test('inclusion changes only game eligibility, never legacy completion inventory or future fixtures',()=>{
 const on=scopes(),off=scopes(history,{includeCurrentSeason:false})
 assert.equal(on.completedRegularSeasonMatchups.length,1461);assert.equal(off.completedRegularSeasonMatchups.length,1401)
 assert.equal(off.activeSeason.season,2026);assert.equal(off.unplayedMatchups.length,24)
 assert.equal(off.fullyObservedRegularSeasonWeeks.filter(w=>w.season===2026).length,0)
 assert.equal(on.fullyObservedRegularSeasonWeeks.filter(w=>w.season===2026).length,10)
 assert.deepEqual(off.completedLeagueSeasons,on.completedLeagueSeasons)
})
test('completed zero ties count, unplayed nonzero scores never establish completion, null podium is safe',()=>{
 const s=tiny();s.matchups[2].home.score=999
 const result=scopes([s])
 assert.equal(result.completedRegularSeasonMatchups.length,2);assert.equal(result.completedRegularSeasonMatchups[0].home.score,0)
 assert.equal(result.completedRegularSeasonMatchups[0].away.score,0);assert.equal(result.unplayedMatchups.length,2)
 assert.equal(result.activeSeason.podium,null);assert.equal(eligibleForPostseasonAchievement(result,2030),false)
})
test('missing/nonfinite completed scores, IDs, repeated participants and duplicate/conflicting identities fail',()=>{
 const changes=[s=>delete s.matchups[0].home.score,s=>{s.matchups[0].home.score=NaN},s=>{s.matchups[0].away.score=Infinity},s=>{s.matchups[0].home.managerId='unknown'},s=>{s.matchups[0].home.managerId=s.matchups[0].away.managerId},s=>s.matchups.push(structuredClone(s.matchups[0])),s=>s.matchups.push({...structuredClone(s.matchups[0]),home:{managerId:'max',score:123}}),s=>{s.matchups[1].home.managerId='max'},s=>{s.matchups[0].id='same';s.matchups[1].id='same'}]
 for(const change of changes){const s=tiny();change(s);assert.throws(()=>scopes([s]),/validation/)}
 const reversed=tiny();reversed.matchups.push({...reversed.matchups[0],home:reversed.matchups[0].away,away:reversed.matchups[0].home});assert.throws(()=>scopes([reversed]),/duplicate/)
 assert.throws(()=>buildHistoryScopes([tiny()]),/canonical managerIds/)
})
test('completion markers and boundaries are validated; missing status on unknown years does not finalize them',()=>{
 for(const change of [s=>delete s.completedThroughWeek,s=>{s.completedThroughWeek=3},s=>{s.completedThroughWeek=0.5},s=>{s.regularSeasonEndWeek=0},s=>{s.regularSeasonWeeks=14},s=>{s.matchups[0].week=0},s=>{s.matchups[0].status='scheduled'},s=>{s.matchups[2].status='completed'}]){const s=tiny();change(s);assert.throws(()=>scopes([s]))}
 const unknown=tiny();delete unknown.seasonStatus;delete unknown.completedThroughWeek
 const result=scopes([unknown]);assert.equal(result.lifecycles[2030].state,'unknown');assert.equal(result.activeSeason,null);assert.equal(result.completedRegularSeasonMatchups.length,0);assert.equal(result.unclassifiedMatchups.length,4)
})
test('2006 starts in Week 2; regular and post-regular data never mix and unknown brackets are retained',()=>{
 const s=scopes(),g=s.completedRegularSeasonMatchups.filter(g=>g.season===2006)
 assert.equal(g.length,84);assert.ok(g.every(g=>g.week>=2&&g.week<=13))
 assert.equal(s.completedPostseasonMatchups.length,215)
 assert.ok(s.completedPostseasonMatchups.every(g=>g.classification==='unknown'))
})
test('fully observed weeks exclude missing fixtures while preserving available played games',()=>{
 const s=tiny();s.matchups.splice(1,1)
 const result=scopes([s]);assert.equal(result.completedRegularSeasonMatchups.length,1)
 assert.equal(result.fullyObservedRegularSeasonWeeks.length,0);assert.equal(result.validationWarnings.length,1)
 assert.throws(()=>scopes([finishRegular(s)]),/fully observed/)
 const withBye=tiny();withBye.matchups.splice(1,1);withBye.weeklyParticipants={1:['max','yaakov']}
 assert.equal(scopes([withBye]).fullyObservedRegularSeasonWeeks.length,1)
})
test('regular-season completion, postseason progress and league finalization are independent',()=>{
 const pending=finishRegular(tiny()),p=scopes([pending])
 assert.equal(p.lifecycles[2030].state,'regular_season_complete');assert.ok(eligibleForCompletedRegularStatistics(p,2030))
 assert.equal(Object.keys(p.completedLeagueSeasons).length,0);assert.equal(p.activeSeason.season,2030)
 const post=finishRegular(tiny(),'postseason');post.matchups.push({week:3,status:'completed',bracket:'championship',home:{managerId:'max',score:125},away:{managerId:'yaakov',score:120}})
 const unverified=scopes([post]);assert.equal(unverified.completedPostseasonMatchups[0].classification,'unknown')
 post.matchups.at(-1).bracketVerified=true
 assert.equal(scopes([post]).completedPostseasonMatchups[0].classification,'championship')
 post.podium={champion:{managerId:'max'},runnerUp:{managerId:'yaakov'}};post.postseasonResults={verified:true}
 assert.equal(eligibleForPostseasonAchievement(scopes([post]),2030,'champion'),false)
 assert.equal(eligibleForPostseasonAchievement(scopes([post]),2030,'runnerUp'),false)
 post.lifecycle={phase:'finalized',regularSeasonComplete:true,leagueSeasonComplete:true};post.seasonStatus='complete'
 const f=scopes([post]);assert.equal(f.activeSeason,null);assert.ok(eligibleForPostseasonAchievement(f,2030));assert.equal(Object.keys(f.completedLeagueSeasons).length,1)
})
test('qualification requires verified evidence; participation distinguishes current and completed seasons',()=>{
 const s=tiny();s.playoffQualification={max:{status:'qualified',verified:false},yaakov:{status:'not_qualified',verified:true}}
 let p=scopes([s]);assert.equal(getPlayoffQualification(p,2030,'max'),'unknown');assert.equal(getPlayoffQualification(p,2030,'yaakov'),'not_qualified')
 s.playoffQualification.max.verified=true;p=scopes([s]);assert.equal(getPlayoffQualification(p,2030,'max'),'qualified')
 assert.equal(getParticipation(p,'max').participatedSeasons,1);assert.equal(getParticipation(p,'max').completedParticipationSeasons,0);assert.equal(meetsMinimumSeasonThreshold(p,'max',1),false)
 const actual=scopes();assert.equal(getParticipation(actual,'finn').participatedSeasons,5);assert.equal(getParticipation(actual,'finn').completedParticipationSeasons,4)
 assert.equal(meetsMinimumSeasonThreshold(actual,'yaakov',3),true)
})
test('synthetic new seasons need no year changes; zero/multiple active cases and contradictory flags are explicit',()=>{
 const completed=Object.fromEntries(Object.entries(history).filter(([y])=>y!=='2026'))
 assert.equal(scopes(completed).activeSeason,null)
 assert.equal(scopes({...completed,2030:tiny()}).activeSeason.season,2030)
 assert.throws(()=>scopes({...history,2030:tiny()}),/multiple active seasons/)
 assert.throws(()=>scopes([tiny(),tiny()]),/duplicate season/)
 const s=tiny();s.lifecycle={phase:'regular_season',regularSeasonComplete:true,leagueSeasonComplete:false};assert.throws(()=>scopes([s]),/contradictory/)
})
test('corrections recompute without double counting and all outputs are immutable without freezing inputs',()=>{
 const s=tiny(),before=structuredClone(s);const result=scopes([s]);assert.deepEqual(s,before);assert.equal(Object.isFrozen(s),false)
 assert.ok(Object.isFrozen(result));assert.ok(Object.isFrozen(result.activeSeason));assert.ok(Object.isFrozen(result.completedRegularSeasonMatchups[0].home))
 assert.throws(()=>{result.activeSeason.completedThroughWeek=2},TypeError)
 s.matchups[0].home.score=5;const corrected=scopes([s]);assert.equal(corrected.completedRegularSeasonMatchups.length,2);assert.equal(corrected.completedRegularSeasonMatchups[0].home.score,5);assert.equal(result.completedRegularSeasonMatchups[0].home.score,0)
})
test('a final regular-week cutoff alone does not certify completion; postponed postseason fixtures remain unplayed',()=>{
 const s=tiny();s.completedThroughWeek=2
 const result=scopes([s]);assert.equal(result.completedRegularSeasonMatchups.length,4);assert.equal(Object.keys(result.completedRegularSeasons).length,0)
 assert.equal(scopes({}).activeSeason,null)
 const badLegacy=structuredClone(history[2025]);badLegacy.completedThroughWeek=999;assert.throws(()=>scopes([badLegacy]),/completedThroughWeek/)
 badLegacy.completedThroughWeek=10;assert.throws(()=>scopes([badLegacy]),/contradicts/)
 const post=finishRegular(tiny(),'postseason');post.matchups.push({week:3,status:'scheduled',bracket:'consolation',bracketVerified:true,home:{managerId:'max',score:999},away:{managerId:'yaakov',score:999}})
 const pending=scopes([post]);assert.equal(pending.completedPostseasonMatchups.length,0);assert.equal(pending.unplayedMatchups.length,1)
 post.matchups[4].status='completed';delete post.matchups[4].home.score
 assert.throws(()=>scopes([post]),/nonfinite completed/)
})
