// Approved-Scoring-Methodology.json, Phase 3A. Integer ratios are frozen
// calibration inputs, independent of the history available to the caller.
function regime(seasons, numerator, denominator) {
  return Object.freeze({
    seasons: Object.freeze(seasons),
    numerator,
    denominator,
    multiplier: numerator / denominator,
  })
}

const regimes = Object.freeze({
  E1: regime([2006], 90974828, 50121065),
  E2: regime([2007], 84476626, 75047015),
  E3: regime([2008], 84476626, 77945551),
  E4: regime([2009], 84476626, 78566783),
  E5: regime([2012, 2013, 2014, 2015, 2016, 2017], 464621443, 427752590),
  E6: regime([2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026], 1, 1),
})

export const scoringMethodology = Object.freeze({
  id: 'clownsters-material-scoring',
  version: '1.0.0',
  model: 'E',
  sourceSHA: 'da004bb79b674dfb8e1b54a4c9384a2f4d327766',
  reference: Object.freeze({
    seasons: regimes.E6.seasons,
    pointsCents: 19494606,
    games: 1476,
    ppg: 3249101 / 24600,
  }),
  regimes,
  seasonToRegime: Object.freeze(Object.fromEntries(
    Object.entries(regimes).flatMap(([id, rule]) => rule.seasons.map(year => [year, id])),
  )),
  // Add a year only after explicit review of material scoring opportunities.
  // Never extend the reference sample or infer approval from imported data.
  approvedModernSeasons: Object.freeze([]),
})

export function scoringRegime(year, approvedModernSeasons = scoringMethodology.approvedModernSeasons) {
  if (!Number.isSafeInteger(year) || year <= 0) throw new RangeError('Expected positive season year')
  const historical = scoringMethodology.seasonToRegime[year]
  if (historical) return historical
  return year > regimes.E6.seasons.at(-1) && approvedModernSeasons.includes(year) ? 'E6' : null
}
