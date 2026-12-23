import { useState } from 'react'
import { formatScore, formatPPGPlus } from '../../utils/scoreDisplay.js'
import './ManagerPlayoffs.css'

const modes = { rawPPG: 'Raw PPG', adjustedPPG: 'aPPG', ppgPlus: 'PPG+' }
const percent = value => value == null ? '—' : (100 * value).toFixed(1) + '%'
const record = row => row.games ? [row.wins, row.losses, ...(row.ties ? [row.ties] : [])].join('–') : '—'

function Metric({ label, value, detail }) {
  return <div><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>
}

export default function ManagerPlayoffs({ career, onSelectSeason }) {
  const [mode, setMode] = useState('rawPPG')
  const index = mode === 'ppgPlus'
  const format = index ? formatPPGPlus : formatScore
  const regular = career.regular[mode]
  const playoff = career[mode]
  const delta = regular != null && playoff != null ? playoff - regular : null
  return (
    <section className="manager-playoffs" aria-label="Career Playoff Performance">
      <div className="history-profile-section-heading">
        <div>
          <div className="eyebrow">COMPLETED SEASONS</div>
          <h2>Career Playoff Performance</h2>
        </div>
        <div className="mp-modes" role="group" aria-label="Playoff scoring">
          {Object.entries(modes).map(([key, label]) => (
            <button type="button" key={key} aria-pressed={key === mode} onClick={() => setMode(key)}>{label}</button>
          ))}
        </div>
      </div>
      {career.warnings.length > 0 && <p role="status">{career.warnings.join(' · ')}</p>}
      {!career.complete ? <p>Career totals withheld because playoff results are incomplete.</p> : <>
        <div className="mp-grid">
          <Metric label="Appearances" value={career.appearances + ' / ' + career.eligibleCount}
            detail={percent(career.qualificationRate) + ' qualified'} />
          <Metric label="First-round byes" value={career.byes} detail={percent(career.byeRate) + ' of appearances'} />
          <Metric label="Playoff record" value={record(career)} detail={percent(career.winPercentage) + ' win rate'} />
          <Metric label={modes[mode]} value={format(playoff)} detail={career.games + (career.games === 1 ? ' game' : ' games')} />
          <Metric label="Finals" value={career.finals} detail={percent(career.finalRate) + ' of appearances'} />
          <Metric label="Championships" value={career.championships} detail={percent(career.conversionRate) + ' of appearances'} />
        </div>
        {!career.appearances && <p>No playoff appearances in completed seasons.</p>}
        <div className="mp-comparison">
          <div>Regular season <b>{format(regular)}</b></div>
          <div>Playoffs <b>{format(playoff)}</b></div>
          <div>Difference <b>{delta > 0 ? '+' : ''}{format(delta)}{delta != null && (index ? ' index pts' : ' pts')}</b></div>
        </div>
        <p>Compared with the full completed regular-season career. {index
          ? 'PPG+ uses each season’s regular-season league average as 100.'
          : mode === 'adjustedPPG' ? 'aPPG uses the same Model E adjustments as regular-season scoring.' : 'Raw PPG uses actual game scores.'}</p>
        {career.games > 0 && <p className="mp-points">
          <span>PF <b>{formatScore(career.pf)}</b></span>
          <span>PA <b>{formatScore(career.pa)}</b></span>
          <span>PA / game <b>{formatScore(career.paPerGame)}</b></span>
        </p>}
      </>}
      <div className="mp-history" role="region" aria-label="Playoff history" tabIndex={0}>
        <table>
          <thead><tr><th>Season</th><th>Team</th><th>Seed</th><th>Bye</th><th>W–L</th><th>{modes[mode]}</th><th>Outcome</th></tr></thead>
          <tbody>{career.seasons.map(s => (
            <tr key={s.season}>
              <th scope="row"><button type="button" onClick={() => onSelectSeason(s.season)}>{s.season}</button></th>
              <td>{s.teamName}</td>
              <td>{s.seed ?? '—'}</td>
              <td>{s.bye == null || !s.qualified ? '—' : s.bye ? 'Yes' : 'No'}</td>
              <td>{record(s)}</td>
              <td>{format(s[mode])}</td>
              <td className={s.outcome === 'Champion' ? 'mp-winner' : ''}>{s.outcome}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p>Seeds are inferred. Only championship-bracket games count toward records and scoring. Byes, third place and consolation games are excluded.</p>
    </section>
  )
}
