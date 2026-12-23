import { useMemo } from 'react'
import { buildPlayoffRecords } from '../../utils/playoffRecordAnalytics.js'
import { formatScore, formatPPGPlus } from '../../utils/scoreDisplay.js'
import { formatRelativeScore } from '../../utils/recordScoring.js'
import RecordIcon from './RecordIcon.jsx'
import './PlayoffRecords.css'

const groups = [
  ['Career Achievements', [
    ['appearances', 'Most playoff appearances', 'playoffAppearances'],
    ['byes', 'Most career playoff byes', 'playoffAppearances'],
    ['wins', 'Most playoff wins', 'wins'],
    ['finals', 'Most championship appearances', 'podiums'],
    ['championships', 'Most championships', 'championships'],
  ]],
  ['Career Performance', [
    ['qualificationRate', 'Highest playoff qualification rate', 'playoffAppearances'],
    ['byeRate', 'Highest playoff bye rate', 'winPercentage'],
    ['winPercentage', 'Highest playoff win percentage', 'winPercentage'],
    ['conversionRate', 'Highest championship conversion rate', 'championships'],
  ]],
  ['Career Scoring', [
    ['rawPPG', 'Highest career playoff scoring', 'pointsFor', { 'Raw PPG': 'rawPPG', aPPG: 'adjustedPPG', 'PPG+': 'ppgPlus' }],
  ]],
  ['Single-Game Records', [
    ['highestScore', 'Highest playoff score', 'highestScore', { Raw: 'highestScore', Relative: 'highestRelative' }],
    ['lowestScore', 'Lowest playoff score', 'lowestScore', { Raw: 'lowestScore', Relative: 'lowestRelative' }],
    ['largestVictory', 'Largest playoff victory', 'largestVictory'],
    ['closestVictory', 'Closest playoff victory', 'closestVictory'],
  ]],
  ['Streaks and Achievements', [
    ['appearanceStreak', 'Consecutive playoff appearances', 'playoffAppearances'],
    ['byeStreak', 'Consecutive first-round byes', 'playoffAppearances'],
    ['titleStreak', 'Consecutive championships', 'championships'],
    ['finalsStreak', 'Consecutive championship appearances', 'podiums'],
    ['winningStreak', 'Longest playoff winning streak', 'wins'],
    ['lowestSeed', 'Lowest-seeded championship winner', 'championships'],
  ]],
]
const rounds = { quarterfinal: 'Quarterfinal', semifinal: 'Semifinal', championship: 'Championship' }
const units = { eligibleCount: 'completed seasons', appearances: 'appearances', games: 'playoff games',
  byes: 'byes', wins: 'wins', championships: 'championships' }

function valueText(record, id) {
  const { field, value, denominator } = record
  if (value == null) return 'Unavailable'
  if (denominator) return (value * 100).toFixed(1) + '%'
  if (field === 'seed') return '#' + value
  if (field === 'length') return value + (id === 'winningStreak' ? ' games' : ' seasons')
  if (field === 'relativePercent') return formatRelativeScore(value)
  if (field === 'ppgPlus') return formatPPGPlus(value)
  return ['rawPPG','adjustedPPG','score','margin'].includes(field) ? formatScore(value) : value
}

function Matchup({ game, getManagerName, go }) {
  return <div className="pr-match">
    <button type="button" onClick={() => go({ season: game.season })}>
      {game.season} · Week {game.week} · {rounds[game.round]}{' '}
      <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
        <path d="M2 10 10 2M2 2h8v8" stroke="currentColor" strokeWidth="1.6" fill="none" />
      </svg>
    </button>
    <span>{game.teamName} · <b>{formatScore(game.score)}</b></span>
    <span>vs {getManagerName(game.opponent.managerId)} · {game.opponent.teamName} · <b>{formatScore(game.opponent.score)}</b></span>
    <span>Margin {formatScore(game.margin)}{game.round === 'championship' && game.won ? ' · Champion' : ''}</span>
  </div>
}

function Holder({ holder, record, getManagerName, go }) {
  const { managerId, start, end } = holder
  const { numerator, denominator } = record
  return <div className="record-book-holder">
    <button className="pr-manager" type="button" onClick={() => go({ managerId })}>{getManagerName(managerId)}</button>
    {record.field === 'relativePercent' && <span>{formatScore(holder.leaguePPG)} regular-season average</span>}
    {holder.week ? <Matchup game={holder} getManagerName={getManagerName} go={go} />
      : start ? <>
        <span>{start.season}–{end.season}</span>
        {start.week && [start, end].map((game,i) =>
          <Matchup key={i} game={game} getManagerName={getManagerName} go={go} />)}
      </> : denominator ? <span>
        {holder[numerator]} {units[numerator]} / {holder[denominator]} {units[denominator]}
      </span> : <span>{record.minimum ? holder.games + ' playoff games' : holder.eligibleCount + ' completed seasons'}
        {(record.field === 'appearances' ? holder.currentAppearance : holder.currentBye) && ' + current season'}</span>}
  </div>
}

export default function PlayoffRecords({ scopes, modes, setModes, onRecordLink, getManagerName }) {
  const { records, warnings, seasons, games } = useMemo(() => buildPlayoffRecords(scopes), [scopes])
  return <section className="playoff-records" aria-label="Playoff Records">
    <div className="pr-intro">
      <div className="eyebrow">ALL-TIME · {seasons} HISTORICAL SEASONS · {games} GAMES</div>
      <h2>Playoff Records</h2>
      <p>Confirmed playoff appearances and first-round byes include the current season when enabled. All other playoff records use completed seasons. Only championship-bracket games count. Byes are achievements. Third-place and consolation games are excluded.
        Historical seeds are inferred from results and pairings.</p>
      <details>
        <summary>Scoring, eligibility and streak rules</summary>
        <p>Qualification uses completed participating seasons. Bye rate and championship conversion use playoff appearances.
          Win percentage uses games played, with half credit for ties. These minimums do not affect manager profiles.</p>
        <p>Career averages weight each game equally. aPPG uses Model E. PPG+ sets each year’s regular-season league
          average to 100. Relative scores show the percentage above or below that average. Margins always use raw points.</p>
        <p>Season streaks require consecutive years of participation and achievement. Game streaks count actual wins.
          Byes and years without a playoff game do not interrupt wins. Missing or unverified results break streaks,
          including the gap between 2009 and 2012.</p>
      </details>
      {warnings.length > 0 && <p role="status">Incomplete coverage · {warnings.join(' · ')}</p>}
    </div>
    {groups.map(([name, cards]) => (
      <section key={name} className="pr-group" aria-label={name}>
        <h3>{name}</h3>
        <div className="record-book-grid">
          {cards.map(([id, label, icon, options]) => {
            const key = modes[id] ?? id
            const record = records[key]
            const anchor = 'playoff-' + id
            return <article key={id} id={anchor} tabIndex={-1} aria-label={label} className="record-book-card">
              <div className="record-book-card-summary">
                <RecordIcon record={{ id: icon }} />
                <h4 className="record-book-card-label">{label}</h4>
                {options && <div className="record-scoring-mode" role="group" aria-label={label}>
                  {Object.entries(options).map(([text, option]) => (
                    <button key={option} type="button" aria-pressed={key === option}
                      onClick={() => setModes(current => ({ ...current, [id]: option }))}>{text}</button>
                  ))}
                </div>}
                <div className="record-book-card-value" aria-live="polite">{valueText(record, id)}</div>
                {record.minimum && <small>Minimum {record.minimum} {units[record.denominator ?? 'games']}</small>}
                {record.missing && <span>Incomplete scoring coverage</span>}
                <div className="record-book-holders">
                  {record.holders.map((holder,index) => <Holder key={index} holder={holder} record={record}
                    getManagerName={getManagerName} go={target => onRecordLink(anchor, target)} />)}
                </div>
              </div>
            </article>
          })}
        </div>
      </section>
    ))}
  </section>
}
