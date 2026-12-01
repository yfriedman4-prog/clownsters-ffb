import {decimalSum} from './decimal.js'
import {eligibleForPostseasonAchievement,getPlayoffQualification} from './historyScopes.js'
const rounded=(n,places=2)=>Number(n.toFixed(places))
export function playedSeasonRows(scopes,year) {
  const season=scopes.gameEligibleSeasons[year]
  if(!season)return []
  const games=scopes.completedRegularSeasonMatchups.filter(g=>g.season===Number(year)),rows=new Map()
  for(const g of games)for(const [a,b]of[[g.home,g.away],[g.away,g.home]]){
    if(!rows.has(a.managerId))rows.set(a.managerId,{managerId:a.managerId,teamName:season.seasonTeams.find(t=>t.managerId===a.managerId)?.teamName??a.teamName,wins:0,losses:0,ties:0,pointsFor:0,pointsAgainst:0,pf:[],pa:[],games:0})
    const r=rows.get(a.managerId);r.games++;r.wins+=Number(a.score>b.score);r.losses+=Number(a.score<b.score);r.ties+=Number(a.score===b.score);r.pf.push(a.score);r.pa.push(b.score)
  }
  const life=scopes.lifecycles[year]
  return [...rows.values()].map(({pf,pa,...r})=>({...r,season:Number(year),pointsFor:decimalSum(pf),pointsAgainst:decimalSum(pa),pointsPerGame:rounded(decimalSum(pf)/r.games),winPercentage:rounded((r.wins+r.ties*.5)/r.games*100,1),...(season.schemaVersion===2&&season.regularStandingsVerification.verified?{rank:season.standings.find(t=>t.managerId===r.managerId).rank}:{}),inProgress:!life.leagueSeasonComplete,completedThroughWeek:season.completedThroughWeek,completedSeason:life.leagueSeasonComplete,regularSeasonComplete:life.regularSeasonComplete,qualification:getPlayoffQualification(scopes,year,r.managerId),madePlayoffs:life.regularSeasonComplete&&getPlayoffQualification(scopes,year,r.managerId)!=='unknown'?getPlayoffQualification(scopes,year,r.managerId)==='qualified':null,finish:life.leagueSeasonComplete?['champion','runnerUp','thirdPlace'].findIndex(k=>eligibleForPostseasonAchievement(scopes,year,k)&&season.podium[k].managerId===r.managerId)+1||null:null}))
}
const canonicalGame=match=>{const game={...match};for(const key of ['season','identity','completion','classification'])delete game[key];return game}
export function integratedSeason(scopes,year) {
  const s=scopes.gameEligibleSeasons[year]
  if(!s)return null
  if(scopes.lifecycles[year].legacy)return s
  const life=scopes.lifecycles[year]
  return {...s,matchups:scopes.completedRegularSeasonMatchups.filter(g=>g.season===Number(year)).map(canonicalGame),standings:playedSeasonRows(scopes,year),podium:life.leagueSeasonComplete&&s.postseasonResults?.verified===true?s.podium:null,integration:{...life,throughWeek:s.completedThroughWeek,standingsVerified:s.schemaVersion!==2||s.regularStandingsVerification.verified}}
}
export function embeddedH2HSeasons(scopes) {
  return Object.fromEntries(Object.entries(scopes.gameEligibleSeasons).map(([y,s])=>[y,{...s,matchups:scopes.completedRegularSeasonMatchups.filter(g=>g.season===Number(y)).map(canonicalGame)}]))
}
export function scopedAggregate(scopes,from,to,legacyAggregate) {
  const legacy=Object.fromEntries(Object.entries(scopes.completedLeagueSeasons).filter(([y])=>scopes.lifecycles[y].legacy))
  const base=legacyAggregate(legacy,from,to)
  const years=Object.keys(scopes.gameEligibleSeasons).map(Number).filter(y=>y>=from&&y<=to&&!scopes.lifecycles[y].legacy)
  const extra=years.flatMap(y=>playedSeasonRows(scopes,y))
  if(!extra.length)return base // Exact completed-only compatibility, including object shape.
  const managers=new Map(base.managers.map(m=>[m.managerId,{...m,completedSeasons:m.seasons,rateEligibleSeasons:m.seasons,playoffEligibleSeasons:m.seasons}]))
  const points=new Map([...managers].map(([id,m])=>[id,{pf:[m.pointsFor],pa:[m.pointsAgainst]}]))
  for(const r of extra){
    if(!managers.has(r.managerId))managers.set(r.managerId,{managerId:r.managerId,seasons:0,wins:0,losses:0,ties:0,pointsFor:0,pointsAgainst:0,championships:0,runnerUps:0,thirdPlaces:0,playoffAppearances:0,completedSeasons:0,rateEligibleSeasons:0,playoffEligibleSeasons:0})
    const m=managers.get(r.managerId);m.seasons++;m.completedSeasons+=Number(r.completedSeason);m.rateEligibleSeasons+=Number(r.completedSeason)
    if(!points.has(r.managerId))points.set(r.managerId,{pf:[],pa:[]})
    points.get(r.managerId).pf.push(r.pointsFor);points.get(r.managerId).pa.push(r.pointsAgainst)
    for(const k of ['wins','losses','ties'])m[k]+=r[k]
    if(r.regularSeasonComplete && r.qualification!=='unknown'){m.playoffEligibleSeasons++;m.playoffAppearances+=Number(r.qualification==='qualified')}
    if(r.finish)m[['championships','runnerUps','thirdPlaces'][r.finish-1]]++
  }
  const rows=[...managers.values()].map(m=>{m.pointsFor=decimalSum(points.get(m.managerId).pf);m.pointsAgainst=decimalSum(points.get(m.managerId).pa);const games=m.wins+m.losses+m.ties;return {...m,games,podiums:m.championships+m.runnerUps+m.thirdPlaces,pointsFor:m.pointsFor,pointsAgainst:m.pointsAgainst,pointsPerGame:games?rounded(m.pointsFor/games,1):0,winPercentage:games?rounded((m.wins+.5*m.ties)/games*100,1):0,playoffPercentage:m.playoffEligibleSeasons?rounded(m.playoffAppearances/m.playoffEligibleSeasons*100,1):0}})
  const completedCount=base.seasonCount+years.filter(y=>scopes.lifecycles[y].leagueSeasonComplete).length
  const minimum=Math.max(1,Math.min(3,completedCount))
  const leaders={}
  for(const [id,key]of Object.entries({wins:'wins',championships:'championships',seasons:'seasons',podiums:'podiums',winPercentage:'winPercentage'})){
    const eligible=id==='winPercentage'?rows.filter(m=>m.rateEligibleSeasons>=minimum):['championships','podiums'].includes(id)?rows.filter(m=>m[key]>0):rows
    const max=Math.max(...eligible.map(m=>m[key]));leaders[id]=eligible.filter(m=>m[key]===max).sort((a,b)=>id==='wins'?b.winPercentage-a.winPercentage:id==='podiums'?b.championships-a.championships:b.wins-a.wins)
  }
  return {...base,seasons:[...base.seasons,...years.map(y=>integratedSeason(scopes,y))].sort((a,b)=>a.season-b.season),seasonCount:base.seasonCount+years.length,completedSeasonCount:completedCount,managers:rows,leaders,minimumWinPctSeasons:minimum}
}
