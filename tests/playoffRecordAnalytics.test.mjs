import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { loadHistory } from './helpers/historyBaseline.mjs'
import { buildHistoryScopes } from '../src/utils/historyScopes.js'
import { buildPlayoffArchive } from '../src/utils/managerPlayoffAnalytics.js'
import { normalizeScoringScopes, normalizationMultiplier } from '../src/utils/scoringAnalytics.js'
import { sumScores } from '../src/utils/scoringCents.js'
import {
  PLAYOFF_MINIMUMS, buildPlayoffRecords, careerRecords, gameRecords, streakRecords,
} from '../src/utils/playoffRecordAnalytics.js'

const history = loadHistory()
const managerIds = JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m => m.id)
const scopes = buildHistoryScopes(history, { managerIds, includeCurrentSeason:false })
const { careers, brackets } = buildPlayoffArchive(scopes)
const model = buildPlayoffRecords(scopes)
const { records } = model
const ids = record => record.holders.map(h => h.managerId)
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-9, a+' vs '+b)
const total = key => sumScores(careers.map(c => c[key]))

test('reconcile archived playoff observations, outcomes and participation', () => {
  assert.ok(model.complete)
  assert.deepEqual(model.warnings, [])
  assert.deepEqual([model.seasons,model.managers,model.games],[18,29,90])
  assert.deepEqual(new Set(careers.map(c=>c.managerId)),new Set(managerIds))
  assert.deepEqual(['championshipGames','thirdPlace','other'].map(k=>brackets.flatMap(b=>b[k]).length),[90,18,107])
  assert.deepEqual(['appearances','byes','games','wins','losses','finals','championships','pf','pa'].map(total),
    [108,36,180,90,90,36,18,23987.25,23987.25])
  assert.equal(records.highestScore.eligible,180)
  assert.equal(records.closestVictory.eligible,90)
  assert.equal(records.lowestSeed.eligible,18)
  assert.deepEqual(model,buildPlayoffRecords(buildHistoryScopes(Object.values(history).filter(s => s.season < 2026),{managerIds})))
})

const expected = {
  appearances:[13,'yaakov'], byes:[6,'yaakov'], wins:[14,'halpert','yaakov'],
  finals:[6,'halpert','yaakov'], championships:[4,'halpert','yaakov'],
  qualificationRate:[.8,'jacob'], byeRate:[.8,'yair'], winPercentage:[.8,'yair'], conversionRate:[.6,'yair'],
  rawPPG:[161.858,'yair'], adjustedPPG:[164.46858342081342,'yair'], ppgPlus:[125.21781925909912,'yair'],
}
for (const [key,[value,...holders]] of Object.entries(expected)) test(key+' complete holder set',()=>{
  assert.deepEqual(ids(records[key]),holders)
  close(records[key].value,value)
})

test('4–4–6 samples preserve four-year High School careers and exclude short perfect records',()=>{
  assert.deepEqual(PLAYOFF_MINIMUMS,{eligibleCount:4,appearances:4,games:6})
  assert.deepEqual(['qualificationRate','byeRate','conversionRate','winPercentage','rawPPG','adjustedPPG','ppgPlus']
    .map(k=>records[k].eligible),[22,12,12,11,11,11,11])
  const solo=id=>careerRecords(careers.filter(c=>c.managerId===id))
  assert.equal(solo('adir').qualificationRate.eligible,1)
  assert.equal(solo('massey').byeRate.value,null)
  assert.equal(solo('jonathan').winPercentage.value,null)
  assert.equal(solo('q').rawPPG.value,null)
  assert.equal(solo('q').byeRate.value,null)
  assert.equal(solo('jonathan').championships.value,1)
})
const sample = { managerId:'a', complete:true, eligibleCount:4, appearances:4, games:6, ties:0,
  wins:3, byes:2, championships:1, pf:600, qualificationRate:1, byeRate:.5, conversionRate:.25,
  winPercentage:.5, rawPPG:100, adjustedPPG:110, ppgPlus:120 }
for (const [key,fields] of Object.entries({
  eligibleCount:['qualificationRate'], appearances:['byeRate','conversionRate'],
  games:['winPercentage','rawPPG','adjustedPPG','ppgPlus'],
})) test(key+' boundary and zero denominator',()=>{
  for(const field of fields) {
    assert.equal(careerRecords([sample])[field].eligible,1)
    for (const count of [sample[key]-1,0]) assert.equal(careerRecords([{...sample,[key]:count}])[field].eligible,0)
  }
})
test('exact fractions tie and display rounding cannot produce a false tie',()=>{
  const b={...sample,managerId:'b',byes:4,appearances:8}
  assert.deepEqual(ids(careerRecords([b,sample]).byeRate),['a','b'])
  const higher={...b,byes:501,appearances:2003,byeRate:501/2003,adjustedPPG:110.001}
  const lower={...sample,byes:1,byeRate:.25}
  assert.equal((higher.byeRate*100).toFixed(1),(lower.byeRate*100).toFixed(1))
  assert.deepEqual(ids(careerRecords([higher,lower]).byeRate),['b'])
  assert.deepEqual(ids(careerRecords([higher,lower]).adjustedPPG),['b'])
})

const sides = []
for (const b of brackets) {
  const s=history[b.season]
  const regular=s.matchups.filter(g=>g.week>=s.regularSeasonStartWeek && g.week<=s.regularSeasonEndWeek)
  const avg=sumScores(regular.flatMap(g=>[g.home.score,g.away.score]))/(2*regular.length)
  for(const g of b.championshipGames) {
    for(const [a,opponent] of [[g.home,g.away],[g.away,g.home]]) sides.push({
      ...a,season:b.season,week:g.week,opponent,round:g.round,avg,
      adjusted:a.score*normalizationMultiplier(b.season),relative:100*a.score/avg,
      difference:Math.round(a.score*100)-Math.round(opponent.score*100),
    })
  }
}
test('all eligible career scores use annual regular league references and actual game weights',()=>{
  for(const c of careers.filter(c=>c.games>=6)){
    const games=sides.filter(g=>g.managerId===c.managerId)
    assert.equal(games.length,c.games)
    close(c.adjustedPPG,games.reduce((n,g)=>n+g.adjusted,0)/games.length)
    close(c.ppgPlus,games.reduce((n,g)=>n+g.relative,0)/games.length)
    close(c.rawPPG,sumScores(games.map(g=>g.score))/games.length)
  }
})
for(const [key,field,fn,id,year] of [
  ['highestScore','score',Math.max,'yair',2024],['lowestScore','score',Math.min,'hasten',2006],
  ['highestRelative','relative',Math.max,'adir',2006],['lowestRelative','relative',Math.min,'alex',2016],
  ['largestVictory','difference',Math.max,'shefler',2008],['closestVictory','difference',Math.min,'benjy',2022],
  ['lowestSeed','seed',Math.max,'shefler',2008],
]) test(key+' independently ranked from championship sides',()=>{
  const candidates=sides.filter(g=>field==='seed'?g.round==='championship'&&g.difference>0:field!=='difference'||g.difference>0)
  const best=fn(...candidates.map(g=>g[field]))
  const matches=candidates.filter(g=>g[field]===best)
  assert.equal(matches.length,records[key].holders.length)
  const [game]=records[key].holders
  assert.deepEqual([game.managerId,game.season],[id,year])
  assert.equal(game.score,matches[0].score)
  assert.deepEqual(game.opponent,matches[0].opponent)
  close(records[key].value,field==='relative'?best-100:field==='difference'?best/100:best)
})

test('tied game instances survive, unresolved results and unknown seeds do not win',()=>{
  const g=records.lowestSeed.holders[0]
  const repeated=gameRecords([g,{...g,season:2025}])
  assert.equal(repeated.highestScore.holders.length,2)
  assert.equal(repeated.lowestSeed.holders.length,2)
  assert.equal(gameRecords([{...g,seed:null}]).lowestSeed.value,null)
  assert.equal(gameRecords([{...g,margin:0,won:false}]).closestVictory.value,null)
})
test('unavailable calibration and ambiguous seed evidence withhold affected values',()=>{
  const scoring=normalizeScoringScopes(scopes)
  Object.assign(scoring.seasons.find(s=>s.season===2025),{multiplier:null,leaguePPG:null})
  const result=buildPlayoffRecords(scopes,scoring)
  assert.ok(!result.complete && result.warnings.length)
  for(const k of ['adjustedPPG','ppgPlus','highestRelative','lowestRelative']) assert.ok(result.records[k].missing && !result.records[k].holders.length)
  assert.equal(result.records.rawPPG.value,records.rawPPG.value)
  const copy=structuredClone(scopes)
  copy.completedLeagueSeasons[2008].matchups.shift()
  const partial=buildPlayoffRecords(copy)
  assert.ok(!partial.complete)
  assert.equal(partial.records.lowestSeed.eligible,17)
  assert.ok(!ids(partial.records.lowestSeed).includes('shefler'))
})
test('an invalid championship removes its year and incomplete careers, with warnings',()=>{
  const copy=structuredClone(scopes)
  const final=copy.completedLeagueSeasons[2025].matchups.find(g=>g.week===17&&g.away.managerId==='yaakov')
  final.away.score=final.home.score
  const partial=buildPlayoffRecords(copy)
  assert.ok(!partial.complete && partial.warnings.length)
  assert.equal(partial.games,85)
  assert.ok(!ids(partial.records.appearances).includes('yaakov'))
})
test('postseason placement scores and source order cannot change records',()=>{
  const copy=structuredClone(scopes)
  for(const b of brackets){
    const s=copy.completedLeagueSeasons[b.season]
    const post=s.matchups.filter(g=>g.week>s.regularSeasonEndWeek)
    for(const game of [b.thirdPlace,...b.other]){
      const g=post[game.id]
      if(g.home.score>g.away.score) g.home.score=9999
      else g.away.score=9999
    }
    s.seasonTeams.reverse()
    s.matchups.reverse()
  }
  assert.deepEqual(buildPlayoffRecords(copy),model)
})
for(const [field,length,ranges] of [
  ['appearanceStreak',7,['halpert 2018 2024']],
  ['byeStreak',3,['halpert 2021 2023','yair 2017 2019']],
  ['winningStreak',7,['yaakov 2006 2009']],
  ['finalsStreak',2,['halpert 2020 2021','max 2012 2013','yaakov 2006 2007','yair 2019 2020','yaron 2022 2023']],
  ['titleStreak',2,['halpert 2020 2021','yaakov 2006 2007']],
]) test(field+' maximal historical ranges',()=>{
  assert.equal(records[field].value,length)
  assert.deepEqual(records[field].holders.map(h=>[h.managerId,h.start.season,h.end.season].join(' ')),ranges)
})
test('verified DNQ and byes do not interrupt wins, losses and gaps do, distinct runs tie',()=>{
  const managerId='test'
  const seasons=[2008,2009,2012,2013,2014,2016,2017,2018].map(season=>({
    season,complete:true,qualified:season!==2013,bye:season!==2013,
  }))
  const timeline=[2008,2009,2012,2013,2014,2015,2016,2017,2018].map(season=>({
    season,games:season===2017?null: [2013,2015].includes(season)?[]:
      (season===2014?[true,false,true]:[true]).map(won=>({managerId,season,won})),
  }))
  const result=streakRecords([{managerId,seasons}],timeline)
  assert.deepEqual(result.winningStreak.holders.map(r=>[r.start.season,r.end.season,r.length]),
    [[2008,2009,2],[2012,2014,2],[2014,2016,2]])
  assert.equal(result.appearanceStreak.value,2)
  assert.equal(result.byeStreak.value,2)
})
