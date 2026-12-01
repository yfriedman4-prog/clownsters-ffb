import {buildHistoryScopes} from './historyScopes.js'
import {toCents,addCents,fromCents} from './scoringCents.js'

/** Read-only validation of the established JSON format. No migration required. */
export function validateSeasonData(season,{managerIds}={}) {
  const scopes=buildHistoryScopes({[season.season]:season},{managerIds})
  const life=scopes.lifecycles[season.season],roster=season.seasonTeams.map(t=>t.managerId)
  if(!life.legacy && season.completedThroughWeek==null)throw new Error('Explicit completed cutoff is required')
  const regular=season.matchups.filter(g=>g.week<=season.regularSeasonEndWeek)
  for(let week=season.regularSeasonStartWeek;week<=season.regularSeasonEndWeek;week++){
    const expected=season.weeklyParticipants?.[week]??roster
    const games=regular.filter(g=>g.week===week),observed=games.flatMap(g=>[g.home.managerId,g.away.managerId])
    if(observed.length!==expected.length||!expected.every(id=>observed.includes(id)))throw new Error(`Week ${week}: missing scheduled matchup or participant`)
  }
  const completed=scopes.completedRegularSeasonMatchups
  const rows=new Map(roster.map(managerId=>[managerId,{managerId,games:0,wins:0,losses:0,ties:0,pf:0,pa:0}]))
  for(const g of completed)for(const [a,b]of [[g.home,g.away],[g.away,g.home]]){
    const r=rows.get(a.managerId);r.games++;r.wins+=Number(a.score>b.score);r.losses+=Number(a.score<b.score);r.ties+=Number(a.score===b.score)
    r.pf=addCents(r.pf,toCents(a.score));r.pa=addCents(r.pa,toCents(b.score))
  }
  // Validate numeric fields even for placeholders; their values never imply completion.
  for(const g of season.matchups)for(const side of [g.home,g.away])if(side.score!=null)toCents(side.score)
  if(season.standings.length!==roster.length)throw new Error('Standings must contain every team once')
  for(const expected of season.standings){
    const actual=rows.get(expected.managerId)
    for(const key of ['wins','losses'])if(!Number.isInteger(expected[key])||expected[key]!==actual[key])throw new Error(`${expected.managerId}: ${key} does not reconcile`)
    if(expected.ties!=null && (!Number.isInteger(expected.ties)||expected.ties!==actual.ties))throw new Error(`${expected.managerId}: ties do not reconcile`)
    // Legacy imports retain their established omitted-tie convention (notably2012).
    if(!life.legacy && actual.ties && expected.ties==null)throw new Error(`${expected.managerId}: explicit tie total required`)
    for(const [key,total]of [['pointsFor',actual.pf],['pointsAgainst',actual.pa]])if(toCents(expected[key])!==total)throw new Error(`${expected.managerId}: ${key} does not reconcile`)
  }
  if(!life.legacy && season.podium && !life.leagueSeasonComplete)throw new Error('Podium requires explicit league finalization')
  if(!life.legacy && season.podium && season.postseasonResults?.verified!==true)throw new Error('Podium requires verified placement evidence')
  let pf=0,pa=0,wins=0,losses=0,ties=0
  for(const r of rows.values()){pf=addCents(pf,r.pf);pa=addCents(pa,r.pa);wins+=r.wins;losses+=r.losses;ties+=r.ties}
  if(pf!==pa||wins!==losses)throw new Error('League totals do not balance')
  return {season:season.season,scheduledRegularMatchups:regular.length,completedRegularMatchups:completed.length,unplayedRegularFixtures:regular.length-completed.length,teamGameObservations:completed.length*2,completedThroughWeek:season.completedThroughWeek??season.regularSeasonEndWeek,fullyObservedWeeks:scopes.fullyObservedRegularSeasonWeeks.length,wins,losses,ties,pointsFor:fromCents(pf),pointsAgainst:fromCents(pa)}
}
