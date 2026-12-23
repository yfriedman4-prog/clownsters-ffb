import { currentPlayoffs } from '../utils/currentPlayoffAnalytics.js'
import { formatScore } from '../utils/scoreDisplay.js'
import '../components/history/PlayoffBracket.css'
import './CurrentPlayoffs.css'

const labels = { completed: 'Final', scheduled: 'Scheduled', pending: 'Pending', in_progress: 'In progress' }
const rounds = ['Quarterfinals', 'Semifinals', 'Championship']

function Game({ game, type, getManagerName, title }) {
  return <div className={'post-game ' + type}>
    <div className="draw-status">{labels[game.status]}</div>
    {[0,1].map(i => {
      const team = game.teams[i]
      const winner = team && team.seed === game.winner?.seed
      return <div className={'draw-team' + (winner ? ' post-win' : '')} key={i}>
        <span className="post-seed">{team ? '#' + team.seed : '–'}</span>
        <span className="post-name">{team?.teamName ?? 'TBD'}
          <small>{team ? getManagerName(team.managerId) : 'Awaiting results'}
            {team?.bye && type === 'semifinal' && ' · First-round bye'}
            {title && winner && ' · Champion'}
          </small>
        </span>
        <strong>{winner && <span aria-label="Winner" role="img">✓ </span>}{formatScore(team?.score)}</strong>
      </div>
    })}
  </div>
}

function Draw({ draw, getManagerName, secondary = false }) {
  function round(name, games, type) {
    return <section className="post-round">
      <h3>{name} <small>Week {games[0].week}</small></h3>
      {games.map((game,i) => <Game key={i} game={game} type={type}
        title={!secondary && type === 'championship'} getManagerName={getManagerName} />)}
    </section>
  }
  return <>
    <div className="post-tree">
      {round(rounds[0], draw.quarters, 'quarterfinal')}
      {round(rounds[1], draw.semis, 'semifinal')}
      {round(secondary ? 'Seventh place' : rounds[2], [draw.final], 'championship')}
    </div>
    <h2>Placement games</h2>
    <div className="draw-placements">
      {round(secondary ? 'Ninth place' : 'Third place', [draw.upper], 'placement')}
      {round(secondary ? 'Eleventh place' : 'Fifth place', [draw.lower], 'placement')}
    </div>
  </>
}

export default function CurrentPlayoffs({ season, getManagerName }) {
  const { source, through, upcomingThrough, warnings, championship, consolation, progress } = currentPlayoffs(season)
  const date = source && new Date(source.exportDate).toLocaleDateString('en-US', { dateStyle:'long', timeZone:'UTC' })
  return <article className="current-draw post-bracket">
    <div className="eyebrow">{season.season} · Postseason {source ? 'in progress' : 'pending'}</div>
    <h1>Playoffs</h1>
    <p>Regular season complete through Week {season.regularSeasonEndWeek}.
      {through > season.regularSeasonEndWeek && ' Results verified through Week ' + through + '.'}
      {date && ' Manual export · ' + date}</p>
    {warnings.length ? <p role="alert">{warnings.join(' ')}</p> : championship && <>
      <ol className="draw-progress">{rounds.map((name,i) =>
        <li key={name} className={progress[i].toLowerCase().replace(' ','-')}>{name}<small>{progress[i]}</small></li>)}</ol>
      <h2>Championship bracket</h2>
      <Draw draw={championship} getManagerName={getManagerName} />
      <details>
        <summary>Consolation bracket</summary>
        <Draw draw={consolation} getManagerName={getManagerName} secondary />
      </details>
    </>}
    <h2>Source and methodology</h2>
    <p>{source ? source.provider + ' · Manual export dated ' + date + '.' : 'Awaiting postseason export.'}
      {upcomingThrough > through && ' Upcoming matchups through Week ' + upcomingThrough + '.'}</p>
    <p>Seeds are inferred from regular-season win percentage, then points for.
      Round and placement classifications are inferred from league settings, pairings and advancement.
      The export provides no official Yahoo seed or round labels.</p>
  </article>
}
