import { formatScore, formatPPGPlus } from '../../utils/scoreDisplay.js'

const metrics = [
  ['rawPPG', 'Raw PPG', 'Actual fantasy points per regular-season game.', formatScore],
  ['adjustedPPG', 'aPPG', 'Points per game adjusted to the fixed 2018–2025 scoring baseline.', formatScore],
  ['ppgPlus', 'PPG+', 'Scoring relative to each season’s league average. 100.0 is average.', formatPPGPlus],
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
      {labels ? <><span title={explanation}>{label}</span><strong>{format(row?.[key])}</strong></> : format(row?.[key])}
    </div>
  ))
}
