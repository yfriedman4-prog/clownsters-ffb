import {buildHistoryScopes} from './historyScopes.js'
import {validateSeason} from './playoffs/seasonState.js'
export function currentSeasonCompatibility(history,managerIds) {
 const scopes=buildHistoryScopes(history,{managerIds}),active=scopes.activeSeason
 if(!active)return {supported:false,season:null,reason:'No active season. Completed seasons remain available in League History.'}
 const unavailable=reason=>({supported:false,season:active,reason})
 if(active.season!==2026)return unavailable(`${active.season} is available in League History. Current Season features do not yet support this season configuration.`)
 if(active.regularSeasonStartWeek!==1||active.regularSeasonEndWeek!==14||active.seasonTeams.length!==12)return unavailable('Current Season requires the validated 2026 schedule configuration.')
 const regular=scopes.completedRegularSeasonMatchups.filter(g=>g.season===active.season),count=active.completedThroughWeek
 if(!count||!regular.length)return unavailable('No completed regular-season games. Current Season calculations are unavailable until a supported complete week is observed.')
 if(regular.some(g=>g.week>count)||regular.length!==count*6)return unavailable('Noncontiguous or incomplete results are available in League History. Current Season calculations await complete contiguous weeks.')
 if(regular.some(g=>g.home.score===g.away.score))return unavailable('Completed ties are available in League History. Current Season record presentation and playoff calculations await a supported verified tie policy.')
 const names=active.seasonTeams.map(t=>t.teamName)
 if(names.some(n=>!n)||new Set(names).size!==12)return unavailable('Current Season team-name adapter requires unique season team names; League History uses canonical identities.')
 const projection={...active,matchups:active.matchups.filter(g=>g.week>=1&&g.week<=14)}
 const expected=active.seasonTeams.map(t=>t.managerId)
 for(let week=1;week<=14;week++){const games=projection.matchups.filter(g=>g.week===week),ids=games.flatMap(g=>[g.home.managerId,g.away.managerId]);if(games.length!==6||new Set(ids).size!==12||expected.some(id=>!ids.includes(id)))return unavailable(`Week ${week} schedule is unsupported by Current Season.`)}
 for(const g of projection.matchups)for(const side of[g.home,g.away]){const team=active.seasonTeams.find(t=>t.managerId===side.managerId);if(side.teamName!==team.teamName)return unavailable('Current Season requires consistent season team labels; canonical identity statistics remain in League History.')}
 let playoffReason=null
 try{validateSeason(projection)}catch(e){playoffReason=e.message}
 return {supported:true,season:projection,playoffSeason:playoffReason?null:projection,playoffReason}
}
