// Independent raw-fixture oracle: no production selectors or analytics are used.
export function observations(season) {
 const games=season.matchups.filter(g=>g.week>=season.regularSeasonStartWeek&&g.week<=season.completedThroughWeek)
 const rows=season.seasonTeams.map(t=>{const scores=games.filter(g=>[g.home.managerId,g.away.managerId].includes(t.managerId)).map(g=>g.home.managerId===t.managerId?[g.home.score,g.away.score]:[g.away.score,g.home.score]);return {...t,games:scores.length,wins:scores.filter(([a,b])=>a>b).length,losses:scores.filter(([a,b])=>a<b).length,ties:scores.filter(([a,b])=>a===b).length,pointsFor:+scores.reduce((n,[a])=>n+a,0).toFixed(2),pointsAgainst:+scores.reduce((n,[,b])=>n+b,0).toFixed(2)}})
 const pf=+rows.reduce((n,r)=>n+r.pointsFor,0).toFixed(2)
 return {games,rows,pf,teamGames:games.length*2,ppg:pf/(games.length*2),remaining:season.matchups.length-games.length}
}
