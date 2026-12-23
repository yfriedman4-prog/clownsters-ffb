// Existing page identifiers; nested history pages remain reachable through Managers/Overview.
export const navigationPages = {
  current: [['dashboard','Dashboard'],['standings','Standings'],['matchups','Matchups'],['teams','Teams'],['analytics','Analytics'],['playoffs','Playoff Scenarios'],['midseason','Midseason Report']],
  history: [['overview','Overview'],['history','Seasons'],['managers','Managers'],['records','Records'],['scoring-analytics','Scoring Analytics'],['era-comparisons','Era Comparisons']],
}
export function visibleNavigationPages(mode, season) {
  const pages = navigationPages[mode] ?? []
  if (mode === 'current' && season && season.completedThroughWeek >= (season.regularSeasonEndWeek ?? season.regularSeasonWeeks)) {
    const visible = pages.filter(([id]) => id !== 'playoffs' && id !== 'midseason')
    if (season.lifecycle?.regularSeasonComplete && !season.lifecycle.leagueSeasonComplete &&
        ['postseason_pending','postseason'].includes(season.lifecycle.phase)) visible.push(['postseason','Playoffs'])
    return visible
  }
  return pages
}

export function validNavigationPage(mode,page,saved={},season) {
  const allowed=visibleNavigationPages(mode,season).map(([id])=>id)
  if (mode==='history') allowed.push('manager-profile','rivalry-detail')
  if (!allowed.includes(page)) return false
  if (['manager-profile','rivalry-detail'].includes(page) && !saved.selectedManagerId) return false
  if (page==='rivalry-detail' && !saved.rivalryOpponentId) return false
  return true
}
export function restoreSectionPages(saved,season) {
  const result={current:'dashboard',history:'overview'}
  for (const mode of ['current','history']) {
    const page=saved?.sectionPages?.[mode]
    if (validNavigationPage(mode,page,saved,season)) result[mode]=page
  }
  if (saved?.mode === 'current' || saved?.mode === 'history') {
    if (validNavigationPage(saved.mode,saved.page,saved,season)) result[saved.mode]=saved.page
    else if (saved.mode === 'current') result.current='dashboard'
  }
  return result
}
