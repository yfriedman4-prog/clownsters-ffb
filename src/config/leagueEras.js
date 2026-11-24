/** Fixed historical definitions. Null bounds resolve against the chosen eligibility scope. */
export const LEAGUE_ERAS = Object.freeze([
  Object.freeze({id:'all',label:'All Time',start:null,end:null}),
  Object.freeze({id:'high-school',label:'High School',start:2006,end:2009}),
  Object.freeze({id:'revival',label:'Revival',start:2012,end:2017}),
  Object.freeze({id:'modern',label:'Modern',start:2018,end:null}),
])
export function resolveLeagueEras(seasons,{startSeason,endSeason}={}) {
  for(const year of [startSeason,endSeason]) if(year!=null&&(!Number.isInteger(year)||year<1))throw new Error('Explicit season range must contain positive integer years')
  if(startSeason!=null&&endSeason!=null&&startSeason>endSeason)throw new Error('Explicit season range is reversed')
  const rows=Array.isArray(seasons)?seasons:Object.values(seasons??{})
  if(rows.some(s=>!Number.isInteger(s?.season)||s.season<1))throw new Error('Era scope must contain season objects with valid years')
  const years=[...new Set(rows.map(s=>s.season))].sort((a,b)=>a-b)
  const first=years[0],last=years.at(-1)
  return Object.freeze(LEAGUE_ERAS.map(era=>{
    const from=Math.max(era.start??first??Infinity,startSeason??-Infinity)
    const through=Math.min(era.end??last??-Infinity,endSeason??Infinity)
    const eligible=years.filter(y=>y>=from&&y<=through)
    // No calendar-year expansion, phantom gap years, or widening of explicit ranges.
    return Object.freeze({id:era.id,label:era.label,start:eligible.length?from:null,end:eligible.length?through:null,years:Object.freeze(eligible)})
  }))
}
