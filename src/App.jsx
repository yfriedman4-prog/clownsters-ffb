import { formatScore } from './utils/scoreDisplay.js'
import { buildHistoryScopes } from './utils/historyScopes.js'
import { integratedSeason,embeddedH2HSeasons } from './utils/historyIntegration.js'
import HistoryInclusionControl from './components/history/HistoryInclusionControl.jsx'
import { useHistoryPreferences } from './hooks/useHistoryPreferences.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import DashboardNavigation from './components/DashboardNavigation.jsx'
import { validNavigationPage,restoreSectionPages } from './utils/navigation.js'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
// import seasonData from './data/2025.json'
// import matchupData from './data/2025-matchups.json'
import SeasonHistory from './pages/history/SeasonHistory'
import MidseasonReport from './pages/MidseasonReport'
import PlayoffScenarios from './pages/PlayoffScenarios'
import CurrentPlayoffs from './pages/CurrentPlayoffs.jsx'
const historicalSeasonModules = import.meta.glob(
  './data/history/seasons/*.json',
  { eager: true, import: 'default' }
)

const historicalSeasons = Object.fromEntries(
  Object.values(historicalSeasonModules).map((season) => [
    season.season,
    season,
  ])
)
const completedHistoricalSeasons = Object.fromEntries(
  Object.entries(historicalSeasons).filter(
    ([, season]) => season.seasonStatus !== 'in_progress'
  )
)
const CURRENT_SEASON = 2026
const currentSeason = historicalSeasons[CURRENT_SEASON]
const completedCurrentMatchups = currentSeason.matchups.filter(
  (matchup) => matchup.week <= currentSeason.completedThroughWeek
)
const scheduledCurrentMatchups = currentSeason.matchups
const currentTeamNames = Object.fromEntries(currentSeason.seasonTeams.map(t=>[t.managerId,t.teamName]))
const currentTeams = currentSeason.seasonTeams.map(t=>t.managerId)
const seasonData = {
  year: CURRENT_SEASON, weeks: currentSeason.completedThroughWeek,
  teams: currentTeams, teamNames: currentTeamNames,
  scores: Object.fromEntries(currentTeams.map(managerId=>[managerId,
    Array.from({length:currentSeason.completedThroughWeek},(_,i)=>{
      const game=completedCurrentMatchups.find(g=>g.week===i+1&&(g.home.managerId===managerId||g.away.managerId===managerId))
      if(!game)throw new Error(`Missing completed result for ${managerId}, Week ${i+1}`)
      return game.home.managerId===managerId?game.home.score:game.away.score
    })])),
}
const matchupData = {matchups:Array.from({length:currentSeason.completedThroughWeek},(_,i)=>({
  week:i+1,games:completedCurrentMatchups.filter(g=>g.week===i+1).map(g=>[g.home.managerId,g.away.managerId]),
}))}
const currentScheduleData = {
  matchups: Array.from(
    { length: currentSeason.regularSeasonWeeks },
    (_, index) => {
      const week = index + 1

      return {
        week,
        games: currentSeason.matchups
          .filter((matchup) => matchup.week === week)
          .map((matchup) => ({
            home: {...matchup.home,teamName:currentTeamNames[matchup.home.managerId]},
            away: {...matchup.away,teamName:currentTeamNames[matchup.away.managerId]},
            isCompleted:
              week <= currentSeason.completedThroughWeek,
          })),
      }
    }
  ),
}
const managersById = Object.fromEntries(
  managerRegistry.managers.map((manager) => [
    manager.id,
    manager,
  ])
)

const getManagerName = (managerId) =>
  managersById[managerId]?.displayName ?? managerId
import HistoryOverview from './pages/history/HistoryOverview'
import ScoringAnalytics from './pages/history/ScoringAnalytics'
import EraComparisons from './pages/history/EraComparisons'
import ManagerProfile from './pages/history/ManagerProfile'
import ManagerDirectory from './pages/history/ManagerDirectory'
import HeadToHeadMatrix from './pages/history/HeadToHeadMatrix'
import RivalryDetail from './pages/history/RivalryDetail'
import { calculateStandings } from './utils/standings'
import './App.css'
import RecordBook from './pages/history/RecordBook'
import managerRegistry from './data/history/managers.json'

const availableSeasons = Object.keys(completedHistoricalSeasons)
  .map(Number)
  .sort((a, b) => b - a)

const weeklyAwards = seasonData.teams.map((team) => ({
  team: currentTeamNames[team], managerId: team,
  wins: 0,
  weeks: [],
}))

for (let week = 0; week < seasonData.weeks; week++) {
  const weeklyScores = seasonData.teams.map((team) => ({
    team: currentTeamNames[team], managerId: team,
    score: seasonData.scores[team][week],
  }))

  const highestScore = Math.max(
    ...weeklyScores.map((item) => item.score)
  )

  weeklyScores
    .filter((item) => item.score === highestScore)
    .forEach((winner) => {
      const manager = weeklyAwards.find(
        (item) => item.managerId === winner.managerId
      )

      manager.wins += 1
      manager.weeks.push({
        week: week + 1,
        score: winner.score,
      })
    })
}

weeklyAwards.sort((a, b) => {
  if (b.wins !== a.wins) {
    return b.wins - a.wins
  }

  return a.team.localeCompare(b.team)
})
const calculatePowerRankings = (seasonData, matchupData) => {
  const standings = calculateStandings(seasonData, matchupData)

  const powerRankings = standings.map((team) => {
    const teamScores = seasonData.scores[team.managerId ?? team.team]

    const recentScores = teamScores.slice(-3)

    const recentAverage =
      recentScores.reduce((sum, score) => sum + score, 0) /
      recentScores.length

    const allPlayGames =
      team.allPlayWins +
      team.allPlayLosses +
      (team.allPlayTies || 0)

    const allPlayPct =
      allPlayGames > 0
        ? (
            team.allPlayWins +
            (team.allPlayTies || 0) * 0.5
          ) / allPlayGames
        : 0

    const recordGames =
      team.wins + team.losses + team.ties

    const recordPct =
      recordGames > 0
        ? (team.wins + team.ties * 0.5) / recordGames
        : 0

    return {
      ...team,
      recentAverage,
      allPlayPct,
      recordPct,
    }
  })

  const getRankScore = (value, values) => {
    const sorted = [...values].sort((a, b) => a - b)

    if (sorted.length <= 1) return 100

    const below = sorted.filter((item) => item < value).length
    const equal = sorted.filter((item) => item === value).length

    const averageRank = below + (equal - 1) / 2

    return (averageRank / (sorted.length - 1)) * 100
  }

  const allPlayValues = powerRankings.map(
    (team) => team.allPlayPct
  )

  // Power ratings historically rank PF averages at two decimals.
  const scoringValues = powerRankings.map(team => Number(team.averagePF.toFixed(2)))

  const recentFormValues = powerRankings.map(
    (team) => team.recentAverage
  )

  const recordValues = powerRankings.map(
    (team) => team.recordPct
  )

  return powerRankings
    .map((team, index) => {
      const allPlayScore = getRankScore(
        team.allPlayPct,
        allPlayValues
      )

      const scoringScore = getRankScore(
        scoringValues[index],
        scoringValues
      )

      const formScore = getRankScore(
        team.recentAverage,
        recentFormValues
      )

      const recordScore = getRankScore(
        team.recordPct,
        recordValues
      )

      const powerScore =
        allPlayScore * 0.4 +
        scoringScore * 0.3 +
        formScore * 0.2 +
        recordScore * 0.1

      return {
        ...team,
        allPlayScore,
        scoringScore,
        formScore,
        recordScore,
        powerScore,
      }
    })
    .sort((a, b) => b.powerScore - a.powerScore)
}
const POWER_CHART_COLORS = [
  '#4f8cff',
  '#ff8a3d',
  '#a7b0c0',
  '#ffc233',
  '#65b5ff',
  '#74c44f',
  '#3559a6',
  '#d45c13',
  '#777777',
  '#a47b00',
  '#2d7db8',
  '#467d2b',
]
const NAV_STORAGE_KEY = 'clownsters-navigation-v1'

function readSavedNavigation() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(NAV_STORAGE_KEY) || 'null')
    if (!saved || !['current', 'history'].includes(saved.mode)) return null
    if (!validNavigationPage(saved.mode,saved.page,saved,currentSeason)) {
      if (saved.mode !== 'current') return null
      saved.page = 'dashboard'
    }
    if (['manager-profile', 'rivalry-detail'].includes(saved.page) &&
        (!saved.selectedManagerId || !managersById[saved.selectedManagerId])) return null
    if (saved.page === 'rivalry-detail' &&
        (!saved.rivalryOpponentId || !managersById[saved.rivalryOpponentId])) return null
    return saved
  } catch {
    return null
  }
}

function App() {
  const {includeCurrentSeason,setIncludeCurrentSeason}=useHistoryPreferences()
  const historyScopes=useMemo(()=>buildHistoryScopes(historicalSeasons,{managerIds:managerRegistry.managers.map(m=>m.id),includeCurrentSeason}),[includeCurrentSeason])
  const availableHistorySeasons=Object.keys(historyScopes.gameEligibleSeasons).map(Number).sort((a,b)=>b-a)
  const [savedNavigation] = useState(readSavedNavigation)
  const [mode, setMode] = useState(savedNavigation?.mode ?? 'current')
  const [page, setPage] = useState(savedNavigation?.page ?? 'dashboard')
  const sectionPages=useRef(restoreSectionPages(savedNavigation,currentSeason))
  const switchSection=next=>{
    if (next===mode) return
    sectionPages.current[mode]=page
    setMode(next)
    setPage(sectionPages.current[next])
  }
  const [activeSeason, setActiveSeason] = useState(
    Object.hasOwn(historicalSeasons,savedNavigation?.activeSeason)
      ? savedNavigation.activeSeason : availableHistorySeasons[0]??availableSeasons[0]
  )
  const [selectedManagerId, setSelectedManagerId] = useState(savedNavigation?.selectedManagerId ?? null)
  const [rivalryOpponentId, setRivalryOpponentId] = useState(savedNavigation?.rivalryOpponentId ?? null)
  const [managersView, setManagersView] = useState(savedNavigation?.managersView === 'matrix' ? 'matrix' : 'profiles')
  const [managerProfileOrigin, setManagerProfileOrigin] = useState(
    ['overview', 'managers', 'history', 'records'].includes(savedNavigation?.managerProfileOrigin)
      ? savedNavigation.managerProfileOrigin : 'overview'
  )

  useEffect(() => {
    try {
      sectionPages.current[mode]=page
      window.localStorage.setItem(NAV_STORAGE_KEY, JSON.stringify({
        mode, page, activeSeason, selectedManagerId, rivalryOpponentId,
        managersView, managerProfileOrigin, sectionPages:sectionPages.current,
      }))
    } catch {
      // Navigation continues to work if browser storage is unavailable.
    }
  }, [mode, page, activeSeason, selectedManagerId, rivalryOpponentId, managersView, managerProfileOrigin])
  const effectiveHistorySeason=availableHistorySeasons.includes(activeSeason)?activeSeason:availableHistorySeasons[0]
  const activeHistoricalSeason=integratedSeason(historyScopes,effectiveHistorySeason)
  const changeHistoryInclusion=value=>{
    setIncludeCurrentSeason(value)
    if(!value && activeSeason===historyScopes.activeSeason?.season)setActiveSeason(availableSeasons[0])
  }
  const [selectedWeek, setSelectedWeek] = useState(1)
  const [selectedTeam, setSelectedTeam] = useState(null)
  const [pfMode, setPfMode] = useState('total')
const [paMode, setPaMode] = useState('total')
const [highlightedPowerTeam, setHighlightedPowerTeam] =
  useState(null)
  const standings = calculateStandings(seasonData, matchupData)
const [highlightedPointsTeam, setHighlightedPointsTeam] =
  useState(null)
  const selectedWeekData = currentScheduleData.matchups.find(
  (week) => week.week === selectedWeek
)
const getTeamWeeklyResults = (managerId) => {
  return currentScheduleData.matchups
    .map((weekData) => {
      const game = weekData.games.find(
        (game) =>
          game.home.managerId === managerId ||
          game.away.managerId === managerId
      )

      if (!game) return null

      const isHome = game.home.managerId === managerId
      const team = isHome ? game.home : game.away
      const opponent = isHome ? game.away : game.home

      if (!game.isCompleted) {
        return {
          week: weekData.week,
          opponent: opponent.teamName,
          isCompleted: false,
        }
      }

      let result = 'T'

      if (team.score > opponent.score) result = 'W'
      if (team.score < opponent.score) result = 'L'

      return {
        week: weekData.week,
        opponent: opponent.teamName,
        score: team.score,
        opponentScore: opponent.score,
        result,
        margin: team.score - opponent.score,
        isCompleted: true,
      }
    })
    .filter(Boolean)
}
const scoringRankings = [...standings].sort(
  (a, b) => b.pointsFor - a.pointsFor
)

const allPlayRankings = [...standings].sort(
  (a, b) => b.expectedWins - a.expectedWins
)

const luckRankings = [...standings].sort(
  (a, b) => b.luck - a.luck
)
const pointsAgainstRankings = [...standings].sort(
  (a, b) => b.averagePA - a.averagePA
)

const maxPointsFor = Math.max(
  ...standings.map((team) => team.pointsFor)
)

const maxExpectedWins = Math.max(
  ...standings.map((team) => team.expectedWins)
)
const maxAveragePA = Math.max(
  ...standings.map((team) => team.averagePA)
)
const maxAbsLuck = Math.max(
  ...standings.map((team) => Math.abs(team.luck))
)
  const leader = standings[0]
  const highestScorer = [...standings].sort(
    (a, b) => b.highScore - a.highScore
  )[0]
  const luckiest = [...standings].sort(
    (a, b) => b.luck - a.luck
  )[0]
  const unluckiest = [...standings].sort(
    (a, b) => a.luck - b.luck
  )[0]
const highestScoringTeam = [...standings].sort(
  (a, b) => b.pointsFor - a.pointsFor
)[0]

const highestWeeklyScore = [...standings].sort(
  (a, b) => b.highScore - a.highScore
)[0]

const lowestWeeklyScore = [...standings].sort(
  (a, b) => a.lowScore - b.lowScore
)[0]

const bestPointDifferential = [...standings].sort(
  (a, b) => b.pointDifferential - a.pointDifferential
)[0]
const [standingsSort, setStandingsSort] = useState({
  key: 'rank',
  direction: 'asc',
})
const [powerSort, setPowerSort] = useState({
  key: 'powerRank',
  direction: 'asc',
})
const [playoffView, setPlayoffView] = useState(null)
const [recordOrigin, setRecordOrigin] = useState(null)
const returnToRecords = () => {
  setPlayoffView(current => current ?? {})
  setPage('records')
  requestAnimationFrame(() => document.getElementById(recordOrigin)?.focus())
  setRecordOrigin(null)
}
const handleStandingsSort = (key) => {
  setStandingsSort((current) => {
    if (current.key === key) {
      return {
        key,
        direction: current.direction === 'asc' ? 'desc' : 'asc',
      }
    }

    return {
      key,
      direction:
        key === 'rank' || key === 'team'
          ? 'asc'
          : 'desc',
    }
  })
}
const handlePowerSort = (key) => {
  setPowerSort((current) => {
    if (current.key === key) {
      return {
        key,
        direction: current.direction === 'asc' ? 'desc' : 'asc',
      }
    }

    return {
      key,
      direction:
        key === 'powerRank' || key === 'team'
          ? 'asc'
          : 'desc',
    }
  })
}

const getPowerSortIndicator = (key) => {
  if (powerSort.key !== key) return ''

  return powerSort.direction === 'asc' ? ' ▲' : ' ▼'
}
const sortedStandings = [...standings].sort((a, b) => {
  const { key, direction } = standingsSort

  let valueA
  let valueB

  switch (key) {
    case 'rank':
      valueA = standings.indexOf(a)
      valueB = standings.indexOf(b)
      break

    case 'team':
      valueA = a.team
      valueB = b.team
      break

    case 'record':
      valueA = a.wins + a.ties * 0.5
      valueB = b.wins + b.ties * 0.5
      break

    case 'pointsFor':
      valueA = a.pointsFor
      valueB = b.pointsFor
      break

    case 'pointsAgainst':
      valueA = a.pointsAgainst
      valueB = b.pointsAgainst
      break

    case 'averagePF':
      valueA = a.averagePF
      valueB = b.averagePF
      break

    case 'pointDifferential':
      valueA = a.pointDifferential
      valueB = b.pointDifferential
      break

    case 'allPlay':
      valueA = a.allPlayWins + a.allPlayTies * 0.5
      valueB = b.allPlayWins + b.allPlayTies * 0.5
      break

    case 'expectedWins':
      valueA = a.expectedWins
      valueB = b.expectedWins
      break

    case 'luck':
      valueA = a.luck
      valueB = b.luck
      break

    default:
      return 0
  }

  if (typeof valueA === 'string') {
    return direction === 'asc'
      ? valueA.localeCompare(valueB)
      : valueB.localeCompare(valueA)
  }

  return direction === 'asc'
    ? valueA - valueB
    : valueB - valueA
})
const getSortIndicator = (key) => {
  if (standingsSort.key !== key) return ''

  return standingsSort.direction === 'asc' ? ' ▲' : ' ▼'
}
const calculatedPowerRankings =
  calculatePowerRankings(seasonData, matchupData)
  const powerRankingTrend = Array.from(
  { length: currentSeason.completedThroughWeek },
  (_, index) => {
    const throughWeek = index + 1

    const trendSeasonData = {
      ...seasonData,
      weeks: throughWeek,
      scores: Object.fromEntries(
        seasonData.teams.map((team) => [
          team,
          seasonData.scores[team].slice(0, throughWeek),
        ])
      ),
    }

    const trendMatchupData = {
      matchups: matchupData.matchups.filter(
        (week) => week.week <= throughWeek
      ),
    }

    const rankings = calculatePowerRankings(
      trendSeasonData,
      trendMatchupData
    )

    return {
      week: throughWeek,
      rankings,
    }
  }
)
const powerTrendChartData = powerRankingTrend.map((weekData) => {
  const row = {
    week: `Week ${weekData.week}`,
  }

  weekData.rankings.forEach((team) => {
    row[team.managerId] = Number(team.powerScore.toFixed(1))
  })

  return row
})
const cumulativePointsChartData = Array.from(
  { length: currentSeason.completedThroughWeek },
  (_, index) => {
    const throughWeek = index + 1

    const cumulativeTotals = seasonData.teams
      .map((team) => ({
        team,
        points: seasonData.scores[team]
          .slice(0, throughWeek)
          .reduce((sum, score) => sum + score, 0),
      }))
      .sort((a, b) => b.points - a.points)

    const row = {
      week: `Week ${throughWeek}`,
    }

    cumulativeTotals.forEach((team, rankIndex) => {
      row[team.team] = rankIndex + 1
    })

    return row
  }
)
  const sortedPowerRankings = [...calculatedPowerRankings].sort((a, b) => {
  const { key, direction } = powerSort

  let valueA
  let valueB

  switch (key) {
    case 'powerRank':
      valueA = calculatedPowerRankings.indexOf(a)
      valueB = calculatedPowerRankings.indexOf(b)
      break

    case 'team':
      valueA = a.team
      valueB = b.team
      break

    case 'powerScore':
      valueA = a.powerScore
      valueB = b.powerScore
      break

    case 'record':
      valueA = a.wins + a.ties * 0.5
      valueB = b.wins + b.ties * 0.5
      break

    case 'allPlay':
      valueA =
        a.allPlayWins + (a.allPlayTies || 0) * 0.5
      valueB =
        b.allPlayWins + (b.allPlayTies || 0) * 0.5
      break

    case 'averagePF':
      valueA = a.averagePF
      valueB = b.averagePF
      break

    case 'recentAverage':
      valueA = a.recentAverage
      valueB = b.recentAverage
      break

    default:
      return 0
  }

  if (typeof valueA === 'string') {
    return direction === 'asc'
      ? valueA.localeCompare(valueB)
      : valueB.localeCompare(valueA)
  }

  return direction === 'asc'
    ? valueA - valueB
    : valueB - valueA
})
  return (
    <div className="app">
      <DashboardNavigation season={currentSeason} mode={mode} page={['manager-profile','rivalry-detail'].includes(page) ? managerProfileOrigin : page} onModeChange={switchSection} onPageChange={id=>{setRecordOrigin(null);setPage(id);if(id==='teams')setSelectedTeam(null)}} />
  {mode === 'history' && page === 'history' && (
  <div className="season navigation-season">
    <select
      className="season-select"
      value={effectiveHistorySeason}
      onChange={(event) => {
        setActiveSeason(Number(event.target.value))
      }}
      aria-label="Select season"
    >
      {availableHistorySeasons.map((year) => (
        <option key={year} value={year}>
          {year} Season
        </option>
      ))}
    </select>
  </div>
)}

      <main className="dashboard">
{page !== 'dashboard' &&
page !== 'standings' &&
page !== 'matchups' &&
page !== 'teams' &&
page !== 'analytics' &&
page !== 'midseason' &&
page !== 'playoffs' &&
page !== 'postseason' &&
page !== 'history' &&
  page !== 'overview' &&
  page !== 'managers' &&
    page !== 'manager-profile' &&
  page !== 'rivalry-detail' &&
  page !== 'era-comparisons' &&
  page !== 'scoring-analytics' &&
  page !== 'records' ? (
      <section className="placeholder-page">
    <div className="eyebrow">CLOWNSTERS FFB</div>

    <h1>
      {page.charAt(0).toUpperCase() + page.slice(1)}
    </h1>

    <p>
      This section is under construction.
    </p>
  </section>
) : page === 'postseason' ? (
    <CurrentPlayoffs season={currentSeason} getManagerName={getManagerName} />
) : page === 'playoffs' ? (
    <PlayoffScenarios season={currentSeason} />
) : page === 'midseason' ? (
    <MidseasonReport />
) : page === 'dashboard' ? (
    <>

        <section className="hero">
  <div>
    <div className="eyebrow">
      {CURRENT_SEASON} SEASON · LEAGUE LEADER
    </div>
            <h1>{leader.team}</h1>
            <div className="hero-record">
              {leader.wins}-{leader.losses}
            </div>
          </div>

          <div className="hero-stat">
            <span>{formatScore(leader.pointsFor)}</span>
            <small>POINTS FOR</small>
          </div>

          <div className="hero-stat">
            <span>{formatScore(leader.averagePF)}</span>
            <small>AVG / WEEK</small>
          </div>

          <div className="hero-stat">
            <span>
              {leader.luck > 0 ? '+' : ''}
              {leader.luck.toFixed(1)}
            </span>
            <small>LUCK</small>
          </div>
        </section>

        <section className="cards">

          <div className="card">
            <div className="card-icon">🔥</div>
            <div>
              <div className="card-label">BEST WEEK</div>
              <div className="card-value">{highestScorer.team}</div>
              <div className="card-detail">
                {formatScore(highestScorer.highScore)} pts
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-icon">🍀</div>
            <div>
              <div className="card-label">LUCKIEST</div>
              <div className="card-value">{luckiest.team}</div>
              <div className="card-detail">
                +{luckiest.luck.toFixed(1)} wins
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-icon">💀</div>
            <div>
              <div className="card-label">UNLUCKIEST</div>
              <div className="card-value">{unluckiest.team}</div>
              <div className="card-detail">
                {unluckiest.luck.toFixed(1)} wins
              </div>
            </div>
          </div>

        </section>

        <section className="panel">

          <div className="panel-header">
            <div>
              <div className="eyebrow">{CURRENT_SEASON} LEAGUE TABLE</div>
              <h2>Standings</h2>
            </div>
          </div>

          <div className="standings">

            <div className="standings-row standings-heading">
              <div>#</div>
              <div>TEAM</div>
              <div>RECORD</div>
              <div>PF</div>
              <div>DIFF</div>
              <div>xW</div>
              <div>LUCK</div>
            </div>

            {standings.map((team, index) => (
              <div className="standings-row" key={team.managerId}>

                <div className="rank">{index + 1}</div>

                <div className="team-name">{team.team}</div>

                <div>
                  {team.wins}-{team.losses}
                </div>

                <div>{formatScore(team.pointsFor)}</div>

                <div
                  className={
                    team.pointDifferential >= 0
                      ? 'positive'
                      : 'negative'
                  }
                >
                  {team.pointDifferential > 0 ? '+' : ''}
                  {formatScore(team.pointDifferential)}
                </div>

                <div>{team.expectedWins.toFixed(1)}</div>

                <div
                  className={
                    team.luck >= 0
                      ? 'positive'
                      : 'negative'
                  }
                >
                  {team.luck > 0 ? '+' : ''}
                  {team.luck.toFixed(1)}
                </div>

              </div>
            ))}

          </div>

        </section>
    </>
) : null}
{mode === 'history' && page === 'overview' && (
<HistoryOverview
  scopes={historyScopes}
  onInclusionChange={changeHistoryInclusion}
  availableSeasons={Object.keys(historyScopes.gameEligibleSeasons).map(Number)}
  historicalSeasons={completedHistoricalSeasons}
  getManagerName={getManagerName}
  onSelectManager={(managerId) => {
  setSelectedManagerId(managerId)
  setManagerProfileOrigin('overview')
  setPage('manager-profile')
}}
/>
)}
{mode === 'history' && page === 'era-comparisons' && (
  <EraComparisons historicalSeasons={historicalSeasons} scopes={historyScopes} inclusionControl={<HistoryInclusionControl scopes={historyScopes} onChange={changeHistoryInclusion}/>} getManagerName={getManagerName} />
)}
{mode === 'history' && page === 'scoring-analytics' && (
  <ScoringAnalytics historicalSeasons={historicalSeasons} scopes={historyScopes} inclusionControl={<HistoryInclusionControl scopes={historyScopes} onChange={changeHistoryInclusion}/>} getManagerName={getManagerName} />
)}
{mode === 'history' && page === 'managers' && (
  <div className="history-managers-hub">
    <div className="h2h-view-toggle" role="group" aria-label="Managers view">
      <button type="button" className={managersView === 'profiles' ? 'active' : ''} aria-pressed={managersView === 'profiles'} onClick={() => setManagersView('profiles')}>Manager Profiles</button>
      <button type="button" className={managersView === 'matrix' ? 'active' : ''} aria-pressed={managersView === 'matrix'} onClick={() => setManagersView('matrix')}>H2H Matrix</button>
    </div>
    {managersView === 'profiles' ? (
      <ManagerDirectory
        scopes={historyScopes}
        inclusionControl={<HistoryInclusionControl scopes={historyScopes} onChange={changeHistoryInclusion}/>}
        historicalSeasons={historyScopes.gameEligibleSeasons}
        getManagerName={getManagerName}
        onSelectManager={(managerId) => {
          setSelectedManagerId(managerId)
          setManagerProfileOrigin('managers')
          setPage('manager-profile')
        }}
      />
    ) : (
      <HeadToHeadMatrix
        scopes={historyScopes}
        inclusionControl={<HistoryInclusionControl scopes={historyScopes} onChange={changeHistoryInclusion}/>}
        historicalSeasons={embeddedH2HSeasons(historyScopes)}
        getManagerName={getManagerName}
        onSelectManager={(managerId) => {
          setSelectedManagerId(managerId)
          setManagerProfileOrigin('managers')
          setPage('manager-profile')
        }}
      />
    )}
  </div>
)}
{mode === 'history' && page === 'records' && (
  <RecordBook
    playoffView={playoffView}
    setPlayoffView={setPlayoffView}
    onRecordLink={(origin, { managerId, season }) => {
      setRecordOrigin(origin)
      if (season != null) {
        setActiveSeason(season)
        setPage('history')
        requestAnimationFrame(() => document.querySelector('.post-bracket')?.scrollIntoView())
      } else {
        setSelectedManagerId(managerId)
        setManagerProfileOrigin('records')
        setPage('manager-profile')
        requestAnimationFrame(() => document.querySelector('.history-profile-back')?.focus())
      }
    }}
    scopes={historyScopes}
    inclusionControl={<HistoryInclusionControl scopes={historyScopes} onChange={changeHistoryInclusion}/>}
    historicalSeasons={completedHistoricalSeasons}
    getManagerName={getManagerName}
  />
)}
{mode === 'history' &&
  page === 'manager-profile' &&
  selectedManagerId && (
    <ManagerProfile
      onSelectSeason={(year, showBracket) => {
        setActiveSeason(year)
        setPage('history')
        requestAnimationFrame(() => {
          const target = showBracket ? '.post-bracket' : '.history-header'
          document.querySelector(target)?.scrollIntoView()
        })
      }}
      managerId={selectedManagerId}
      historicalSeasons={historyScopes.gameEligibleSeasons}
      scopes={historyScopes}
      inclusionControl={<HistoryInclusionControl scopes={historyScopes} onChange={changeHistoryInclusion}/>}
      h2hSeasons={embeddedH2HSeasons(historyScopes)}
      getManagerName={getManagerName}
      onBack={managerProfileOrigin === 'records' ? returnToRecords : () => setPage(managerProfileOrigin)}
      onSelectRivalry={(opponentId) => { setRivalryOpponentId(opponentId); setPage('rivalry-detail') }}
      backLabel={
  managerProfileOrigin === 'records' ? 'Playoff Records' : managerProfileOrigin === 'managers'
    ? 'Managers'
    : managerProfileOrigin === 'history' ? 'Seasons' : 'Overview'
}
    />
  )}
{mode === 'history' && page === 'rivalry-detail' && selectedManagerId && rivalryOpponentId && (
  <RivalryDetail managerId={selectedManagerId} opponentId={rivalryOpponentId} inclusionControl={<HistoryInclusionControl scopes={historyScopes} onChange={changeHistoryInclusion}/>} historicalSeasons={embeddedH2HSeasons(historyScopes)} getManagerName={getManagerName} onBack={() => setPage('manager-profile')} />
)}
{page === 'standings' && (
  <section className="panel">
    <div className="page-header">
      <div className="eyebrow">{CURRENT_SEASON} SEASON</div>
      <h1>League Standings</h1>
      <p>Full season standings and performance metrics.</p>
    </div>

    <div className="full-standings">
 <div className="full-row full-heading">
  <button
    className="sort-header"
    onClick={() => handleStandingsSort('rank')}
  >
    #{getSortIndicator('rank')}
  </button>

  <button
    className="sort-header"
    onClick={() => handleStandingsSort('team')}
  >
    TEAM{getSortIndicator('team')}
  </button>

  <button
    className="sort-header"
    onClick={() => handleStandingsSort('record')}
  >
    RECORD{getSortIndicator('record')}
  </button>

  <button
    className="sort-header"
    onClick={() => handleStandingsSort('pointsFor')}
  >
    PF{getSortIndicator('pointsFor')}
  </button>

  <button
    className="sort-header"
    onClick={() => handleStandingsSort('pointsAgainst')}
  >
    PA{getSortIndicator('pointsAgainst')}
  </button>

  <button
    className="sort-header"
    onClick={() => handleStandingsSort('averagePF')}
  >
    AVG{getSortIndicator('averagePF')}
  </button>

  <button
    className="sort-header"
    onClick={() => handleStandingsSort('pointDifferential')}
  >
    DIFF{getSortIndicator('pointDifferential')}
  </button>

  <button
    className="sort-header"
    onClick={() => handleStandingsSort('allPlay')}
  >
    ALL-PLAY{getSortIndicator('allPlay')}
  </button>

  <button
    className="sort-header"
    onClick={() => handleStandingsSort('expectedWins')}
  >
    xW{getSortIndicator('expectedWins')}
  </button>

  <button
    className="sort-header"
    onClick={() => handleStandingsSort('luck')}
  >
    LUCK{getSortIndicator('luck')}
  </button>
</div>

   {sortedStandings.map((team) => (
        <div className="full-row" key={team.managerId}>
          <div className="rank">{standings.findIndex((item) => item.managerId === team.managerId) + 1}</div>

          <div className="team-name">{team.team}</div>

          <div>
            {team.wins}-{team.losses}
          </div>

          <div>{formatScore(team.pointsFor)}</div>

          <div>{formatScore(team.pointsAgainst)}</div>

          <div>{formatScore(team.averagePF)}</div>

          <div
            className={
              team.pointDifferential >= 0 ? 'positive' : 'negative'
            }
          >
            {team.pointDifferential > 0 ? '+' : ''}
            {formatScore(team.pointDifferential)}
          </div>

          <div>
            {team.allPlayWins}-{team.allPlayLosses}
          </div>

          <div>{team.expectedWins.toFixed(1)}</div>

          <div
            className={team.luck >= 0 ? 'positive' : 'negative'}
          >
            {team.luck > 0 ? '+' : ''}
            {team.luck.toFixed(1)}
          </div>
        </div>
      ))}
    </div>
  </section>
)}
{page === 'matchups' && (
  <section>
    <div className="matchups-header">
      <div>
        <div className="eyebrow">{CURRENT_SEASON} SEASON</div>
        <h1>Weekly Matchups</h1>
        <p>Select a week to view results.</p>
      </div>

      <select
        className="week-select"
        value={selectedWeek}
        onChange={(e) => setSelectedWeek(Number(e.target.value))}
      >
        {currentScheduleData.matchups.map((week) => (
          <option key={week.week} value={week.week}>
            Week {week.week}
          </option>
        ))}
      </select>
    </div>

    <div className="matchup-grid">
      {selectedWeekData.games.map((game) => {
  const teamA = game.home.teamName
  const teamB = game.away.teamName

  const scoreA = game.home.score
  const scoreB = game.away.score

  const winnerA = game.isCompleted && scoreA > scoreB
  const winnerB = game.isCompleted && scoreB > scoreA

  return (
    <div className="matchup-card" key={`${teamA}-${teamB}`}>
      <div
        className={`matchup-team ${
          winnerA ? 'winner' : ''
        }`}
      >
        <span>{teamA}</span>

        {game.isCompleted && (
          <strong>{formatScore(scoreA)}</strong>
        )}
      </div>

      <div
        className={`matchup-team ${
          winnerB ? 'winner' : ''
        }`}
      >
        <span>{teamB}</span>

        {game.isCompleted && (
          <strong>{formatScore(scoreB)}</strong>
        )}
      </div>

      <div className="matchup-footer">
        {game.isCompleted ? 'Final' : 'Scheduled'}
      </div>
    </div>
  )
})}
    </div>
  </section>
)}
{page === 'teams' && (
  <section>
    {selectedTeam ? (
      <div className="team-profile">

        <button
          className="back-button"
          onClick={() => setSelectedTeam(null)}
        >
          ← All Teams
        </button>

        <div className="profile-hero">
          <div>
            <div className="eyebrow">{CURRENT_SEASON} TEAM PROFILE</div>

            <h1>{selectedTeam.team}</h1>
           <div className="profile-manager">
  Managed by {getManagerName(selectedTeam.managerId)}
</div>

            <div className="profile-record">
              {selectedTeam.wins}-{selectedTeam.losses}
            </div>
          </div>

          <div className="profile-stat">
            <strong>{formatScore(selectedTeam.pointsFor)}</strong>
            <span>POINTS FOR</span>
          </div>

          <div className="profile-stat">
            <strong>{formatScore(selectedTeam.averagePF)}</strong>
            <span>AVG / WEEK</span>
          </div>

          <div className="profile-stat">
            <strong>{selectedTeam.expectedWins.toFixed(1)}</strong>
            <span>EXPECTED WINS</span>
          </div>

          <div className="profile-stat">
            <strong
              className={
                selectedTeam.luck >= 0 ? 'positive' : 'negative'
              }
            >
              {selectedTeam.luck > 0 ? '+' : ''}
              {selectedTeam.luck.toFixed(1)}
            </strong>
            <span>LUCK</span>
          </div>
        </div>

        <div className="profile-cards">
          <div className="profile-mini-card">
            <span>HIGH SCORE</span>
            <strong>{formatScore(selectedTeam.highScore)}</strong>
          </div>

          <div className="profile-mini-card">
            <span>LOW SCORE</span>
            <strong>{formatScore(selectedTeam.lowScore)}</strong>
          </div>

          <div className="profile-mini-card">
            <span>POINT DIFF</span>
            <strong
              className={
                selectedTeam.pointDifferential >= 0
                  ? 'positive'
                  : 'negative'
              }
            >
              {selectedTeam.pointDifferential > 0 ? '+' : ''}
              {formatScore(selectedTeam.pointDifferential)}
            </strong>
          </div>

          <div className="profile-mini-card">
            <span>ALL-PLAY</span>
            <strong>
              {selectedTeam.allPlayWins}-{selectedTeam.allPlayLosses}
            </strong>
          </div>
        </div>

        <div className="profile-results">
          <div className="profile-section-header">
            <div className="eyebrow">GAME LOG</div>
            <h2>Season Schedule</h2>
          </div>

          <div className="results-table">
            <div className="results-row results-heading">
              <div>WEEK</div>
              <div>OPPONENT</div>
              <div>RESULT</div>
              <div>PF</div>
              <div>PA</div>
              <div>MARGIN</div>
            </div>

            {getTeamWeeklyResults(selectedTeam.managerId).map((game) => (
  <div
    className="results-row"
    key={game.week}
  >
    <div>{game.week}</div>

    <div className="team-name">
      {game.opponent}
    </div>

    <div>
      {game.isCompleted ? (
        <span
          className={`result-badge result-${game.result.toLowerCase()}`}
        >
          {game.result}
        </span>
      ) : (
        <span>Scheduled</span>
      )}
    </div>

    <div>
      {game.isCompleted ? formatScore(game.score) : '—'}
    </div>

    <div>
      {game.isCompleted
        ? formatScore(game.opponentScore)
        : '—'}
    </div>

    <div
      className={
        game.isCompleted
          ? game.margin >= 0
            ? 'positive'
            : 'negative'
          : ''
      }
    >
      {game.isCompleted ? (
        <>
          {game.margin > 0 ? '+' : ''}
          {formatScore(game.margin)}
        </>
      ) : (
        '—'
      )}
    </div>
  </div>
))}
          </div>
        </div>

      </div>
    ) : (
      <>
        <div className="teams-header">
          <div>
            <div className="eyebrow">{CURRENT_SEASON} SEASON</div>
            <h1>Teams</h1>
            <p>Select a team to view its season profile.</p>
          </div>
        </div>

        <div className="teams-grid">
          {standings.map((team, index) => (
            <button
              className="team-card"
              key={team.managerId}
              onClick={() => setSelectedTeam(team)}
            >
              <div className="team-card-top">
                <span className="team-rank">
                  #{index + 1}
                </span>

                <span
                  className={
                    team.luck >= 0
                      ? 'team-luck positive'
                      : 'team-luck negative'
                  }
                >
                  {team.luck > 0 ? '+' : ''}
                  {team.luck.toFixed(1)} luck
                </span>
              </div>

             <div className="team-card-name">
  {team.team}
</div>

<div className="team-card-manager">
  {getManagerName(team.managerId)}
</div>

<div className="team-card-record">
  {team.wins}-{team.losses}
</div>

              <div className="team-card-stats">
                <div>
                  <strong>{formatScore(team.pointsFor)}</strong>
                  <span>POINTS FOR</span>
                </div>

                <div>
                  <strong>{formatScore(team.averagePF)}</strong>
                  <span>AVG / WEEK</span>
                </div>

                <div>
                  <strong>{team.expectedWins.toFixed(1)}</strong>
                  <span>xW</span>
                </div>
              </div>

              <div className="team-card-footer">
                View Team →
              </div>
            </button>
          ))}
        </div>
      </>
    )}
  </section>
)}
{page === 'analytics' && (
  <section>
    <div className="analytics-header">
      <div>
        <div className="eyebrow">{CURRENT_SEASON} SEASON</div>
        <h1>League Analytics</h1>
        <p>
          A deeper look at scoring strength, expected performance,
          and schedule luck.
        </p>
      </div>
    </div>
<div className="power-panel">

  <div className="power-header">
    <div>
      <div className="eyebrow">
  {CURRENT_SEASON} THROUGH WEEK {currentSeason.completedThroughWeek}
</div>
      <h2>Power Rankings</h2>
      <p>
        Team strength based on all-play performance, scoring,
        recent form, and actual record.
      </p>
    </div>

    <div className="power-formula">
      40% ALL-PLAY · 30% SCORING · 20% FORM · 10% RECORD
    </div>
  </div>

  <div className="power-table">

    <div className="power-row power-heading">
  <button
    className="sort-header"
    onClick={() => handlePowerSort('powerRank')}
  >
    #{getPowerSortIndicator('powerRank')}
  </button>

  <button
    className="sort-header"
    onClick={() => handlePowerSort('team')}
  >
    TEAM{getPowerSortIndicator('team')}
  </button>

  <button
    className="sort-header"
    onClick={() => handlePowerSort('powerScore')}
  >
    POWER{getPowerSortIndicator('powerScore')}
  </button>

  <button
    className="sort-header"
    onClick={() => handlePowerSort('record')}
  >
    RECORD{getPowerSortIndicator('record')}
  </button>

  <button
    className="sort-header"
    onClick={() => handlePowerSort('allPlay')}
  >
    ALL-PLAY{getPowerSortIndicator('allPlay')}
  </button>

  <button
    className="sort-header"
    onClick={() => handlePowerSort('averagePF')}
  >
    AVG PF{getPowerSortIndicator('averagePF')}
  </button>

  <button
    className="sort-header"
    onClick={() => handlePowerSort('recentAverage')}
  >
    LAST 3{getPowerSortIndicator('recentAverage')}
  </button>
</div>

{sortedPowerRankings.map((team) => (
      <div className="power-row" key={team.managerId}>

       <div className="power-rank">
  {calculatedPowerRankings.findIndex(
    (item) => item.managerId === team.managerId
  ) + 1}
</div>

        <div className="team-name">
          {team.team}
        </div>

        <div>
          <span className="power-score">
            {team.powerScore.toFixed(1)}
          </span>
        </div>

        <div>
          {team.wins}-{team.losses}
        </div>

        <div>
          {team.allPlayWins}-{team.allPlayLosses}
        </div>

        <div>
          {formatScore(team.averagePF)}
        </div>

        <div>
          {formatScore(team.recentAverage)}
        </div>

      </div>
    ))}

  </div>
</div>

{/* POWER RANKING TREND */}
<div className="trend-panel">
  <div className="trend-header">
    <div>
      <div className="eyebrow">POWER RANKINGS</div>
      <h2>Power Ranking Trend</h2>
      <p>
        Composite team strength after each completed week.
      </p>
      <small className="trend-hint">
        Click a team in the legend to isolate its trend.
      </small>
    </div>
  </div>

  <div className="trend-chart">
    <ResponsiveContainer width="100%" height={420}>
      <LineChart
        data={powerTrendChartData}
        margin={{
          top: 20,
          right: 20,
          left: 0,
          bottom: 10,
        }}
      >
        <CartesianGrid
          strokeDasharray="3 3"
          stroke="rgba(255,255,255,0.08)"
        />

        <XAxis
          dataKey="week"
          stroke="#8d9ab0"
          tickLine={false}
        />

        <YAxis
          domain={[0, 100]}
          stroke="#8d9ab0"
          tickLine={false}
        />

        <Tooltip
          contentStyle={{
            background: '#111827',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: '10px',
          }}
          formatter={(value) => [
            Number(value).toFixed(1),
            'Power',
          ]}
        />



        {seasonData.teams.map((team, index) => {
          const isHighlighted =
            !highlightedPowerTeam ||
            highlightedPowerTeam === team

          return (
            <Line
              key={team}
              type="monotone"
              dataKey={team}
              name={currentTeamNames[team]}
              stroke={
                POWER_CHART_COLORS[
                  index % POWER_CHART_COLORS.length
                ]
              }
              strokeWidth={
                highlightedPowerTeam === team ? 4 : 2.5
              }
              strokeOpacity={isHighlighted ? 1 : 0.12}
              dot={
                isHighlighted
                  ? {
                      r:
                        highlightedPowerTeam === team
                          ? 5
                          : 3,
                    }
                  : false
              }
              activeDot={{ r: 6 }}
            />
          )
        })}
      </LineChart>
    </ResponsiveContainer>

    <div className="trend-team-legend" aria-label="Select a team to isolate its trend">
      {seasonData.teams.map((team, index) => (
        <button
          key={team}
          type="button"
          className={`trend-team-legend-item${highlightedPowerTeam === team ? ' is-selected' : ''}${highlightedPowerTeam && highlightedPowerTeam !== team ? ' is-dimmed' : ''}`}
          onClick={() => setHighlightedPowerTeam((current) => current === team ? null : team)}
          aria-pressed={highlightedPowerTeam === team}
        >
          <span className="trend-team-legend-swatch" style={{ backgroundColor: POWER_CHART_COLORS[index % POWER_CHART_COLORS.length] }} />
          <span>{currentTeamNames[team]}</span>
        </button>
      ))}
    </div>
  </div>
</div>

{/* CUMULATIVE POINTS FOR */}
<div className="trend-panel">
  <div className="trend-header">
    <div>
      <div className="eyebrow">SCORING TREND</div>
<h2>Cumulative Points For Ranking</h2>
<p>
  Weekly rank based on cumulative points scored through each week.
</p>
<small className="trend-hint">
  Click a team in the legend to isolate its trend.
</small>
    </div>
  </div>

  <div className="trend-chart">
    <ResponsiveContainer width="100%" height={420}>
      <LineChart
        data={cumulativePointsChartData}
        margin={{
          top: 20,
          right: 20,
          left: 0,
          bottom: 10,
        }}
      >
        <CartesianGrid
          strokeDasharray="3 3"
          stroke="rgba(255,255,255,0.08)"
        />

        <XAxis
          dataKey="week"
          stroke="#8d9ab0"
          tickLine={false}
        />

       <YAxis
  domain={[1, 12]}
  reversed
  allowDecimals={false}
  ticks={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]}
  stroke="#8d9ab0"
  tickLine={false}
/>

        



        {seasonData.teams.map((team, index) => {
          const isHighlighted =
            !highlightedPointsTeam ||
            highlightedPointsTeam === team

          return (
            <Line
              key={team}
              type="linear"
              dataKey={team}
              name={currentTeamNames[team]}
              stroke={
                POWER_CHART_COLORS[
                  index % POWER_CHART_COLORS.length
                ]
              }
              strokeWidth={
                highlightedPointsTeam === team ? 4 : 2.5
              }
              strokeOpacity={isHighlighted ? 1 : 0.12}
              dot={
                isHighlighted
                  ? {
                      r:
                        highlightedPointsTeam === team
                          ? 5
                          : 3,
                    }
                  : false
              }
              activeDot={{ r: 6 }}
            />
          )
        })}
      </LineChart>
    </ResponsiveContainer>
  </div>

    <div className="trend-team-legend" aria-label="Select a team to isolate its trend">
      {seasonData.teams.map((team, index) => (
        <button
          key={team}
          type="button"
          className={`trend-team-legend-item${highlightedPointsTeam === team ? ' is-selected' : ''}${highlightedPointsTeam && highlightedPointsTeam !== team ? ' is-dimmed' : ''}`}
          onClick={() => setHighlightedPointsTeam((current) => current === team ? null : team)}
          aria-pressed={highlightedPointsTeam === team}
        >
          <span className="trend-team-legend-swatch" style={{ backgroundColor: POWER_CHART_COLORS[index % POWER_CHART_COLORS.length] }} />
          <span>{currentTeamNames[team]}</span>
        </button>
      ))}
    </div>
  </div>
    <div className="analytics-summary">
      <div className="analytics-summary-card">
        <span>TOP OFFENSE</span>
        <strong>{scoringRankings[0].team}</strong>
        <small>
          {formatScore(scoringRankings[0].pointsFor)} PF
        </small>
      </div>

      <div className="analytics-summary-card">
        <span>BEST ALL-PLAY</span>
        <strong>{allPlayRankings[0].team}</strong>
        <small>
          {allPlayRankings[0].allPlayWins}-
          {allPlayRankings[0].allPlayLosses}
        </small>
      </div>

      <div className="analytics-summary-card">
        <span>LUCKIEST</span>
        <strong>{luckRankings[0].team}</strong>
        <small className="positive">
          +{luckRankings[0].luck.toFixed(1)} wins
        </small>
      </div>

      <div className="analytics-summary-card">
        <span>UNLUCKIEST</span>
        <strong>{luckRankings[luckRankings.length - 1].team}</strong>
        <small className="negative">
          {luckRankings[luckRankings.length - 1].luck.toFixed(1)} wins
        </small>
      </div>
    </div>

    <div className="analytics-grid">

      <div className="analytics-panel">
        <div className="analytics-panel-header analytics-panel-header-row">
  <div>
    <div className="eyebrow">SCORING</div>
    <h2>Points For</h2>
  </div>

  <div className="metric-toggle">
    <button
      className={pfMode === 'total' ? 'active' : ''}
      onClick={() => setPfMode('total')}
    >
      Total
    </button>

    <button
      className={pfMode === 'average' ? 'active' : ''}
      onClick={() => setPfMode('average')}
    >
      Average
    </button>
  </div>
</div>

        <div className="ranking-list">
          {scoringRankings.map((team, index) => (
            <div className="ranking-item" key={team.managerId}>
              <div className="ranking-info">
                <span className="ranking-position">
                  {index + 1}
                </span>

                <span className="ranking-team">
                  {team.team}
                </span>

               <strong>
  {pfMode === 'total'
    ? formatScore(team.pointsFor)
    : formatScore(team.averagePF)}
</strong>
              </div>

              <div className="bar-track">
                <div
                  className="bar-fill"
                 style={{
  width: `${
    pfMode === 'total'
      ? (team.pointsFor / maxPointsFor) * 100
      : (team.averagePF /
          Math.max(...standings.map((t) => t.averagePF))) *
        100
  }%`,
}}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="analytics-panel">
        <div className="analytics-panel-header">
          <div className="eyebrow">PERFORMANCE</div>
          <h2>Expected Wins</h2>
        </div>

        <div className="ranking-list">
          {allPlayRankings.map((team, index) => (
            <div className="ranking-item" key={team.managerId}>
              <div className="ranking-info">
                <span className="ranking-position">
                  {index + 1}
                </span>

                <span className="ranking-team">
                  {team.team}
                </span>

                <strong>
                  {team.expectedWins.toFixed(1)}
                </strong>
              </div>

              <div className="bar-track">
                <div
                  className="bar-fill"
                  style={{
                    width: `${
                      (team.expectedWins / maxExpectedWins) * 100
                    }%`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
<div className="analytics-panel">
 <div className="analytics-panel-header analytics-panel-header-row">
  <div>
    <div className="eyebrow">SCHEDULE</div>
    <h2>Points Against</h2>
  </div>

  <div className="metric-toggle">
    <button
      className={paMode === 'total' ? 'active' : ''}
      onClick={() => setPaMode('total')}
    >
      Total
    </button>

    <button
      className={paMode === 'average' ? 'active' : ''}
      onClick={() => setPaMode('average')}
    >
      Average
    </button>
  </div>
</div>

  <div className="ranking-list">
    {pointsAgainstRankings.map((team, index) => (
      <div className="ranking-item" key={team.managerId}>
        <div className="ranking-info">
          <span className="ranking-position">
            {index + 1}
          </span>

          <span className="ranking-team">
            {team.team}
          </span>

          <strong>
  {paMode === 'total'
    ? formatScore(team.pointsAgainst)
    : formatScore(team.averagePA)}
</strong>
        </div>

        <div className="bar-track">
          <div
            className="bar-fill bar-fill-danger"
            style={{
  width: `${
    paMode === 'total'
      ? (team.pointsAgainst /
          Math.max(...standings.map((t) => t.pointsAgainst))) *
        100
      : (team.averagePA / maxAveragePA) * 100
  }%`,
}}
          />
        </div>
      </div>
    ))}
  </div>
    </div>

</div>
    <div className="analytics-panel luck-panel">
      <div className="analytics-panel-header">
        <div className="eyebrow">ACTUAL WINS VS EXPECTED WINS</div>
        <h2>Luck Index</h2>
        <p>
          Positive values indicate more actual wins than expected
          from weekly scoring performance.
        </p>
      </div>

      <div className="luck-list">
        {luckRankings.map((team) => (
          <div className="luck-row" key={team.managerId}>

            <div className="luck-team">
              {team.team}
            </div>

            <div className="luck-chart">
              <div className="luck-center" />

              {team.luck >= 0 ? (
                <div
                  className="luck-bar luck-positive"
                  style={{
                    width: `${
                      (team.luck / maxAbsLuck) * 50
                    }%`,
                  }}
                />
              ) : (
                <div
                  className="luck-bar luck-negative"
                  style={{
                    width: `${
                      (Math.abs(team.luck) / maxAbsLuck) * 50
                    }%`,
                  }}
                />
              )}
            </div>

            <div
              className={
                team.luck >= 0
                  ? 'luck-value positive'
                  : 'luck-value negative'
              }
            >
              {team.luck > 0 ? '+' : ''}
              {team.luck.toFixed(1)}
            </div>

          </div>
        ))}
      </div>
    </div>
  </section>
)}
{page === 'history' && recordOrigin && (
  <button type="button" className="history-profile-back" onClick={returnToRecords}>← Back to Playoff Records</button>
)}
{page === 'history' && (
  <SeasonHistory
    activeSeason={effectiveHistorySeason}
    activeHistoricalSeason={activeHistoricalSeason}
    onSelectManager={managerId => {
      setSelectedManagerId(managerId)
      setManagerProfileOrigin('history')
      setPage('manager-profile')
    }}
    scopes={historyScopes}
    inclusionControl={<HistoryInclusionControl scopes={historyScopes} onChange={changeHistoryInclusion}/>}
    getManagerName={getManagerName}
  />
)}
      </main>
    </div>
  )
}

export default App