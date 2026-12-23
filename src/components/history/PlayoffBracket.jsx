import { buildPlayoffBracket } from '../../utils/playoffAnalytics.js'
import { formatScore } from '../../utils/scoreDisplay.js'
import './PlayoffBracket.css'

function Match({ game, bye, getManagerName, onSelectManager }) {
  return (
    <div className={'post-game ' + game.round}>
      {[game.home, game.away].map(team => {
        const winner = team.managerId === game.winner.managerId
        const champion = winner && game.round === 'championship'
        return (
          <button key={team.managerId} type="button" className={winner ? 'post-win' : ''}
            onClick={() => onSelectManager(team.managerId)}>
            {team.seed && <span className="post-seed">{team.seed}</span>}
            <span className="post-name">
              {team.teamName}
              <small>{getManagerName(team.managerId)}
                {bye?.managerId === team.managerId && ' · First-round bye'}
                {champion && ' · Champion'}
              </small>
            </span>
            <strong>{winner && <span aria-label="Winner" role="img">✓ </span>}{formatScore(team.score)}</strong>
          </button>
        )
      })}
    </div>
  )
}

function Round({ name, week, children }) {
  return <div className="post-round">
    <h3>{name} <small>Week {week}</small></h3>
    {children}
  </div>
}

export default function PlayoffBracket({ season, ...navigation }) {
  const b = buildPlayoffBracket(season)
  return (
    <section className="post-bracket" aria-label="Playoff Bracket">
      <div className="history-section-header">
        <div className="eyebrow">POSTSEASON</div>
        <h2>Playoff Bracket</h2>
      </div>
      {b.valid ? <>
        <div className="post-tree">
          <Round name="Quarterfinals" week={b.startWeek}>
            {b.paths.map(({ quarter }) => <Match key={quarter.id} game={quarter} {...navigation} />)}
          </Round>
          <Round name="Semifinals" week={b.startWeek + 1}>
            {b.paths.map(({ semi, bye }) => <Match key={semi.id} game={semi} bye={bye} {...navigation} />)}
          </Round>
          <Round name="Championship" week={b.endWeek}>
            <Match game={b.championship} {...navigation} />
          </Round>
        </div>
        <Round name="Third place" week={b.endWeek}>
          <Match game={b.thirdPlace} {...navigation} />
        </Round>
        <small>Seeds are inferred from regular-season records, points and playoff matchups.</small>
      </> : <p>Playoff results could not be verified.</p>}
    </section>
  )
}
