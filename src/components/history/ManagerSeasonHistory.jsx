import { useState } from 'react'
import { formatScore, formatAdjustedPPG, formatPPGPlus } from '../../utils/scoreDisplay.js'
import { modes, record } from './profileScoring.js'

const views = ['Combined', 'Regular Season', 'Playoffs']
const podium = {
  1: ['Champion', 'champion'],
  2: ['Runner-Up', 'runner-up'],
  3: ['3rd', 'third'],
}

function Finish({ season, playoff, combined }) {
  const rank = season.finish ?? playoff?.placement
  const [label, style] = podium[rank] ?? [rank ? '#' + rank : '—', '']
  const status = season.inProgress ? 'Pending' : !playoff?.complete ? 'Not available' : null
  const detail = combined && !status && rank !== 1 && rank !== 2
    ? (playoff.qualified ? playoff.outcome : 'DNQ') : null
  return (
    <td className={'history-profile-finish ' + style}>
      {status && !rank ? status : label}
      {combined && (detail || (status && rank)) && <small>{detail ?? status}</small>}
    </td>
  )
}

function Headings({ combined, regular, metric }) {
  return (
    <thead className="history-profile-season-heading">
      <tr>
        <th rowSpan={combined ? 2 : 1}>Season</th>
        <th rowSpan={combined ? 2 : 1}>Team</th>
        {combined ? <>
          <th className="regular-group" scope="colgroup" colSpan={2}>Regular Season</th>
          <th className="playoff-group" scope="colgroup" colSpan={3}>Playoffs</th>
        </> : regular ? <>
          <th>Record</th><th>Win %</th><th>PF</th><th>Raw PPG</th><th>aPPG</th><th>PPG+</th><th>Playoffs</th>
        </> : <>
          <th>Seed</th><th>Bye</th><th>W–L</th><th>{metric}</th><th>Outcome</th>
        </>}
        <th rowSpan={combined ? 2 : 1}>Finish</th>
      </tr>
      {combined && <tr>
        <th>W–L</th><th>{metric}</th>
        <th className="playoff-start">Seed</th><th>W–L</th><th>{metric}</th>
      </tr>}
    </thead>
  )
}

export default function ManagerSeasonHistory({ profile, playoffs, scoringByYear, mode, onSelectSeason }) {
  const [view, setView] = useState('Combined')
  const combined = view === 'Combined'
  const regular = view === 'Regular Season'
  const postseason = new Map((playoffs?.seasons ?? [])
    .filter(row => row.managerId === profile.managerId)
    .map(row => [row.season, row]))
  const format = mode === 'ppgPlus' ? formatPPGPlus : formatScore
  return (
    <section className="history-profile-seasons" aria-label="Season-by-Season">
      <div className="history-profile-section-heading">
        <div>
          <div className="eyebrow">SEASON HISTORY</div>
          <h2>Season-by-Season</h2>
        </div>
        <div className="mp-modes" role="group" aria-label="Season history view">
          {views.map(label => (
            <button key={label} type="button" aria-pressed={label === view} onClick={() => setView(label)}>{label}</button>
          ))}
        </div>
      </div>
      <div className="history-profile-season-table-wrap" role="region" aria-label="Season scoring and results" tabIndex={0}>
        <table className="history-profile-season-table" aria-label={view + ' season history'}>
          <Headings combined={combined} regular={regular} metric={modes[mode]} />
          <tbody>{profile.seasons.map(season => {
            const year = season.season
            const scoring = scoringByYear.get(year)
            const playoff = season.inProgress ? null : postseason.get(year)
            const available = playoff?.complete
            const qualified = season.madePlayoffs ?? (season.qualification === 'qualified'
              ? true : season.qualification === 'not_qualified' ? false : null)
            const outcome = season.inProgress ? 'Pending' : available ? playoff.outcome : 'Not available'
            const regularRecord = season.wins + '-' + season.losses +
              (season.inProgress || season.ties ? '-' + season.ties : '')
            return (
              <tr className="history-profile-season-row" key={year}>
                <th scope="row" className="history-profile-season-year">
                  <button type="button" onClick={() => onSelectSeason(year, !regular && available)}>{year}</button>
                  {season.inProgress && <small className="history-progress-label">In progress · Week {season.completedThroughWeek}</small>}
                </th>
                <td className="history-profile-season-team">{season.teamName ?? '—'}</td>
                {(regular || combined) && <td>{regularRecord}</td>}
                {regular && <>
                  <td>{season.winPercentage.toFixed(1)}%</td>
                  <td>{formatScore(season.pointsFor)}
                    {season.inProgress && <small className="history-progress-label">PA {formatScore(season.pointsAgainst)}</small>}
                  </td>
                  <td>{formatScore(scoring?.rawPPG ?? season.pointsPerGame)}</td>
                  <td>{formatAdjustedPPG(scoring)}</td>
                  <td>{formatPPGPlus(scoring?.ppgPlus)}</td>
                  <td className={qualified ? 'history-profile-playoff-yes' : 'history-profile-playoff-no'}>
                    {qualified == null ? 'Pending' : qualified ? 'Yes' : 'DNQ'}
                  </td>
                </>}
                {combined && <td>{mode === 'adjustedPPG' ? formatAdjustedPPG(scoring) : format(scoring?.[mode])}</td>}
                {!regular && <>
                  <td className="playoff-start">
                    {available ? playoff.seed ?? '—' : '—'}
                    {combined && available && playoff.bye && <small>Bye</small>}
                  </td>
                  {!combined && <td>{available && playoff.qualified ? (playoff.bye ? 'Yes' : 'No') : '—'}</td>}
                  <td>{available ? record(playoff) : '—'}</td>
                  <td>{available ? format(playoff[mode]) : '—'}</td>
                  {!combined && <td>{outcome}</td>}
                </>}
                <Finish season={season} playoff={playoff} combined={combined} />
              </tr>
            )
          })}</tbody>
        </table>
      </div>
    </section>
  )
}
