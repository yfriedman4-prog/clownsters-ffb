import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { importPostseason, readExport } from '../scripts/history/import-postseason.mjs'
import { parseCsv } from '../scripts/history/import-frb.mjs'
import { loadHistory } from './helpers/historyBaseline.mjs'
import { currentPlayoffs } from '../src/utils/currentPlayoffAnalytics.js'
import { buildHistoryScopes } from '../src/utils/historyScopes.js'
import { playedSeasonRows } from '../src/utils/historyIntegration.js'
import { buildPlayoffArchive } from '../src/utils/managerPlayoffAnalytics.js'
import { buildPlayoffRecords } from '../src/utils/playoffRecordAnalytics.js'
import { validNavigationPage } from '../src/utils/navigation.js'

const history = loadHistory()
const registry = JSON.parse(fs.readFileSync('src/data/history/managers.json'))
const base = structuredClone(history[2026])
for (const field of ['postseasonSource','postseasonMatchups','postseasonCompletedThroughWeek','playoffQualification']) delete base[field]
base.lifecycle.phase = 'postseason_pending'

// Exercise the original ZIP when available. Rebuild the unchanged regular rows
// from the pinned Week 14 snapshot for offline regression runs.
function fixture() {
  if (process.env.FRB_DEC23) return readExport(process.env.FRB_DEC23, 2026)
  const owner = t => ({ 'Owner Name':t.sourceManagerName, 'Team Name':t.teamName })
  return {
    date:'2026-12-23',
    settings:[{ 'Team Count':'12','Playoff Team Count':'6','First Week':'1','Last Week':'17','Regular Season Weeks':'14' }],
    teams:base.seasonTeams.map(t => ({ ...owner(t), 'Platform Owner ID':t.sourceOwnerId })),
    standings:base.standings.map(t => ({ ...owner(t), Wins:String(t.wins), Losses:String(t.losses),
      'Points For':String(t.pointsFor),'Points Against':String(t.pointsAgainst) })),
    matchups:base.matchups.map(({week,home,away}) => ({ 'Week Number':String(week),
      'Home Owner':home.sourceManagerName,'Home Team':home.teamName,'Home Score':String(home.score),
      'Away Owner':away.sourceManagerName,'Away Team':away.teamName,'Away Score':String(away.score),
    })).concat(parseCsv(fs.readFileSync('tests/fixtures/2026-postseason.csv','utf8'))),
  }
}
const input = fixture()
const run = (data, prior = base, through = 15, reason) => importPostseason(prior, registry, data, through, reason)
const { candidate, report } = run(input)
const { championship:c, consolation:b, seeds, warnings } = currentPlayoffs(candidate)
const ids = teams => teams.map(t => t.managerId)
const pair = g => g.teams.map(t => t.seed)
const rows = (data, week) => data.matchups.filter(r => +r['Week Number'] === week)

test('Week 14 digest, 94 source rows and separate completion markers', () => {
  assert.equal(createHash('sha256').update(JSON.stringify(base)).digest('hex'),
    'a8f5b1599e3e89ce5784661bb8db5253267c2ae652790bdec992bf9f44bc5a55')
  assert.deepEqual([report.rows, report.completedRegularMatchups, report.added],[94,84,10])
  assert.deepEqual(candidate.matchups,base.matchups)
  assert.deepEqual(candidate.standings,base.standings)
  assert.deepEqual(candidate.seasonTeams,base.seasonTeams)
  assert.deepEqual(candidate.lifecycle,{ phase:'postseason',regularSeasonComplete:true,leagueSeasonComplete:false })
  assert.deepEqual([candidate.completedThroughWeek,candidate.postseasonCompletedThroughWeek,candidate.podium],[14,15,null])
  if (history[2026].postseasonSource?.exportDate === input.date) {
    const snapshot = structuredClone(history[2026])
    delete snapshot.playoffQualification
    assert.deepEqual(candidate,snapshot)
    assert.deepEqual(run(input,history[2026]).candidate,history[2026])
  }
  assert.equal(history[2026].postseasonMatchups.filter(g => g.week === 15).length,4)
})
test('completion is explicit, scheduled placeholders are removed', () => {
  assert.equal(candidate.postseasonMatchups.filter(g => g.status === 'completed').length,4)
  const scheduled = candidate.postseasonMatchups.filter(g => g.status === 'scheduled')
  assert.equal(scheduled.length,6)
  assert.ok(scheduled.every(g => !('score' in g.home || 'score' in g.away)))
  assert.ok(c.semis.every(g => !g.winner))
  assert.deepEqual(warnings,[])
})
test('pending data is accessible only after verified regular completion', () => {
  assert.ok(validNavigationPage('current','postseason',{},base))
  assert.ok(!validNavigationPage('current','postseason',{}, {...base,lifecycle:null}))
  assert.equal(currentPlayoffs(base).championship.final.status,'pending')
})
test('all seeds and byes follow standings', () => {
  assert.deepEqual(ids(seeds),['yaakov','finn','max','reoven','yaron','halpert','kotsias','jeremy','hasten','alex','jeff','yair'])
  assert.equal(seeds.filter(t => t.qualified).length,6)
  assert.deepEqual(ids(c.byes),['yaakov','finn'])
  assert.deepEqual(ids(b.byes),['kotsias','jeremy'])
})
test('elimination, progression and placements', () => {
  assert.deepEqual(ids(c.quarters.map(g => g.winner)),['yaron','max'])
  assert.deepEqual(c.quarters.map(g => g.teams.map(t => t.score)),[[128.18,130.98],[170.4,160.64]])
  assert.deepEqual(ids(c.eliminated).sort(),['halpert','reoven'])
  assert.deepEqual(ids(c.remaining),['yaakov','finn','max','yaron'])
  assert.deepEqual(c.semis.map(pair),[[1,5],[2,3]])
  assert.deepEqual(pair(c.lower),[4,6])
  for (const game of [c.final,c.upper,b.final,b.upper]) assert.deepEqual(pair(game),[])
})
test('consolation games stay separate', () => {
  assert.deepEqual(ids(b.quarters.map(g => g.winner)),['jeff','hasten'])
  assert.deepEqual(b.semis.map(pair),[[7,11],[8,9]])
  assert.deepEqual(pair(b.lower),[10,12])
})
test('re-import and home/away reversal are idempotent, duplicates fail', () => {
  const data = structuredClone(input)
  const game = rows(data,15)[0]
  const original = {...game}
  for (const k of ['Owner','Team','Score']) {
    game['Home '+k] = original['Away '+k]
    game['Away '+k] = original['Home '+k]
  }
  assert.deepEqual(run(data,candidate).candidate,candidate)
  assert.equal(run(data,candidate).report.unchanged,10)
  data.matchups.push(original)
  assert.throws(() => run(data),/Duplicate/)
})
for (const [name, change] of Object.entries({
  owner:d => d.teams[0]['Platform Owner ID'] = 'other',
  standings:d => d.standings[0].Wins = '99',
  precision:d => rows(d,15)[0]['Home Score'] = '1.123',
  regular:d => d.matchups[0]['Home Score'] = '0',
  missing:d => d.matchups.splice(84,1),
})) test('rejects conflict in ' + name, () => {
  const data = structuredClone(input)
  change(data)
  assert.throws(() => run(data))
})
test('omissions retain old games, corrections require a reason', () => {
  const data = structuredClone(input)
  data.matchups.length = 84
  assert.deepEqual(run(data,candidate).candidate,candidate)
  data.matchups.push({...rows(input,15)[0],'Home Score':'131.01'})
  assert.throws(() => run(data,candidate),/corrections/)
  assert.equal(run(data,candidate,15,'reviewed').report.corrections.length,1)
})
test('observed semifinal pairings can change without duplicating schedules', () => {
  const data = structuredClone(input)
  const [a,b] = rows(data,16).filter(r => ['Michael','Yaakov'].includes(r['Home Owner']))
  for (const key of ['Away Owner','Away Team']) [a[key],b[key]] = [b[key],a[key]]
  const result = run(data,candidate)
  assert.equal(result.report.replaced.length,2)
  assert.deepEqual(currentPlayoffs(result.candidate).championship.semis.map(pair),[[1,3],[2,5]])
})
test('partial, tied or impossible advancement cannot declare a winner', () => {
  const s = structuredClone(candidate)
  const game = s.postseasonMatchups.find(g => g.week === 16)
  Object.assign(game,{ status:'in_progress' })
  game.home.score = 100
  game.away.score = 0
  assert.deepEqual(currentPlayoffs(s).championship.remaining,c.remaining)
  game.status = 'completed'
  game.home.score = 0
  assert.ok(currentPlayoffs(s).warnings.length)
  game.home.managerId = 'reoven'
  assert.ok(currentPlayoffs(s).warnings.length)
  s.postseasonMatchups.shift()
  assert.ok(currentPlayoffs(s).warnings.length)
})
test('Week 16 updates six games including real zeros, Week 17 verifies the champion without rollover', () => {
  const data = structuredClone(input)
  for (const row of rows(data,16)) row['Home Score'] = '10'
  const next = run(data,candidate,16)
  assert.equal(next.report.updated,6)
  const {championship,consolation} = currentPlayoffs(next.candidate)
  assert.deepEqual(pair(championship.final),[1,2])
  assert.deepEqual(pair(championship.upper),[5,3])
  for (const game of [championship.final,championship.upper,consolation.final,consolation.upper]) {
    const [a,b] = game.teams.map(t => base.seasonTeams.find(r => r.managerId === t.managerId))
    data.matchups.push({'Week Number':'17','Home Owner':a.sourceManagerName,'Home Team':a.teamName,
      'Away Owner':b.sourceManagerName,'Away Team':b.teamName,'Home Score':'100','Away Score':'99.99'})
  }
  const last = run(data,next.candidate,17).candidate
  assert.equal(currentPlayoffs(last).championship.final.winner.managerId,'yaakov')
  assert.equal(last.podium,null)
  assert.equal(last.lifecycle.leagueSeasonComplete,false)
})
test('regular analytics, playoff archive, Model E and all Record Book results are unchanged', () => {
  const scopes = s => buildHistoryScopes({...history,2026:s},{managerIds:registry.managers.map(m=>m.id),includeCurrentSeason:true})
  const before = scopes(base), after = scopes(candidate)
  assert.deepEqual(playedSeasonRows(after,2026),playedSeasonRows(before,2026))
  assert.deepEqual(buildPlayoffArchive(after),buildPlayoffArchive(before))
  assert.deepEqual(buildPlayoffRecords(after),buildPlayoffRecords(before))
})

test('only explicit in-progress imports retain provisional scores without advancing anyone', () => {
  const data = structuredClone(input)
  data.date = '2026-12-27'
  for (const row of rows(data,16)) row['Home Score'] = '75.01'
  data.matchups = data.matchups.filter(row => row['Week Number'] !== '15')
  const partial = importPostseason(candidate,registry,data,15,undefined,16).candidate
  assert.equal(partial.postseasonMatchups[0].exportDate,input.date)
  const draw = currentPlayoffs(partial).championship
  assert.ok(draw.semis.every(g => g.status === 'in_progress' && !g.winner))
  assert.deepEqual(draw.remaining,c.remaining)
  assert.deepEqual(pair(draw.final),[])
  assert.throws(() => run(data,partial),/revert/)
  assert.equal(run(data,partial,16).report.updated,6)
})
