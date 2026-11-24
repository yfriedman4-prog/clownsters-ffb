import {resolveLeagueEras} from '../config/leagueEras.js'
export function resolveHistoryTimeframe(scopes,selection={era:'all'}) {
  const eras=resolveLeagueEras(scopes.gameEligibleSeasons)
  const era=eras.find(e=>e.id===selection.era)
  const from=selection.era==='custom'?selection.start:era?.start
  const to=selection.era==='custom'?selection.end:era?.end
  return {start:from,end:to,eras,years:Object.values(scopes.gameEligibleSeasons).map(s=>s.season).filter(y=>from!=null&&to!=null&&y>=from&&y<=to).sort((a,b)=>a-b)}
}
