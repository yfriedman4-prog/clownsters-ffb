import { currentPlayoffs } from '../../src/utils/currentPlayoffAnalytics.js'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs, isDeepStrictEqual } from 'node:util'
import { parseCsv } from './import-frb.mjs'
import { parseScoringJSON, scoreNumber } from '../../src/utils/scoringCents.js'
import { validateSeasonData } from '../../src/utils/seasonValidation.js'

const check = (ok, message) => { if (!ok) throw new Error(message) }
const key = g => [g.week, ...[g.home.managerId, g.away.managerId].sort()].join(':')
const scores = g => [g.home, g.away].map(t => [t.managerId, t.score]).sort()
const roundSizes = [4, 6, 4] // Both draws, including the two placement games in each later round.

export function readExport(file, year) {
  const archive = resolve(file)
  const unzip = (...args) => execFileSync('unzip', args, { encoding: 'utf8', maxBuffer: 16e6 })
  const names = unzip('-Z1', archive).split(/\r?\n/)
  const date = names.find(n => /^FRB_settings_\d{4}-\d\d-\d\d\.csv$/.test(n))?.slice(13, 23)
  check(date && new Date(date).toISOString().startsWith(date), 'Expected dated FRB settings')
  const data = { date }
  for (const type of ['teams','settings','standings','championships','matchups']) {
    const name = 'FRB_' + type + '_' + date + '.csv'
    check(names.filter(n => n === name).length === 1, 'Missing or duplicate ' + name)
    data[type] = parseCsv(unzip('-p', archive, name).replace(/\r\n?/g, '\n')).filter(row =>
      type === 'teams' ? row['Seasons Active'].split(',').some(y => Number(y) === year)
        : Number(row['Season Year']) === year)
  }
  return data
}

export function importPostseason(base, registry, data, through, reason, inProgressWeek) {
  const end = base.regularSeasonEndWeek
  check(base.seasonStatus === 'in_progress' && base.lifecycle?.regularSeasonComplete &&
    !base.lifecycle.leagueSeasonComplete && !base.podium && base.completedThroughWeek === end, 'Expected active postseason')
  check(Number.isInteger(through) && through >= (base.postseasonCompletedThroughWeek ?? end) &&
    through <= end + 3, 'Invalid or regressing completion week')
  check(inProgressWeek === undefined || (inProgressWeek === through + 1 && inProgressWeek <= end + 3),
    'An explicitly in-progress week must immediately follow the verified cutoff')
  check(!base.postseasonSource || data.date >= base.postseasonSource.exportDate, 'Stale export')
  const [settings] = data.settings
  check(data.settings.length === 1 && +settings['Team Count'] === 12 && +settings['Playoff Team Count'] === 6 &&
    +settings['First Week'] === base.regularSeasonStartWeek && +settings['Regular Season Weeks'] === base.regularSeasonWeeks &&
    +settings['Last Week'] === end + 3, 'Unsupported league settings')
  const report = validateSeasonData(base, { managerIds: registry.managers.map(m => m.id) })
  const roster = new Map()
  for (const row of data.teams) {
    const team = base.seasonTeams.find(t => t.sourceOwnerId && t.sourceOwnerId === row['Platform Owner ID'])
    check(team && team.sourceManagerName === row['Owner Name'] && team.teamName === row['Team Name'] &&
      !roster.has(team.sourceManagerName), 'Owner ID or roster mismatch for ' + row['Owner Name'])
    roster.set(team.sourceManagerName, team)
  }
  check(roster.size === 12 && base.seasonTeams.length === 12, 'Incomplete roster')
  function identify(owner, name) {
    const team = roster.get(owner)
    check(team && team.teamName === name, 'Unknown owner or team mismatch for ' + owner)
    return team.managerId
  }
  const standings = new Map(base.standings.map(t => [t.managerId, t]))
  for (const row of data.standings) {
    const id = identify(row['Owner Name'], row['Team Name'])
    const t = standings.get(id)
    check(t && row.Wins === String(t.wins) && row.Losses === String(t.losses) &&
      Number(row.Ties || 0) === (t.ties ?? 0) && scoreNumber(row['Points For']) === t.pointsFor &&
      scoreNumber(row['Points Against']) === t.pointsAgainst, 'Standings conflict for ' + id)
    standings.delete(id)
  }
  check(!standings.size, 'Incomplete standings')
  const regular = new Map(base.matchups.map(g => [key(g), g]))
  const previous = new Map((base.postseasonMatchups ?? []).map(g => [key(g), g]))
  const incoming = new Map()
  const corrections = []
  let added = 0, updated = 0, unchanged = 0
  for (const row of data.matchups) {
    const week = Number(row['Week Number'])
    check(Number.isInteger(week) && week >= base.regularSeasonStartWeek && week <= end + 3, 'Invalid week')
    const status = week <= through ? 'completed' : week === inProgressWeek ? 'in_progress' : 'scheduled'
    function side(label) {
      const managerId = identify(row[label+' Owner'], row[label+' Team'])
      const token = row[label+' Score']
      if (status !== 'scheduled') return { managerId, score: scoreNumber(token) }
      if (token?.trim()) scoreNumber(token)
      return { managerId }
    }
    const game = { week, home: side('Home'), away: side('Away'), status }
    const id = key(game)
    if (week <= end) {
      const old = regular.get(id)
      check(old && old.home.managerId === game.home.managerId && isDeepStrictEqual(scores(old), scores(game)),
        'Regular-season conflict or duplicate ' + id)
      regular.delete(id)
      continue
    }
    check(!incoming.has(id), 'Duplicate postseason pairing ' + id)
    const old = previous.get(id)
    check(old?.status !== 'in_progress' || status !== 'scheduled', 'Cannot revert in-progress game ' + id)
    if (!old) added++
    else if (old.status === game.status && isDeepStrictEqual(scores(old), scores(game))) {
      unchanged++
      incoming.set(id, old.exportDate ? game : old)
      continue
    } else {
      updated++
      if (old.status === 'completed') corrections.push({ id, before: scores(old), after: scores(game), reason })
    }
    incoming.set(id, game)
  }
  check(!regular.size, 'Missing regular-season results')
  check(!corrections.length || reason?.trim(), 'Review corrections and supply --correction-reason ' + JSON.stringify(corrections))
  const retained = [], replaced = []
  for (const [id, game] of previous) {
    if (incoming.has(id)) continue
    // Replace future pairings only with a complete schedule for that round.
    const count = [...incoming.values()].filter(g => g.week === game.week).length
    if (game.status === 'scheduled' && count === roundSizes[game.week-end-1]) replaced.push(id)
    else {
      const exportDate = game.exportDate ?? base.postseasonSource?.exportDate
      retained.push(exportDate && exportDate !== data.date ? { ...game, exportDate } : game)
    }
  }
  const games = [...incoming.values(), ...retained].sort((a,b) => key(a).localeCompare(key(b)))
  for (let week = end + 1; week <= through; week++) {
    const done = games.filter(g => g.week === week && g.status === 'completed')
    check(done.length === roundSizes[week-end-1], 'Incomplete results for week ' + week)
  }
  const candidate = { ...base, lifecycle: { ...base.lifecycle, phase: 'postseason' },
    postseasonCompletedThroughWeek: through,
    postseasonSource: { provider: 'Fantasy Record Book', method: 'manual', exportDate: data.date,
      playoffTeamCount: +settings['Playoff Team Count'], lastWeek: +settings['Last Week'] },
    postseasonMatchups: games }
  const { warnings } = currentPlayoffs(candidate)
  check(!warnings.length, warnings.join(", "))
  return { candidate, report: { ...report, rows: data.matchups.length, added, updated, unchanged,
    retained: retained.map(key), replaced, corrections } }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: { season: {type:'string'}, archive: {type:'string'},
    'through-week': {type:'string'}, 'in-progress-week': {type:'string'}, 'correction-reason': {type:'string'}, write: {type:'boolean'} } })
  const year = Number(values.season)
  const file = 'src/data/history/seasons/' + year + '.json'
  const read = path => parseScoringJSON(fs.readFileSync(path, 'utf8'))
  const base = read(file)
  check(base.season === year, 'Season mismatch')
  const { candidate, report } = importPostseason(base, read('src/data/history/managers.json'),
    readExport(values.archive, year), Number(values['through-week']), values['correction-reason'],
    values['in-progress-week'] == null ? undefined : Number(values['in-progress-week']))
  console.log(JSON.stringify(report, null, 2))
  if (values.write) fs.writeFileSync(file, JSON.stringify(candidate, null, 2) + '\n')
}
