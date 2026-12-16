import { useState } from 'react'
import { ScoringHeaders, ScoringValues } from '../../components/history/ScoringColumns.jsx'
import { useHistoryScoring } from '../../components/history/useHistoryScoring.js'
import { compareScores, nextSort } from '../../utils/historyScoring.js'
import { aggregateHistory } from '../../utils/historyAnalytics'

function ManagerDirectory({
  historicalSeasons,
  getManagerName,
  onSelectManager,
  scopes,
  inclusionControl,
}) {
  const seasons = Object.values(historicalSeasons)
    .map((season) => season.season)
    .sort((a, b) => a - b)

  const history = aggregateHistory(
    historicalSeasons,
    seasons[0],
    seasons[seasons.length - 1],
    {scopes}
  )

  const [query, setQuery] = useState('')
  const [sort, setSort] = useState({ key: 'name' })
  const scores = useHistoryScoring(scopes)
  const managers = history.managers
    .filter(row => getManagerName(row.managerId).toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => {
      if (sort.key !== 'name') {
        const difference = compareScores(scores.get(a.managerId)?.[sort.key], scores.get(b.managerId)?.[sort.key], sort.direction)
        if (difference) return difference
      }
      return getManagerName(a.managerId).localeCompare(getManagerName(b.managerId))
    })
  return (
    <section className="history-manager-directory">
      <div className="page-header">
        <div className="eyebrow">LEAGUE HISTORY</div>
        <h1>Managers</h1>
        <p>
          Career records and profiles for all {history.managers.length} league
          managers.
        </p>
      </div>

      {inclusionControl}
      <div className="directory-controls">
        <input type="search" aria-label="Search managers" placeholder="Search managers"
          value={query} onChange={event => setQuery(event.target.value)} />
        <div role="group" aria-label="Sort managers">
          <button type="button" className="score-sort" aria-pressed={sort.key === 'name'}
            onClick={() => setSort({ key: 'name' })}>Name</button>
          <ScoringHeaders sort={sort} onSort={key => setSort(current => nextSort(current, key))} />
        </div>
      </div>
      {!managers.length && <p role="status">No managers match your search.</p>}
      <div className="history-directory-grid">
        {managers.map((manager) => (
          <button
            type="button"
            className="history-directory-card"
            key={manager.managerId}
            onClick={() =>
              onSelectManager(manager.managerId)
            }
          >
            <div className="history-directory-card-top">
              <div>
                <div className="history-directory-name">
                  {getManagerName(manager.managerId)}
                </div>

                <div className="history-directory-seasons">
                  {manager.seasons}{' '}
                  {manager.seasons === 1
                    ? 'season'
                    : 'seasons'}
                  {manager.completedSeasons!=null && <small>{manager.completedSeasons} completed · {manager.games} games</small>}
                </div>
              </div>

              <span className="history-directory-arrow">
                →
              </span>
            </div>

            <div className="history-directory-stats">
              <div>
                <span>RECORD</span>
                <strong>
                  {manager.wins}-{manager.losses}
                  {manager.ties > 0
                    ? `-${manager.ties}`
                    : ''}
                </strong>
              </div>

              <div>
                <span>WIN %</span>
                <strong>
                  {manager.winPercentage.toFixed(1)}%
                </strong>
              </div>

              <div>
                <span>TITLES</span>
                <strong>{manager.championships}</strong>
              </div>

              <div>
                <span>PLAYOFFS</span>
                <strong>
                  {manager.playoffAppearances}
                </strong>
              </div>
            </div>
            <div className="history-directory-stats directory-scoring">
              <ScoringValues row={scores.get(manager.managerId)} labels />
            </div>
          </button>
        ))}
      </div>
    </section>
  )
}

export default ManagerDirectory