import { ScoringHeaders, ScoringValues } from '../../components/history/ScoringColumns.jsx'
import { useHistoryScoring } from '../../components/history/useHistoryScoring.js'
import { compareScores, nextSort } from '../../utils/historyScoring.js'
import { sumScores } from '../../utils/scoringCents.js'
import { formatScore, formatRawPPG } from '../../utils/scoreDisplay.js'
import { useState } from 'react'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceDot } from 'recharts'
import { aggregateHistory } from '../../utils/historyAnalytics'
import { resolveHistoryTimeframe } from '../../utils/historyTimeframes.js'
import HistoryInclusionControl from '../../components/history/HistoryInclusionControl.jsx'

function HistoryOverview({
  availableSeasons,
  historicalSeasons,
  getManagerName,
  onSelectManager,
  scopes,
  onInclusionChange,
}) {

  const [leaderMetric, setLeaderMetric] = useState('championships')
  const [showAllLeaders, setShowAllLeaders] = useState(false)
  const [timeframe,setTimeframe]=useState({era:'all'})
  const {start:startSeason,end:endSeason,eras,years:effectiveYears}=resolveHistoryTimeframe(scopes,timeframe)
  const setStartSeason=start=>setTimeframe({era:'custom',start,end:endSeason})
  const setEndSeason=end=>setTimeframe({era:'custom',start:startSeason,end})
const [managerSort, setManagerSort] = useState({
  key: 'winPercentage',
  direction: 'desc',
})
  const historyStats = aggregateHistory(
    historicalSeasons,
    startSeason,
    endSeason,
    {scopes}
  )
  const minSeason = Math.min(...availableSeasons)
const maxSeason = Math.max(...availableSeasons)
const sliderSeasons = [...new Set([...availableSeasons,...(timeframe.era==='custom'?[timeframe.start,timeframe.end]:[])])].sort((a,b)=>a-b)

const startSeasonIndex = sliderSeasons.indexOf(startSeason)
const endSeasonIndex = sliderSeasons.indexOf(endSeason)


const scores = useHistoryScoring(scopes, startSeason, endSeason)
const managerStandings = [...historyStats.managers].sort((a, b) => {
  const key = managerSort.key
  const direction = managerSort.direction === 'asc' ? 1 : -1

  if (key === 'manager') {
    return (
      getManagerName(a.managerId).localeCompare(
        getManagerName(b.managerId)
      ) * direction
    )
  }

  if (['rawPPG', 'adjustedPPG', 'ppgPlus'].includes(key)) {
    const difference = compareScores(scores.get(a.managerId)?.[key], scores.get(b.managerId)?.[key], managerSort.direction)
    if (difference) return difference
  } else if (a[key] !== b[key]) {
    return (a[key] - b[key]) * direction
  }

  if (b.wins !== a.wins) {
    return b.wins - a.wins
  }

  return getManagerName(a.managerId).localeCompare(
    getManagerName(b.managerId)
  )
})

const handleManagerSort = (key) => {
  setManagerSort((current) => {
    if (key !== 'manager' || current.key === key) return nextSort(current, key)
    return { key, direction: 'asc' }
  })
}

const getSortIndicator = (key) => {
  if (managerSort.key !== key) {
    return ''
  }

  return managerSort.direction === 'desc' ? ' ↓' : ' ↑'
}
 const winPercentageLeader =
  historyStats.leaders.winPercentage[0]
  const winsLeaders = historyStats.leaders.wins
const championshipLeaders = historyStats.leaders.championships
const podiumLeaders = historyStats.leaders.podiums
  const timeline = historyStats.seasons
    .filter((season) => season.season >= startSeason && season.season <= endSeason)
    .sort((a, b) => a.season - b.season)
    .map((season) => {
      const scores = (season.matchups ?? [])
        .filter((game) => game.week >= season.regularSeasonStartWeek && game.week <= season.regularSeasonEndWeek)
        .flatMap((game) => [game.home?.score, game.away?.score])
        .filter((score) => Number.isFinite(score))
      return {
        season: season.season,
        average: scores.length ? sumScores(scores) / scores.length : null,
        games: scores.length / 2,
      }
    })
  const scoredSeasons = timeline.filter((entry) => entry.average !== null)
  const highest = scoredSeasons.reduce((best, entry) => !best || entry.average > best.average ? entry : best, null)
  const lowest = scoredSeasons.reduce((best, entry) => !best || entry.average < best.average ? entry : best, null)
  const leaderMetrics = [
    { key: 'championships', label: 'Championships' },
    { key: 'podiums', label: 'Podiums' },
    { key: 'winPercentage', label: 'Win %' },
    { key: 'wins', label: 'Total Wins' },
    { key: 'pointsFor', label: 'Points For' },
    { key: 'pointsPerGame', label: 'Points / Game' },
  ]
  // Require three selected seasons where available; in a shorter range,
  // require participation in every selected season.
  const minimumSeasons = historyStats.minimumWinPctSeasons
  const eligibleLeaders = historyStats.managers
    .filter((manager) => {
      if (leaderMetric === 'championships') return manager.championships > 0
      if (leaderMetric === 'podiums') return manager.podiums > 0
      if (leaderMetric === 'winPercentage' || leaderMetric === 'pointsPerGame') {
        return (manager.rateEligibleSeasons??manager.seasons) >= minimumSeasons && manager.games > 0
      }
      return manager.games > 0
    })
    .sort((a, b) => b[leaderMetric] - a[leaderMetric] || b.wins - a.wins || getManagerName(a.managerId).localeCompare(getManagerName(b.managerId)))
  const leaderMax = Math.max(1, ...eligibleLeaders.map((manager) => manager[leaderMetric]))
  const championshipYears = new Map()
  historyStats.seasons.forEach((season) => {
    const id = season.podium?.champion?.managerId
    if (id) championshipYears.set(id, [...(championshipYears.get(id) ?? []), season.season])
  })
  const formatLeaderValue = (manager) => {
    const value = manager[leaderMetric]
    if (leaderMetric === 'winPercentage') return `${value.toFixed(1)}%`
    if (leaderMetric === 'pointsFor') return formatScore(value)
    if (leaderMetric === 'pointsPerGame') return formatRawPPG(manager)
    return String(value)
  }
  const leaderDetails = (manager) => {
    if (leaderMetric === 'championships') return `Titles: ${(championshipYears.get(manager.managerId) ?? []).join(', ')}`
    if (leaderMetric === 'podiums') return `${manager.championships} first · ${manager.runnerUps} second · ${manager.thirdPlaces} third`
    if (leaderMetric === 'winPercentage') return `${manager.wins}-${manager.losses}${manager.ties ? `-${manager.ties}` : ''} · ${manager.games} games`
    if (leaderMetric === 'wins') return `${manager.wins}-${manager.losses}${manager.ties ? `-${manager.ties}` : ''} · ${manager.seasons} seasons`
    if (leaderMetric === 'pointsFor') return `${manager.games} regular-season games`
    return `${manager.games} regular-season games · ${formatScore(manager.pointsFor)} total PF`
  }
  const selectedSeasonCount=effectiveYears.length
  const activeEra=timeframe.era
  const handleEraSelect=era=>setTimeframe({era:era.id})

  return (
    <section className="history-overview">
      <div className="history-header">
        <div>
          <div className="eyebrow">CLOWNSTERS FFB</div>
          <h1>League Overview</h1>
          <p>
            All-time records, championships, and manager performance
            across league history.
          </p>
        </div>

        <div className="history-era">
          {startSeason}–{endSeason}
        </div>
      </div>

      <div className="history-range-panel">
        <div className="history-range-header">
          <div>
            <div className="eyebrow">TIMEFRAME</div>
            <h2>League Era</h2>
          </div>

          <strong>
            {startSeason}–{endSeason}
          </strong>
        </div>

        <div className="history-era-presets">
          {eras.map((era) => (
            <button
              key={era.id}
              type="button"
              className={activeEra === era.id ? 'active' : ''}
              disabled={!era.years.length}
              onClick={() => handleEraSelect(era)}
            >
              {era.label}
            </button>
          ))}

          {activeEra === 'custom' && (
            <span className="history-era-custom">Custom</span>
          )}
        </div>

       <div className="history-range-slider">
  <div className="history-range-labels">
    <span>{startSeason}</span>
    <span>{endSeason}</span>
  </div>

  <div className="history-range-track-wrap">
    <div className="history-range-track" />

    <div
      className="history-range-selected"
      style={{
  left: `${
    (startSeasonIndex /
      (Math.max(1,sliderSeasons.length - 1))) *
    100
  }%`,
  right: `${
    100 -
    (endSeasonIndex /
      (Math.max(1,sliderSeasons.length - 1))) *
      100
  }%`,
}}
    />

    <input
  type="range"
  min="0"
  max={sliderSeasons.length - 1}
  step="1"
  value={startSeasonIndex}
  onChange={(event) => {
    const nextIndex = Number(event.target.value)

    if (nextIndex <= endSeasonIndex) {
      setStartSeason(sliderSeasons[nextIndex])
    }
  }}
  className="history-range-input history-range-start"
  aria-label="Starting season"
/>

  <input
  type="range"
  min="0"
  max={sliderSeasons.length - 1}
  step="1"
  value={endSeasonIndex}
  onChange={(event) => {
    const nextIndex = Number(event.target.value)

    if (nextIndex >= startSeasonIndex) {
      setEndSeason(sliderSeasons[nextIndex])
    }
  }}
  className="history-range-input history-range-end"
  aria-label="Ending season"
/>
  </div>

  <div className="history-range-extents">
    <span>{minSeason}</span>
    <span>{maxSeason}</span>
  </div>
  <div className="history-range-summary">
  <strong>
    {startSeason}–{endSeason}
  </strong>
  <span>·</span>
  <span>
    {selectedSeasonCount}{' '}
    {selectedSeasonCount === 1 ? 'season' : 'seasons'}{historyStats.completedSeasonCount!=null ? ` · ${historyStats.completedSeasonCount} completed` : ''}
  </span>
</div>
</div>
      <HistoryInclusionControl scopes={scopes} onChange={onInclusionChange}/>
      </div>
      {effectiveYears.length===0 || historyStats.managers.length===0 ? <p className="history-empty-state">No eligible games in the selected range. Include Current Season or choose another timeframe.</p> : <>
      <section className="history-timeline-card" aria-label="Historical league scoring timeline">
        <div className="history-timeline-heading">
          <div><div className="eyebrow">LEAGUE HISTORY TIMELINE</div><h2>How League Scoring Evolved</h2>
            <p>Average points per team per regular-season matchup, for the selected seasons.</p></div>
          <strong>{startSeason}–{endSeason}</strong>
        </div>
        {scoredSeasons.length ? <>
          <div className="history-timeline-chart" role="img" aria-label="Line chart of average team scores by season">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={timeline} margin={{ top: 20, right: 20, left: 6, bottom: 8 }}>
                <CartesianGrid vertical={false} stroke="#34445a" strokeDasharray="3 4" />
                <XAxis dataKey="season" stroke="#aab7ca" tickLine={false} interval="preserveStartEnd" />
                <YAxis tickFormatter={formatScore} stroke="#aab7ca" tickLine={false} domain={['auto', 'auto']} width={70} />
                <Tooltip contentStyle={{ background: '#182438', border: '1px solid #52627a', borderRadius: 8, color: '#f1f5f9' }}
                  formatter={(value) => [formatScore(value), 'Avg team points']} labelFormatter={(year) => `Season ${year}${scopes.activeSeason?.season===Number(year)&&scopes.includeCurrentSeason?` · In progress · Through Week ${scopes.activeSeason.completedThroughWeek}`:''}`} />
                <Line type="monotone" dataKey="average" name="Avg team points" stroke="#39d6b0" strokeWidth={3} dot={{ r: 3 }} connectNulls={false} />
                {highest && <ReferenceDot x={highest.season} y={highest.average} r={6} fill="#e4ba65" stroke="#101827" />}
                {lowest && lowest.season !== highest?.season && <ReferenceDot x={lowest.season} y={lowest.average} r={6} fill="#ef7878" stroke="#101827" />}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="history-timeline-milestones">
            <div><span>Highest average</span><strong>{highest.season}</strong><small>{formatScore(highest.average)} points per team</small></div>
            <div><span>Lowest average</span><strong>{lowest.season}</strong><small>{formatScore(lowest.average)} points per team</small></div>
            <div><span>Seasons with scores</span><strong>{scoredSeasons.length}</strong><small>Within the selected range</small></div>
          </div>
        </> : <p>No completed regular-season scoring data in this range.</p>}
      </section>
      <section className="history-league-leaders" aria-label="League leaders">
        <div className="history-timeline-heading">
          <div><div className="eyebrow">MANAGER LEADERBOARD</div><h2>League Leaders</h2>
            <p>Rankings across the selected seasons, grouped by historical manager identity.</p></div>
          <strong>{startSeason}–{endSeason}</strong>
        </div>
        <div className="history-leader-metrics" role="group" aria-label="Leaderboard metric">
          {leaderMetrics.map((metric) => <button key={metric.key} type="button"
            className={leaderMetric === metric.key ? 'active' : ''}
            aria-pressed={leaderMetric === metric.key}
            onClick={() => { setLeaderMetric(metric.key); setShowAllLeaders(false) }}>{metric.label}</button>)}
        </div>
        {(leaderMetric === 'winPercentage' || leaderMetric === 'pointsPerGame') &&
          <p className="history-leader-note">Qualification: at least {minimumSeasons} completed {minimumSeasons === 1 ? 'season' : 'seasons'} in the selected range. Win % counts ties as half a win.</p>}
        <div className="history-leader-list">
          {(showAllLeaders ? eligibleLeaders : eligibleLeaders.slice(0, 10)).map((manager, index) => <div className="history-leader-entry" key={manager.managerId}>
            <div className="history-leader-entry-top">
              <button type="button" className="history-leader-manager" onClick={() => onSelectManager(manager.managerId)}>
                <span className="history-leader-rank">{index + 1}.</span> {getManagerName(manager.managerId)}
              </button>
              <strong>{formatLeaderValue(manager)}</strong>
            </div>
            <div className="history-leader-track"><div className="history-leader-fill" style={{ width: `${Math.max(0, manager[leaderMetric] / leaderMax * 100)}%` }} /></div>
            <div className="history-leader-detail">{leaderDetails(manager)}</div>
          </div>)}
          {!eligibleLeaders.length && <p>No qualifying managers in this range.</p>}
        </div>
        {eligibleLeaders.length > 10 && (
          <button type="button" className="history-leader-expand" aria-expanded={showAllLeaders}
            onClick={() => setShowAllLeaders((current) => !current)}>
            {showAllLeaders ? "Show Top 10" : `Show All Managers (${eligibleLeaders.length})`}
          </button>
        )}
      </section>
     <div className="history-overview-records">
  <div className="history-overview-record-card">
    <span>MOST WINS</span>

    <strong>
      {winsLeaders
        .map((manager) => getManagerName(manager.managerId))
        .join(' · ')}
    </strong>

    <div>
      {winsLeaders[0].wins} wins
    </div>
  </div>

  {championshipLeaders.length>0 && <div className="history-overview-record-card">
    <span>MOST CHAMPIONSHIPS</span>

  <strong className="history-leader-name-list">
  {championshipLeaders.map((manager) => (
    <span key={manager.managerId}>
      {getManagerName(manager.managerId)}
    </span>
  ))}
</strong>

    <div>
  {championshipLeaders[0].championships}{' '}
  {championshipLeaders[0].championships === 1
    ? 'title'
    : 'titles'}
  {championshipLeaders.length > 1 ? ' each' : ''}
</div>
  </div>}

  {podiumLeaders.length>0 && <div className="history-overview-record-card">
    <span>MOST PODIUMS</span>

   <strong className="history-leader-name-list">
  {podiumLeaders.map((manager) => (
    <span key={manager.managerId}>
      {getManagerName(manager.managerId)}
    </span>
  ))}
</strong>

   <div>
  {podiumLeaders[0].podiums}{' '}
  {podiumLeaders[0].podiums === 1
    ? 'podium'
    : 'podiums'}
  {podiumLeaders.length > 1 ? ' each' : ''}
</div>
  </div>}

  {winPercentageLeader && <div className="history-overview-record-card">
    <span>BEST WIN %</span>

    <strong>
      {getManagerName(winPercentageLeader.managerId)}
    </strong>

    <div>
      {winPercentageLeader.winPercentage.toFixed(1)}%
      {' · '}
      {winPercentageLeader.wins}-{winPercentageLeader.losses}
{winPercentageLeader.ties > 0
  ? `-${winPercentageLeader.ties}`
  : ''}
    </div>

    <small>
      {winPercentageLeader.seasons}{' '}
      {winPercentageLeader.seasons === 1
        ? 'season'
        : 'seasons'}
    </small>
  </div>}
</div>
<div className="history-manager-section">
  <div className="history-section-header">
    <div>
      <div className="eyebrow">MANAGER PERFORMANCE</div>
      <h2>Manager Standings</h2>
    </div>

    <div className="history-manager-count">
      {managerStandings.length} managers
    </div>
  </div>

  <div className="history-manager-table-wrap">
    <div className="history-manager-table">
    <div className="history-manager-row history-manager-heading">
  <button
    type="button"
    onClick={() => handleManagerSort('manager')}
    className={managerSort.key === 'manager' ? 'active-sort' : ''}
  >
    MANAGER{getSortIndicator('manager')}
  </button>

  <button
    type="button"
    onClick={() => handleManagerSort('seasons')}
    className={managerSort.key === 'seasons' ? 'active-sort' : ''}
  >
    SEASONS{getSortIndicator('seasons')}
  </button>

  <button
    type="button"
    onClick={() => handleManagerSort('wins')}
    className={managerSort.key === 'wins' ? 'active-sort' : ''}
  >
    W-L-T{getSortIndicator('wins')}
  </button>

  <button
    type="button"
    onClick={() => handleManagerSort('winPercentage')}
    className={
      managerSort.key === 'winPercentage' ? 'active-sort' : ''
    }
  >
    WIN %{getSortIndicator('winPercentage')}
  </button>

  <ScoringHeaders sort={managerSort} onSort={handleManagerSort} />

  <button
    type="button"
    onClick={() => handleManagerSort('playoffAppearances')}
    className={
      managerSort.key === 'playoffAppearances' ? 'active-sort' : ''
    }
  >
    PLAYOFFS{getSortIndicator('playoffAppearances')}
  </button>

  <button
    type="button"
    onClick={() => handleManagerSort('playoffPercentage')}
    className={
      managerSort.key === 'playoffPercentage' ? 'active-sort' : ''
    }
  >
    PLAYOFF %{getSortIndicator('playoffPercentage')}
  </button>

  <button
    type="button"
    onClick={() => handleManagerSort('championships')}
    className={
      managerSort.key === 'championships' ? 'active-sort' : ''
    }
  >
    TITLES{getSortIndicator('championships')}
  </button>

  <button
    type="button"
    onClick={() => handleManagerSort('runnerUps')}
    className={
      managerSort.key === 'runnerUps' ? 'active-sort' : ''
    }
  >
    RUNNER-UP{getSortIndicator('runnerUps')}
  </button>

  <button
    type="button"
    onClick={() => handleManagerSort('podiums')}
    className={managerSort.key === 'podiums' ? 'active-sort' : ''}
  >
    PODIUMS{getSortIndicator('podiums')}
  </button>
</div>

      {managerStandings.map((manager) => (
        <div
          className="history-manager-row"
          key={manager.managerId}
        >
         <button
  type="button"
  className="history-manager-name history-manager-link"
  onClick={() => onSelectManager(manager.managerId)}
>
  {getManagerName(manager.managerId)}
</button>

          <div>{manager.seasons}{manager.completedSeasons!=null && manager.completedSeasons!==manager.seasons && <small className="history-scope-note"> · {manager.completedSeasons} completed</small>}</div>

         <div>
  {manager.wins}-{manager.losses}
  {manager.ties > 0 ? `-${manager.ties}` : ''}
</div>

          <div className="history-manager-winpct">
            {manager.winPercentage.toFixed(1)}%
          </div>

          <ScoringValues row={scores.get(manager.managerId)} />
          <div>
  {manager.playoffEligibleSeasons === 0 ? 'Pending' : manager.playoffAppearances}
</div>

<div>
  {manager.playoffEligibleSeasons === 0 ? 'Pending' : `${manager.playoffPercentage.toFixed(1)}%`}
</div>

          <div className="history-manager-title-count">
            {manager.completedSeasons === 0 ? 'Pending' : manager.championships}
          </div>

          <div>{manager.completedSeasons === 0 ? 'Pending' : manager.runnerUps}</div>

          <div>{manager.completedSeasons === 0 ? 'Pending' : manager.podiums}</div>
        </div>
      ))}
    </div>
  </div>
</div>
    </>}
    </section>
  )
}

export default HistoryOverview
