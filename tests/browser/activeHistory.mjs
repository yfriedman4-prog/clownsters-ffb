import { formatScore } from '../../src/utils/scoreDisplay.js'
import {activeSeason} from '../playoffFixtures.mjs'
import {observations} from '../helpers/canonicalObservations.mjs'
const observed=observations(activeSeason),yaakov=observed.rows.find(t=>t.managerId==='yaakov'),cutoff=activeSeason.completedThroughWeek
/** Run against Vite with PLAYWRIGHT_MODULE pointing to Playwright; see other browser runners. */
import assert from 'node:assert/strict'
import fs from 'node:fs'
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright')
const out=process.env.ARTIFACT_DIR??'/workspace/artifacts/phase3';fs.mkdirSync(out,{recursive:true})
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']})
try{
 const p=await browser.newPage(),errors=[],consoleErrors=[]
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text())})
 await p.goto(process.env.BASE_URL??'http://127.0.0.1:5173/')
 const nav=()=>p.getByRole('navigation'),toggle=()=>p.getByRole('switch',{name:'Include Current Season',exact:true})
 await p.getByRole('button',{name:'League History',exact:true}).click()
 for(const width of [1920,1440,1366,768,390,320]){
  await p.setViewportSize({width,height:1100})
  await nav().getByRole('button',{name:'Overview',exact:true}).click()
  await toggle().check()
  await p.getByRole('button',{name:'All Time',exact:true}).click()
  assert.match(await p.locator('.history-range-summary').textContent(),/19 seasons.*18 completed/)
  assert.equal(await p.locator('.history-range-panel').getByRole('switch').count(),1)
  assert.equal(await p.getByRole('switch').count(),1)
  assert.match(await p.locator('.history-inclusion-control').textContent(),new RegExp(`2026.*Through Week ${cutoff}`))
  if([1440,390,320].includes(width)){await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:`${out}/overview-after-${width}.png`})}
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Overview overflow ${width}`)
  await p.getByRole('button',{name:'Modern',exact:true}).click();assert.match(await p.locator('.history-range-summary').textContent(),/2018–2026/)
  await p.getByRole('button',{name:'High School',exact:true}).click();assert.match(await p.locator('.history-range-summary').textContent(),/2006–2009/)
  await p.getByRole('button',{name:'All Time',exact:true}).click()
  await p.getByRole('slider',{name:'Starting season',exact:true}).fill('18')
  assert.match(await p.locator('.history-range-summary').textContent(),/2026–2026/)
  await toggle().focus();await p.keyboard.press('Space');await p.locator('.history-empty-state').waitFor()
  assert.match(await p.locator('.history-range-summary').textContent(),/2026–2026/)
  await toggle().check();assert.equal(await p.locator('.history-empty-state').count(),0)
  assert.equal(await p.getByText('MOST CHAMPIONSHIPS',{exact:true}).count(),0)
  assert.equal(await p.getByText('Pending',{exact:true}).count(),60)
  await p.getByRole('button',{name:'All Time',exact:true}).click()
  await toggle().uncheck();await p.reload();assert.equal(await toggle().isChecked(),false)
  assert.match(await p.locator('.history-range-summary').textContent(),/18 seasons/)
  await toggle().check()
  await nav().getByRole('button',{name:'Seasons',exact:true}).click()
  const selector=p.getByRole('combobox',{name:'Select season',exact:true});await selector.selectOption('2026')
  await p.getByRole('heading',{name:'2026 Regular Season',exact:true}).waitFor()
  assert.equal(await p.locator('.history-podium').count(),0);assert.equal(await p.locator('.scoring-champion-card').count(),1)
  assert.match(await p.locator('.history-scope-note').first().textContent(),/Podium · Pending/)
  assert.equal(await p.locator('.history-row:not(.history-heading)').count(),12)
  for(const match of (await p.locator('.weekly-awards').textContent()).matchAll(/W(\d+)/g))assert.ok(Number(match[1])<=cutoff)
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Season overflow ${width}`)
  if([1440,390,320].includes(width)){await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:`${out}/season-${width}.png`})}
  await toggle().uncheck();assert.equal(await selector.inputValue(),'2025');await p.locator('.history-podium').waitFor()
  await toggle().check()
  await nav().getByRole('button',{name:'Managers',exact:true}).click()
  await p.getByRole('button',{name:'Manager Profiles',exact:true}).click()
  assert.equal(await toggle().isChecked(),true)
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Directory overflow ${width}`)
  if([1440,390,320].includes(width)){await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:`${out}/directory-${width}.png`})}
  await p.locator('.history-directory-card').filter({hasText:'Yaakov Friedman'}).click()
  await p.locator('.history-profile-seasons').getByRole('button',{name:'Regular Season',exact:true}).click()
  const row=p.locator('.history-profile-season-row').filter({hasText:'2026'})
  assert.equal(await row.count(),1);assert.match(await row.textContent(),new RegExp(`In progress.*Week ${cutoff}`));assert.match(await row.textContent(),new RegExp((yaakov.pointsFor/yaakov.games).toFixed(2)));assert.equal(await row.locator('.history-progress-label').last().textContent(), `PA ${formatScore(yaakov.pointsAgainst)}`);assert.match(await row.textContent(),/Pending/)
  const scores=()=>p.locator('.h2h-opponent-record>strong').allTextContents()
  const withCurrent=await scores();await toggle().uncheck();assert.equal(await row.count(),0)
  assert.match(await p.locator('.h2h-cards-note').textContent(),/Completed seasons only/)
  const withoutCurrent=await scores();assert.notDeepEqual(withCurrent,withoutCurrent)
  await toggle().check();assert.deepEqual(await scores(),withCurrent)
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Profile overflow ${width}`)
  if([1440,390,320].includes(width)){await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:`${out}/profile-${width}.png`})}
 }
 await p.getByRole('button',{name:'Current Season',exact:true}).click();await nav().getByRole('button',{name:'Standings',exact:true}).click();await p.locator('.full-heading').waitFor()
 await p.getByRole('button',{name:'League History',exact:true}).click();assert.equal(await toggle().isChecked(),true)
 assert.deepEqual(errors,[]);assert.deepEqual(consoleErrors,[])
 // Genuine touch interaction of the native checkbox on a separate mobile context.
 const touch=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),tp=await touch.newPage()
 await tp.goto(process.env.BASE_URL??'http://127.0.0.1:5173/');await tp.getByRole('button',{name:'League History',exact:true}).tap()
 const ts=tp.getByRole('switch',{name:'Include Current Season',exact:true});assert.equal(await ts.isChecked(),true);await ts.tap();assert.equal(await ts.isChecked(),false);await tp.reload();assert.equal(await ts.isChecked(),false);await touch.close()
 fs.writeFileSync(`${out}/browser-qa.json`,JSON.stringify({widths:[1920,1440,1366,768,390,320],errors,consoleErrors,result:'passed'},null,2))
 console.log('PASS six widths, Overview ranges and empty state, shared persistence, native keyboard/touch toggle, provisional season, completed fallback, manager active rows, consistent H2H, no overflow/errors, Current Season navigation.')
}finally{await browser.close()}
