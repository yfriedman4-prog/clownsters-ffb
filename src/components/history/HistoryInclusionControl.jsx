import './HistoryInclusionControl.css'
export default function HistoryInclusionControl({scopes,onChange}) {
  const active=scopes.activeSeason
  return <div className="history-inclusion-control"><label><input type="checkbox" role="switch" checked={scopes.includeCurrentSeason} onChange={e=>onChange(e.target.checked)}/>Include Current Season</label><span role="status">{scopes.includeCurrentSeason&&active?`${active.season} · In progress · Through Week ${active.completedThroughWeek}`:'Completed seasons only'}</span></div>
}
