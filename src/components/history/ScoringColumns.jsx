import { formatAdjustedPPG, formatScore, formatPPGPlus } from '../../utils/scoreDisplay.js'

const metrics = [
  ['rawPPG', 'Raw PPG', 'Actual fantasy points per regular-season game.', row => formatScore(row?.rawPPG)],
  ['adjustedPPG', 'aPPG', 'Fixed multipliers adjust for scoring format. Modern scores stay unchanged. Calibration is fixed to 2018–2026.', formatAdjustedPPG],
  ['ppgPlus', 'PPG+', 'Scoring relative to each completed regular season’s league average. 100.0 is average.', row => formatPPGPlus(row?.ppgPlus)],
]

export function ScoringHeaders({ sort, onSort }) {
  return metrics.map(([key, label, explanation]) => {
    const active = sort.key === key
    const ascending = sort.direction === 'asc'
    return (
      <button type="button" key={key} className={active ? 'score-sort active-sort' : 'score-sort'}
        onClick={() => onSort(key)} title={explanation} aria-pressed={active}
        aria-label={label} aria-description={active ? `${ascending ? 'Ascending' : 'Descending'}. ${explanation}` : explanation}>
        {label}{active && (ascending ? ' ↑' : ' ↓')}
      </button>
    )
  })
}

export function ScoringValues({ row, labels = false }) {
  return metrics.map(([key, label, explanation, format]) => (
    <div key={key} className="history-score-value">
      {labels ? <><span title={explanation}>{label}</span><strong>{format(row)}</strong></> : format(row)}
    </div>
  ))
}
