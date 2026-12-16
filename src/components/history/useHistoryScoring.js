import { useMemo } from 'react'
import { normalizeScoringScopes } from '../../utils/scoringAnalytics.js'
import { scoringByManager } from '../../utils/historyScoring.js'

export function useHistoryScoring(scopes, start, end) {
  const scoring = useMemo(() => normalizeScoringScopes(scopes), [scopes])
  return useMemo(() => scoringByManager(scoring, start, end), [scoring, start, end])
}
