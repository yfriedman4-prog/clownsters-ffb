import { formatScore } from '../../src/utils/scoreDisplay.js'
import {activeSeason} from '../playoffFixtures.mjs'
import {observations} from '../helpers/canonicalObservations.mjs'
const observed=observations(activeSeason),yaakov=observed.rows.find(t=>t.managerId==='yaakov'),cutoff=activeSeason.completedThroughWeek
import assert from 'node:assert/strict'
import fs from 'node:fs'
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright'),season=JSON.parse(fs.readFileSync('src/data/history/seasons/2026.json')),out=process.env.ARTIFACT_DIR??'/workspace/artifacts/phase6b/browser';fs.mkdirSync(out,{recursive:true})
const b=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']})
try{
 const p=await b.newPage(),errors=[],consoleErrors=[],widths=[1920,1440,1366,768,390,320];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text())});await p.goto(process.env.BASE_URL??'http://127.0.0.1:5173/')
 const nav=async name=>p.getByRole('navigation').getByRole('button',{name,exact:true}).click()
 const complete = cutoff >= season.regularSeasonWeeks
 if (complete) {
  for (const page of ['playoffs', 'midseason']) {
   for (const mode of ['current', 'history']) {
    await p.evaluate(({mode,page}) => localStorage.setItem('clownsters-navigation-v1', JSON.stringify({
     mode, page: mode === 'current' ? page : 'records', sectionPages: {current:page, history:'records'},
    })), {mode,page})
    await p.reload()
    if (mode === 'history') await p.getByRole('button',{name:'Current Season',exact:true}).click()
    await p.locator('.hero-record').waitFor()
    assert.equal(await p.locator('nav [aria-current="page"]').innerText(),'Dashboard')
   }
  }
 }
 for(const width of widths){
  await p.setViewportSize({width,height:1100});await nav('Dashboard');assert.match(await p.locator('.hero-record').textContent(),new RegExp(`${yaakov.wins}-${yaakov.losses}`))
  await nav('Standings');assert.equal(await p.locator('.full-row:not(.full-heading)').count(),12)
  for(const t of season.standings){const row=p.locator('.full-row').filter({has:p.locator('.team-name',{hasText:new RegExp(`^${t.teamName.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}$`)})});const cells=await row.locator(':scope > div').allTextContents();assert.equal(cells[2].trim(),`${t.wins}-${t.losses}`);assert.equal(cells[3],formatScore(t.pointsFor));assert.equal(cells[4],formatScore(t.pointsAgainst))}
  await nav('Matchups');await p.locator('.week-select').selectOption(String(cutoff));assert.equal(await p.locator('.matchup-card').count(),6);assert.ok((await p.locator('.matchup-footer').allTextContents()).every(s=>s==='Final'))
  assert.equal(await p.locator('.week-select option').count(),season.regularSeasonWeeks)
  if (!complete) {
   await p.locator('.week-select').selectOption(String(cutoff+1));assert.ok((await p.locator('.matchup-footer').allTextContents()).every(s=>s==='Scheduled'));assert.equal(await p.locator('.matchup-team strong').count(),0)
  }
  await nav('Teams');assert.equal(await p.locator('.team-card').count(),12);await p.locator('.team-card').filter({hasText:'Couchpotatoes'}).click();await p.getByRole('heading',{name:'Couchpotatoes',exact:true}).waitFor()
  await nav('Analytics');await p.getByRole('heading',{name:'League Analytics',exact:true}).waitFor();assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Analytics overflow ${width}`)
  const panel = p.locator('.analytics-panel').filter({has:p.getByRole('heading',{name:'Points Against',exact:true})})
  await panel.getByRole('button',{name:'Average',exact:true}).click()
  const order = [...observed.rows].sort((a,b) => b.pointsAgainst/b.games - a.pointsAgainst/a.games)
  assert.deepEqual(await panel.locator('.ranking-team').allTextContents(), order.map(r => r.teamName))
  assert.deepEqual(await panel.locator('.ranking-info strong').allTextContents(), order.map(r => formatScore(r.pointsAgainst/r.games)))
  if ([390,1440].includes(width)) await panel.screenshot({path:`${out}/pa-${width}.png`})
  if (complete) {
   assert.deepEqual(await p.locator('nav.secondary-navigation button').allTextContents(),
    ['Dashboard','Standings','Matchups','Teams','Analytics','Playoffs'])
  } else {
   await nav('Midseason Report');assert.match(await p.locator('.dashboard').textContent(),/frozen snapshot after Week 7/);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Midseason overflow ${width}`)
  }
 }
 assert.deepEqual(errors,[]);assert.deepEqual(consoleErrors,[]);fs.writeFileSync(`${out}/current-season-regression.json`,JSON.stringify({widths,errors,consoleErrors,result:'passed'},null,2));console.log('PASS actual Current Season all six widths, all 12 W/L/PF/PA rows, matchups, team profiles, analytics and season navigation.')
}finally{await b.close()}
