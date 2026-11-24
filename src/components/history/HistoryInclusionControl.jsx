import './HistoryInclusionControl.css'
export default function HistoryInclusionControl({scopes,onChange}) {
  const active=scopes.activeSeason
  let status='Completed seasons only'
  if(scopes.includeCurrentSeason&&active){
    const summary=scopes.completionBySeason?.[active.season],phase=active.lifecycle?.phase
    status=`${active.season} · In progress · Through Week ${active.completedThroughWeek}`
    if(summary?.initialized)status=`${active.season} · Initialized · No completed games`
    else if(phase==='postseason_pending')status=`${active.season} · Regular season complete · Postseason pending`
    else if(phase==='postseason')status=`${active.season} · Postseason in progress`
    else if(summary&&scopes.completedRegularSeasonMatchups.some(g=>g.season===active.season&&g.week>active.completedThroughWeek))status=`${active.season} · In progress · ${summary.completedRegularMatchups} completed games · ${active.completedThroughWeek<active.regularSeasonStartWeek?'No contiguous completed weeks':`Contiguous through Week ${active.completedThroughWeek}`} `
  }
  return <div className="history-inclusion-control"><label><input type="checkbox" role="switch" checked={scopes.includeCurrentSeason} onChange={e=>onChange(e.target.checked)}/>Include Current Season</label><span role="status">{status}</span></div>
}
