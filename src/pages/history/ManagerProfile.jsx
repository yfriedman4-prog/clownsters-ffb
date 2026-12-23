import ManagerPlayoffs from '../../components/history/ManagerPlayoffs.jsx'
import { buildManagerPlayoffs } from '../../utils/managerPlayoffAnalytics.js'
import { formatAdjustedPPG, formatScore, formatRawPPG, formatPPGPlus } from '../../utils/scoreDisplay.js'
import { useMemo } from 'react'
import { normalizeScoringScopes } from '../../utils/scoringAnalytics'
import HeadToHeadCards from './HeadToHeadCards'
import { getManagerProfile } from '../../utils/managerAnalytics'

function ManagerProfile({
  managerId,
  historicalSeasons,
  h2hSeasons,
  getManagerName,
  onBack,
  onSelectSeason,
  onSelectRivalry,
  scopes,
  inclusionControl,
    backLabel = 'Overview',
}) {
  const scoring = useMemo(
    () => normalizeScoringScopes(scopes),
    [scopes]
  )
  const playoffs = useMemo(() => buildManagerPlayoffs(scopes, scoring), [scopes, scoring])
    .find(row => row.managerId === managerId)
  const through = scoring.seasons.at(-1)?.season
  const historical = scoring.careers.find(row => row.managerId === managerId)
  const scoringByYear = new Map(scoring.managerSeasons
    .filter(row => row.managerId === managerId)
    .map(row => [row.season, row]))

  const profile = getManagerProfile(
    historicalSeasons,
    managerId,
    {scopes}
  )

  if (!profile) {
    return (
      <section className="panel">
        {inclusionControl}
        <p>No eligible completed-game participation for this manager. Include Current Season to view active-season statistics.</p>
        <button type="button" onClick={onBack}>
          Back to Overview
        </button>
      </section>
    )
  }

  const { career, seasons } = profile
  const active = seasons.find(row => row.inProgress)

  const firstSeason = Math.min(
    ...seasons.map((season) => season.season)
  )

  const lastSeason = Math.max(
    ...seasons.map((season) => season.season)
  )

  const record = `${career.wins}-${career.losses}${
    career.ties > 0 ? `-${career.ties}` : ''
  }`

  return (
    <section className="panel history-manager-profile">
      <button
        type="button"
        className="history-profile-back"
        onClick={onBack}
      >
       ← Back to {backLabel}
      </button>

      <div className="page-header history-profile-header">
        <div className="eyebrow">MANAGER PROFILE</div>

        <h1>{getManagerName(managerId)}</h1>

        <p>
          {career.seasons} seasons · {firstSeason}–{lastSeason}{career.completedSeasons!=null?` · ${career.completedSeasons} completed`:""}
        </p>
      </div>

      {inclusionControl}
      <div className="history-profile-achievements">
        <div className="history-profile-achievement">
          <span>CHAMPIONSHIPS</span>
          <strong>{career.championships}</strong>
        </div>

        <div className="history-profile-achievement">
          <span>PLAYOFFS</span>
          <strong>
            {career.playoffAppearances}/{career.playoffEligibleSeasons??career.seasons}
          </strong>
          <small>
            {career.playoffPercentage.toFixed(1)}%
          </small>
        </div>

        <div className="history-profile-achievement">
          <span>PODIUMS</span>
          <strong>{career.podiums}</strong>
        </div>

        <div className="history-profile-achievement">
          <span>WIN %</span>
          <strong>
            {career.winPercentage.toFixed(1)}%
          </strong>
        </div>
      </div>

      <div className="history-profile-career">
        <div className="history-profile-section-heading">
          <div>
            <div className="eyebrow">CAREER</div>
            <h2>Career Statistics</h2>
          </div>
        </div>

        <div className="history-profile-career-grid">
          <div>
            <span>RECORD</span>
            <strong>{record}</strong>
          </div>

          <div>
            <span>SEASONS</span>
            <strong>{career.seasons}</strong>{career.completedSeasons!=null && <small className="history-scope-note">{career.completedSeasons} completed · {career.games} games</small>}
          </div>

          <div>
            <span>{active ? `PPG incl. ${active.season}` : 'GAMES'}</span>
            <strong>{active ? formatRawPPG(career) : career.games}</strong>
          </div>

          <div>
            <span>POINTS FOR</span>
            <strong>
              {formatScore(career.pointsFor)}
            </strong>
          </div>

          <div>
            <span>POINTS AGAINST</span>
            <strong>
              {formatScore(career.pointsAgainst)}
            </strong>
          </div>

          <div>
            <span>RUNNER-UPS</span>
            <strong>{career.runnerUps}</strong>
          </div>
        </div>
        {historical && (
          <section className="profile-scoring" aria-label="Historical career scoring">
            <div className="profile-scoring-heading">
              <h3>Historical scoring · {historical.games} GP through {through}</h3>
              <details>
                <summary>Scoring guide</summary>
                <p><b>Raw PPG</b> is actual regular-season points per game.
                  {' '}<b>aPPG</b> uses fixed multipliers for different scoring formats. Modern scores stay unchanged.
                  The 2018–2026 calibration is frozen. This adjustment does not rescore individual players.
                  {' '}<b>PPG+</b> compares scoring with each season’s league average. 100 is average.
                  {' '}Raw PPG and aPPG cover completed regular-season games through {through}. PPG+ uses completed regular seasons only. Playoff games are excluded.</p>
              </details>
            </div>
            <dl>
              <div><dt>Raw PPG</dt><dd>{formatScore(historical.rawPPG)}</dd></div>
              <div><dt>aPPG</dt><dd>{formatAdjustedPPG(historical)}</dd></div>
              <div><dt>PPG+</dt><dd>{formatPPGPlus(historical.ppgPlus)}</dd></div>
            </dl>
          </section>
        )}
      </div>
      <div className="history-profile-eras">
  <div className="history-profile-section-heading history-profile-era-heading">
    <div>
      <div className="eyebrow">ERA PERFORMANCE</div>
      <h2>Performance by Era</h2>
    </div>
  </div>

  <div className="history-profile-era-grid">
    {Object.values(profile.eras).map((era) => {
      const eraRecord = `${era.wins}-${era.losses}${
        era.ties > 0 ? `-${era.ties}` : ''
      }`

      return (
        <div
          className="history-profile-era-card"
          key={era.label}
        >
          <div className="history-profile-era-top">
            <div>
              <span className="history-profile-era-name">
                {era.label}
              </span>

              <small>
                {era.startSeason}–{era.endSeason}
              </small>
            </div>

            <strong>
              {era.seasons} {era.seasons === 1 ? 'season' : 'seasons'}
            </strong>
          </div>

          {era.seasons > 0 ? (
            <>
              <div className="history-profile-era-record">
                <strong>{eraRecord}</strong>
                <span>
                  {era.winPercentage.toFixed(1)}% win rate
                </span>
              </div>

              <div className="history-profile-era-stats">
                <div>
                  <span>PLAYOFFS</span>
                  <strong>
                    {era.playoffAppearances}/{era.playoffEligibleSeasons??era.seasons}
                  </strong>
                </div>

                <div>
                  <span>TITLES</span>
                  <strong>{era.championships}</strong>
                </div>

                <div>
                  <span>PODIUMS</span>
                  <strong>{era.podiums}</strong>
                </div>
              </div>
            </>
          ) : (
            <div className="history-profile-era-empty">
              Did not participate
            </div>
          )}
        </div>
      )
    })}
  </div>
</div>
{playoffs && <ManagerPlayoffs career={playoffs} onSelectSeason={onSelectSeason} />}
<div className="history-profile-seasons">
  <div className="history-profile-section-heading">
    <div>
      <div className="eyebrow">SEASON HISTORY</div>
      <h2>Season-by-Season</h2>
    </div>
  </div>

  <div className="history-profile-season-table-wrap" role="region" aria-label="Season scoring and results" tabIndex={0}>
    <div className="history-profile-season-table">
      <div className="history-profile-season-row history-profile-season-heading">
        <div>SEASON</div>
        <div>TEAM</div>
        <div>RECORD</div>
        <div>WIN %</div>
        <div>PF</div>
        <div>Raw PPG</div>
        <div>aPPG</div>
        <div>PPG+</div>
        <div>PLAYOFFS</div>
        <div>FINISH</div>
      </div>

      {profile.seasons.map((season) => {
        const scoringRow = scoringByYear.get(season.season)
        const record = `${season.wins}-${season.losses}${season.inProgress||season.ties>0?`-${season.ties}`:''}`

        let finishLabel = season.inProgress ? 'Pending' : '—'
        let finishClass = ''

        const madePlayoffs = season.madePlayoffs ?? (season.qualification === 'qualified'
          ? true : season.qualification === 'not_qualified' ? false : null)
        if (season.finish === 1) {
          finishLabel = 'Champion'
          finishClass = 'champion'
        } else if (season.finish === 2) {
          finishLabel = 'Runner-Up'
          finishClass = 'runner-up'
        } else if (season.finish === 3) {
          finishLabel = '3rd'
          finishClass = 'third'
        }

        return (
          <div
            className="history-profile-season-row"
            key={season.season}
          >
            <div className="history-profile-season-year">
              {season.season}{season.inProgress && <small className="history-progress-label">In progress · Week {season.completedThroughWeek}</small>}
            </div>

            <div className="history-profile-season-team">
              {season.teamName ?? '—'}
            </div>

            <div>{record}</div>

            <div>
              {season.winPercentage.toFixed(1)}%
            </div>

            <div>
              {formatScore(season.pointsFor)}{season.inProgress && <small className="history-progress-label">PA {formatScore(season.pointsAgainst)}</small>}
            </div>

            <div>{formatScore(scoringRow?.rawPPG ?? season.pointsPerGame)}</div>
            <div>{formatAdjustedPPG(scoringRow)}</div>
            <div>{formatPPGPlus(scoringRow?.ppgPlus)}</div>

            <div
              className={
                madePlayoffs === null ? 'history-profile-playoff-pending' : madePlayoffs
                  ? 'history-profile-playoff-yes'
                  : 'history-profile-playoff-no'
              }
            >
              {madePlayoffs === null ? 'Pending' : madePlayoffs ? 'Yes' : '—'}
            </div>

            <div
              className={`history-profile-finish ${finishClass}`}
            >
              {finishLabel}
            </div>
          </div>
        )
      })}
    </div>
    </div>
  </div>

  <HeadToHeadCards
    managerId={managerId}
    historicalSeasons={h2hSeasons ?? historicalSeasons}
    getManagerName={getManagerName}
    onSelectRivalry={onSelectRivalry}
    scopeLabel={scopes ? scopes.includeCurrentSeason&&scopes.activeSeason ? `${scopes.activeSeason.season} included through Week ${scopes.activeSeason.completedThroughWeek}`:'Completed seasons only':undefined}
  />

      </section>
  )
}

export default ManagerProfile