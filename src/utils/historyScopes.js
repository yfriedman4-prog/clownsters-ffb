import {validateVersionedSeason} from './seasonContract.js'
/** Unified validated selectors shared by League History consumers. */
export const LEGACY_COMPLETED_SEASONS = Object.freeze([2006,2007,2008,2009,2012,2013,2014,2015,2016,2017,2018,2019,2020,2021,2022,2023,2024,2025])
const fail = message => { throw new Error(`History scope validation: ${message}`) }
const integer = n => Number.isInteger(n) && n >= 1
function freeze(value) {
  if (value && typeof value==='object' && !Object.isFrozen(value)) { Object.values(value).forEach(freeze);Object.freeze(value) }
  return value
}
function lifecycle(season) {
  const first=season.regularSeasonStartWeek,last=season.regularSeasonEndWeek
  if (!integer(season.season) || !integer(first) || !integer(last) || first>last) fail('invalid season or regular-season boundaries')
  if (season.regularSeasonWeeks != null && season.regularSeasonWeeks!==last-first+1) fail(`${season.season}: inconsistent regular-season length`)
  const through=season.completedThroughWeek
  if (through!=null && (!Number.isInteger(through) || through<first-1 || through>last)) fail(`${season.season}: invalid completedThroughWeek`)
  const legacy=season.seasonStatus==null && season.lifecycle==null && LEGACY_COMPLETED_SEASONS.includes(season.season)
  if (legacy) {
    if (through!=null && through!==last) fail(`${season.season}: legacy completion contradicts regular-season marker`)
    if (!['champion','runnerUp','thirdPlace'].every(k=>season.podium?.[k]?.managerId)) fail(`${season.season}: legacy completion requires its imported podium`)
    return {state:'legacy_completed',legacy:true,active:false,regularSeasonComplete:true,leagueSeasonComplete:true}
  }
  if (season.lifecycle) {
    const {phase,regularSeasonComplete,leagueSeasonComplete}=season.lifecycle
    const phases={regular_season:'active_regular_season',postseason_pending:'regular_season_complete',postseason:'postseason_in_progress',finalized:'finalized'}
    if (!Object.hasOwn(phases,phase) || typeof regularSeasonComplete!=='boolean' || typeof leagueSeasonComplete!=='boolean') fail(`${season.season}: invalid lifecycle declaration`)
    if (regularSeasonComplete!==(phase!=='regular_season') || leagueSeasonComplete!==(phase==='finalized')) fail(`${season.season}: contradictory lifecycle flags`)
    if (through==null || (regularSeasonComplete && through!==last)) fail(`${season.season}: lifecycle requires a consistent regular-season completion marker`)
    if (season.seasonStatus!=null && !['in_progress','complete'].includes(season.seasonStatus)) fail(`${season.season}: unknown legacy status`)
    if (season.seasonStatus==='complete' && !leagueSeasonComplete || season.seasonStatus==='in_progress' && leagueSeasonComplete) fail(`${season.season}: conflicting lifecycle and seasonStatus`)
    return {state:phases[phase],legacy:false,active:!leagueSeasonComplete,regularSeasonComplete,leagueSeasonComplete}
  }
  if (season.seasonStatus==='in_progress') {
    if (through==null) fail(`${season.season}: active season requires completedThroughWeek`)
    // A cutoff alone does not certify final regular-season standings.
    return {state:'active_regular_season',legacy:false,active:true,regularSeasonComplete:false,leagueSeasonComplete:false}
  }
  if (season.seasonStatus==='complete') {
    if (through!==last) fail(`${season.season}: completed season requires its final regular-season marker`)
    return {state:'finalized',legacy:false,active:false,regularSeasonComplete:true,leagueSeasonComplete:true}
  }
  if (season.seasonStatus!=null) fail(`${season.season}: unsupported seasonStatus`)
  return {state:'unknown',legacy:false,active:false,regularSeasonComplete:false,leagueSeasonComplete:false}
}
function gameCompletion(season,life,game,regular) {
  if(season.schemaVersion===2)return game.status==='completed'?'completed':'unplayed'
  if (game.status!=null && !['completed','scheduled','in_progress'].includes(game.status)) fail(`${season.season}: invalid matchup status`)
  if (regular && (life.legacy || season.completedThroughWeek!=null)) {
    const completed=life.legacy || game.week<=season.completedThroughWeek
    if (game.status!=null && (game.status==='completed')!==completed) fail(`${season.season}: matchup status contradicts regular-season marker`)
    return completed ? 'completed':'unplayed'
  }
  if (game.status==='completed') return 'completed'
  if (game.status==='scheduled' || game.status==='in_progress') return 'unplayed'
  // Historical export rows are observed scores, but their postseason bracket is unknown.
  return life.legacy ? 'completed':'unknown'
}
const scopeMap = rows => Object.fromEntries(rows.map(s=>[s.season,s]))
export function buildHistoryScopes(history,{managerIds,includeCurrentSeason=true}={}) {
  if (!Array.isArray(managerIds) || !managerIds.length || managerIds.some(id=>typeof id!=='string'||!id) || new Set(managerIds).size!==managerIds.length) fail('provide unique canonical managerIds from the existing registry')
  if (typeof includeCurrentSeason!=='boolean') fail('includeCurrentSeason must be boolean')
  const canonical=new Set(managerIds),raw=Array.isArray(history)?history:Object.values(history??{})
  const seasons=structuredClone(raw).sort((a,b)=>a.season-b.season)
  const years=new Set(),lifecycles={},regular=[],postseason=[],unplayed=[],unclassified=[],weeks=[],warnings=[]
  const active=[],completionBySeason={}
  for (const s of seasons) {
    if (years.has(s.season)) fail(`duplicate season ${s.season}`)
    years.add(s.season)
    if(s.schemaVersion!=null){if(s.schemaVersion!==2)fail(`${s.season}: unsupported schemaVersion`);completionBySeason[s.season]=validateVersionedSeason(s,{managerIds})}
    const life=lifecycle(s);lifecycles[s.season]=life
    if (life.active) active.push(s)
    const roster=s.seasonTeams?.map(t=>t.managerId)
    if (!roster?.length || new Set(roster).size!==roster.length || roster.some(id=>!canonical.has(id))) fail(`${s.season}: invalid canonical season roster`)
    const rosterIds=new Set(roster)
    for (const collection of [s.standings??[],Object.values(s.podium??{})]) {
      const ids=collection.map(t=>t?.managerId)
      if (ids.some(id=>!rosterIds.has(id)) || new Set(ids).size!==ids.length) fail(`${s.season}: invalid standing/podium identities`)
    }
    for (const [id,evidence] of Object.entries(s.playoffQualification??{})) {
      if (!rosterIds.has(id) || !['qualified','not_qualified','unknown'].includes(evidence?.status) || typeof evidence?.verified!=='boolean') fail(`${s.season}: invalid qualification evidence`)
    }
    if (!Array.isArray(s.matchups)) fail(`${s.season}: matchups must be an array`)
    const identities=new Set(),sourceIds=new Set(),regularParticipants=new Set(),byWeek=new Map()
    for (const g of s.matchups) {
      if (!integer(g.week) || g.week<s.regularSeasonStartWeek) fail(`${s.season}: invalid matchup week`)
      const home=g.home?.managerId,away=g.away?.managerId
      if (!rosterIds.has(home)||!rosterIds.has(away)||home===away) fail(`${s.season}: invalid matchup participants`)
      const identity=`${s.season}:${g.week}:${[home,away].sort().join(':')}`
      if (identities.has(identity) || (g.id!=null && sourceIds.has(g.id))) fail(`${s.season}: duplicate or conflicting matchup identity ${identity}`)
      identities.add(identity);if(g.id!=null) sourceIds.add(g.id)
      const isRegular=g.week<=s.regularSeasonEndWeek
      if (isRegular) for (const id of [home,away]) {
        const key=`${g.week}:${id}`
        if(regularParticipants.has(key)) fail(`${s.season}: participant appears twice in regular-season week ${g.week}`)
        regularParticipants.add(key)
      }
      const completion=gameCompletion(s,life,g,isRegular)
      if (completion==='completed' && ![g.home.score,g.away.score].every(Number.isFinite)) fail(`${s.season}: missing or nonfinite completed scores`)
      if (!isRegular && g.bracket!=null && !(s.schemaVersion===2?['championship','consolation','placement','unknown']:['championship','consolation','unknown']).includes(g.bracket)) fail(`${s.season}: unsupported bracket classification`)
      const match={...g,season:s.season,identity,completion,classification:isRegular?'regular_season':g.bracketVerified===true ? g.bracket??'unknown':'unknown'}
      if(completion==='unplayed') unplayed.push(match)
      else if(completion==='unknown') unclassified.push(match)
      else if(isRegular) {
        regular.push(match)
        if(!byWeek.has(g.week)) byWeek.set(g.week,[])
        byWeek.get(g.week).push(match)
      } else postseason.push(match)
    }
    for (const key of Object.keys(s.weeklyParticipants??{})) if (!integer(Number(key)) || Number(key)<s.regularSeasonStartWeek || Number(key)>s.regularSeasonEndWeek) fail(`${s.season}: invalid expected-week declaration`)
    let completeWeeks=0
    for(let week=s.regularSeasonStartWeek;week<=s.regularSeasonEndWeek;week++) {
      const expected=s.weeklyParticipants?.[week]??roster
      if(!Array.isArray(expected)||new Set(expected).size!==expected.length||expected.length%2!==0||expected.some(id=>!rosterIds.has(id))) fail(`${s.season}: invalid expected weekly participants`)
      const games=byWeek.get(week)??[],observed=games.flatMap(g=>[g.home.managerId,g.away.managerId])
      const full=expected.length>0&&observed.length===expected.length&&expected.every(id=>observed.includes(id))
      if(full) {weeks.push({season:s.season,week,matchups:games,managerIds:expected});completeWeeks++}
      else if(life.legacy || week<=(s.completedThroughWeek??0) || s.schemaVersion===2&&games.length>0) warnings.push(`${s.season} Week ${week}: completed schedule is not fully observed; weekly awards withheld`)
    }
    if(life.regularSeasonComplete && completeWeeks!==s.regularSeasonEndWeek-s.regularSeasonStartWeek+1) fail(`${s.season}: completed regular season lacks fully observed weeks`)
  }
  if(active.length>1) fail(`multiple active seasons: ${active.map(s=>s.season).join(', ')}`)
  const gameEligible=s=>lifecycles[s.season].leagueSeasonComplete || includeCurrentSeason&&lifecycles[s.season].active
  const eligibleYears=new Set(seasons.filter(gameEligible).map(s=>s.season))
  return freeze({
    allAvailableSeasons:scopeMap(seasons),completedLeagueSeasons:scopeMap(seasons.filter(s=>lifecycles[s.season].leagueSeasonComplete)),
    completedRegularSeasons:scopeMap(seasons.filter(s=>lifecycles[s.season].regularSeasonComplete)),activeSeason:active[0]??null,
    gameEligibleSeasons:scopeMap(seasons.filter(gameEligible)),lifecycles,
    completedRegularSeasonMatchups:regular.filter(g=>eligibleYears.has(g.season)),
    completedPostseasonMatchups:postseason.filter(g=>eligibleYears.has(g.season)),
    fullyObservedRegularSeasonWeeks:weeks.filter(w=>eligibleYears.has(w.season)),
    // Inventory scopes remain available even if active game statistics are excluded.
    unplayedMatchups:unplayed,unclassifiedMatchups:unclassified,validationWarnings:warnings,
    ...(Object.keys(completionBySeason).length?{completionBySeason}:{}),
    includeCurrentSeason,canonicalManagerIds:[...managerIds],
  })
}
export function eligibleForCompletedRegularStatistics(scopes,year) {
  return Boolean(scopes.completedRegularSeasons[year])
}
export function eligibleForPostseasonAchievement(scopes,year,place='champion') {
  if(!['champion','runnerUp','thirdPlace'].includes(place)) throw new Error('Unknown podium place')
  const s=scopes.allAvailableSeasons[year],life=scopes.lifecycles[year]
  return Boolean(s?.podium?.[place]?.managerId && (life.legacy||s.postseasonResults?.verified===true) && (place!=='champion'||life.leagueSeasonComplete))
}
export function getPlayoffQualification(scopes,year,managerId) {
  const evidence=scopes.allAvailableSeasons[year]?.playoffQualification?.[managerId]
  return evidence?.verified===true ? evidence.status:'unknown'
}
export function getParticipation(scopes,managerId) {
  const years=[...new Set(scopes.completedRegularSeasonMatchups.filter(g=>[g.home.managerId,g.away.managerId].includes(managerId)).map(g=>g.season))]
  return freeze({participatedSeasons:years.length,completedParticipationSeasons:years.filter(y=>Boolean(scopes.completedLeagueSeasons[y])).length,completedRegularParticipationSeasons:years.filter(y=>Boolean(scopes.completedRegularSeasons[y])).length,seasonYears:years.sort((a,b)=>a-b)})
}
export function meetsMinimumSeasonThreshold(scopes,managerId,minimum) {
  if(!integer(minimum)) throw new Error('Minimum season threshold must be a positive integer supplied by the existing consumer')
  return getParticipation(scopes,managerId).completedParticipationSeasons>=minimum
}
