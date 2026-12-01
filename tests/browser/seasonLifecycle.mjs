import {activeSeason} from '../playoffFixtures.mjs'
import {observations} from '../helpers/canonicalObservations.mjs'
const observed=observations(activeSeason),yaakov=observed.rows.find(t=>t.managerId==='yaakov'),cutoff=activeSeason.completedThroughWeek
/** In-memory Vite response fixtures only: never writes synthetic seasons into src/data. */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {initialized,completedRegular,finalReady,finalized,refresh} from '../helpers/lifecycleFixtures.mjs'
import {migrationCandidate} from '../../scripts/history/migrate-season.mjs'
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright'),out=process.env.ARTIFACT_DIR??'/workspace/artifacts/phase6b/browser';fs.mkdirSync(out,{recursive:true})
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']})
const sparse=migrationCandidate();const g=sparse.matchups.find(g=>g.week===cutoff+1);g.status='completed';g.home.score=140;g.away.score=130;refresh(sparse)
const cases=[['initialized',initialized()],['certified',completedRegular()],['postseason',finalReady()],['finalized',finalized()],['noncontiguous',sparse],['supported-migration',migrationCandidate()]]
const errors=[],consoleErrors=[]
try{
 for(const [name,fixture]of cases){
  const context=await browser.newContext(),p=await context.newPage();p.on('pageerror',e=>errors.push(`${name}: ${e.message}`));p.on('console',m=>{if(m.type()==='error')consoleErrors.push(`${name}: ${m.text()}`)})
  await p.route('**/src/data/history/seasons/2026.json*',route=>route.fulfill({contentType:'text/javascript',body:`export default ${JSON.stringify(fixture)}`}))
  await p.addInitScript(()=>{const WorkerClass=window.Worker;window.__lifecycleWorkers=0;window.Worker=class extends WorkerClass{constructor(...args){super(...args);window.__lifecycleWorkers++}}})
  await p.goto(process.env.BASE_URL??'http://127.0.0.1:5173/')
  const nav=async label=>p.getByRole('navigation').getByRole('button',{name:label,exact:true}).click()
  if(name==='supported-migration'){assert.match(await p.locator('.hero-record').textContent(),new RegExp(`${yaakov.wins}-${yaakov.losses}`))}else{await p.getByRole('heading',{name:'Current Season unavailable',exact:true}).waitFor();await nav('Playoff Scenarios');assert.equal(await p.locator('.playoff-race').count(),0);assert.equal(await p.evaluate(()=>window.__lifecycleWorkers),0)}
  for(const width of[1920,1440,1366,768,390,320]){
   await p.setViewportSize({width,height:1100});await p.getByRole('button',{name:'League History',exact:true}).click();await nav('Seasons')
   await p.getByRole('combobox',{name:'Select season',exact:true}).selectOption(String(fixture.season))
   if(name==='initialized'){assert.match(await p.locator('.dashboard').textContent(),/No completed regular-season games/);assert.equal(await p.locator('.history-podium').count(),0)}
   else if(name==='finalized'){assert.equal(await p.locator('.history-podium').count(),1);assert.equal(await p.locator('.podium-third').count(),0)}
   else assert.equal(await p.locator('.history-podium').count(),0)
   if(name==='certified'||name==='postseason')assert.equal(await p.locator('.scoring-champion-card').count(),1)
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name} seasons overflow ${width}`)
   if([1440,390,320].includes(width)&&['initialized','finalized','noncontiguous'].includes(name)){await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:`${out}/${name}-${width}.png`})}
   await nav('Scoring Analytics');assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name} scoring overflow ${width}`)
   if(name==='initialized'){assert.equal(await p.locator('.scoring-boxplot g[aria-label^="2027"]').count(),0)}
   if(name==='certified'||name==='finalized'){await p.getByRole('button',{name:/^Show All/}).click();assert.ok(await p.locator('.scoring-top-row small').filter({hasText:/2027/}).count()>0)}
   await nav('Era Comparisons');assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name} eras overflow ${width}`)
   await p.getByRole('button',{name:'Current Season',exact:true}).click()
   if(name!=='supported-migration')await p.getByRole('heading',{name:'Current Season unavailable',exact:true}).waitFor()
  }
  await context.close()
 }
 assert.deepEqual(errors,[]);assert.deepEqual(consoleErrors,[])
 fs.writeFileSync(`${out}/lifecycle-browser-qa.json`,JSON.stringify({cases:cases.map(([name])=>name),widths:[1920,1440,1366,768,390,320],errors,consoleErrors,result:'passed'},null,2))
 console.log('PASS isolated lifecycle responses at six widths: initialization, certification, postseason, optional podium finalization, noncontiguous guards, migration compatibility; no canonical writes, errors or overflow.')
}finally{await browser.close()}
