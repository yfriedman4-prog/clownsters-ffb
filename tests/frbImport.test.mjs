import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {parseCsv,frbCandidate} from '../scripts/history/frb-candidate.mjs'
import {validateVersionedSeason} from '../src/utils/seasonContract.js'
import {initialized,refresh,fixtureManagers as managerIds} from './helpers/lifecycleFixtures.mjs'
import {repository} from './helpers/importFixtures.mjs'
const csv=rows=>rows.map(row=>row.map(v=>JSON.stringify(String(v??''))).join(',')).join('\n')
test('CSV preserves zero and quoted newlines, rejects malformed/ambiguous fields',()=>{
 assert.deepEqual(parseCsv('a,b\n"x\ny",0'),[{a:'x\ny',b:'0'}])
 for(const s of ['a,a\n1,2','a,b\n1','a\n"bad','a\n"x"junk'])assert.throws(()=>parseCsv(s),/CSV|headers/)
})
test('FRB explicit completions include ties and partial weeks without max-W+L inference or podium dependence',()=>{
 const root=repository();try{
  const base=initialized(),target=initialized();target.matchups[0].status='completed';target.matchups[0].home.score=0;target.matchups[0].away.score=0;refresh(target);base.evidence=target.evidence
  const headers=['Season Year','Week Number','Home Owner','Home Team','Away Owner','Away Team','Home Score','Away Score']
  const rows=target.matchups.map(g=>[2027,g.week,g.home.managerId,g.home.managerId,g.away.managerId,g.away.managerId,g.home.score,g.away.score])
  fs.writeFileSync(path.join(root,'data-import/FRB_matchups_fixture.csv'),csv([headers,...rows]))
  fs.writeFileSync(path.join(root,'data-import/FRB_standings_fixture.csv'),csv([['Season Year','Owner Name','Team Name','Wins','Losses','Ties','Points For','Points Against'],...target.standings.map(t=>[2027,t.managerId,t.teamName,t.wins,t.losses,t.ties,t.pointsFor,t.pointsAgainst])]))
  const registry=JSON.parse(fs.readFileSync(path.join(root,'src/data/history/managers.json'))),args={directory:path.join(root,'data-import'),base,registry,statuses:{[base.matchups[0].id]:{status:'completed',completionEvidenceId:target.matchups[0].completionEvidenceId}}}
  const {candidate}=frbCandidate(args),r=validateVersionedSeason(candidate,{managerIds});assert.equal(r.contiguousCutoff,0);assert.equal(r.standings[0].ties,1);assert.equal(candidate.lifecycle.phase,'regular_season');assert.equal(candidate.podium,null)
  fs.appendFileSync(path.join(root,'data-import/FRB_matchups_fixture.csv'),'\n'+csv([rows[0]]));assert.throws(()=>frbCandidate(args),/Duplicate/)
  fs.writeFileSync(path.join(root,'data-import/FRB_matchups_fixture.csv'),csv([headers,rows[0]]));assert.throws(()=>frbCandidate(args),/snapshot missing/);assert.equal(frbCandidate({...args,partial:true}).missingSourceMatchups.length,3)
 }finally{fs.rmSync(root,{recursive:true,force:true})}
})
