/** Browser regression runner. Requires Playwright and Chromium, plus the Vite server.
 * Example: PLAYWRIGHT_MODULE=/tmp/playoff-browser/node_modules/playwright/index.mjs node tests/browser/playoffMatchupViews.mjs
 * BASE_URL, CHROMIUM_PATH and ARTIFACT_DIR may override local defaults.
 */
import { useWeek10 } from './useWeek10.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { week10Season as season, remainingFixtures } from '../playoffFixtures.mjs'

const remaining = remainingFixtures(season)
const weeks = [...new Set(remaining.map(game => game.week))]
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const output=process.env.ARTIFACT_DIR ?? '/workspace/artifacts'
fs.mkdirSync(output,{recursive:true})
const base=process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',headless:true,args:['--no-sandbox']})
try {
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
 await page.addInitScript(()=>{
  const Original=window.Worker
  window.__workers=[];window.__requests=0;window.__latest=null
  window.Worker=class extends Original {
   constructor(...args){super(...args);this.started=performance.now();window.__workers.push(this);this.addEventListener('message',({data})=>{if(data.insights){this.elapsed=performance.now()-this.started;window.__latest=data.insights}})}
   postMessage(...args){window.__requests++;return super.postMessage(...args)}
   terminate(){this.wasTerminated=true;return super.terminate()}
  }
 })
 await useWeek10(page)
 await page.goto(base)
 await page.getByRole('button',{name:'Playoff Scenarios',exact:true}).click()
 // Switching while loading cannot enqueue another batch.
 await page.getByRole('button',{name:'Bye Battle',exact:true}).click()
 await page.getByRole('button',{name:'Playoff Chase',exact:true}).click()
 await page.locator('.playoff-key-game').first().waitFor({timeout:90000})
 assert.match(await page.locator('.playoff-kicker').first().innerText(),new RegExp(`THROUGH WEEK ${season.completedThroughWeek}\\b`))
 const requests=await page.evaluate(()=>window.__requests)
 const currentRuntime=await page.evaluate(()=>window.__workers.find(w=>w.elapsed)?.elapsed)
 assert.equal(await page.locator('.playoff-key-game').count(),3)
 for(const [width,height] of [[1440,1000],[1366,1000],[768,1024],[390,844],[320,844]]){
  await page.setViewportSize({width,height})
  for(const [label,kind] of [['Playoff Chase','playoff'],['Bye Battle','bye'],['All Key Matchups','combined']]){
   await page.getByRole('button',{name:label,exact:true}).focus()
   await page.keyboard.press('Space')
   assert.equal(await page.getByRole('button',{name:label,exact:true}).getAttribute('aria-pressed'),'true')
   assert.equal(await page.locator('.playoff-key-game').count(),3)
   const first=page.locator('.playoff-key-game').first()
   const expected=await page.evaluate(kind=>{
    const games=window.__latest.games
    const impact=g=>kind==='combined'?g.impact:g.homeWin.results.reduce((n,h)=>n+Math.abs(h[kind+'Lower']-g.awayWin.results.find(a=>a.managerId===h.managerId)[kind+'Lower']),0)/2
    const ranked=[...games].sort((a,b)=>impact(b)-impact(a)||a.week-b.week||(kind==='combined'?games.indexOf(a)-games.indexOf(b):a.home.localeCompare(b.home)||a.away.localeCompare(b.away)))
    const g=ranked[0],r=g.homeWin.results.find(t=>t.managerId===g.home)
    const effects=(kind==='combined'?['playoff','bye']:[kind]).flatMap(k=>g.homeWin.results.map(h=>{const a=g.awayWin.results.find(t=>t.managerId===h.managerId);return {id:h.managerId,kind:k,home:h[k+'Lower'],away:a[k+'Lower'],swing:Math.abs(h[k+'Lower']-a[k+'Lower'])}})).sort((a,b)=>b.swing-a.swing||a.id.localeCompare(b.id)||a.kind.localeCompare(b.kind))
    const h=effects.find(t=>Number((100*t.swing).toFixed(1))>0)
    return {stake:h ? {swing:(100*h.swing).toFixed(1),home:(100*h.home).toFixed(1)+'%',away:(100*h.away).toFixed(1)+'%'} : null,week:g.week,home:g.home,probability:(100*r[(kind==='combined'?'playoff':kind)+'Lower']).toFixed(1)+'%'}
   },kind)
   assert.equal(await first.getAttribute('data-home'),expected.home)
   assert.equal(Number(await first.getAttribute('data-week')),expected.week)
   const intros={playoff:'The games that could have the biggest impact on who makes the playoffs.',bye:'Discover which remaining games could shake up the race for a first-round bye.',combined:'The most consequential remaining games across the playoff and bye races.'}
   assert.equal(await page.locator('.playoff-view-description').textContent(),intros[kind])
   if(expected.stake){
    assert.equal(await first.locator('.playoff-swing-value').evaluate(e=>e.firstChild.textContent),expected.stake.swing)
    assert.deepEqual(await first.locator('.playoff-stakes .playoff-stake-scenarios strong').allTextContents(),[expected.stake.home,expected.stake.away])
   }
   if(kind!=='combined'){
    assert.ok((await first.locator('.playoff-compact-odds').textContent()).includes(expected.probability))
    assert.match(await first.locator('.playoff-compact-odds').textContent(),/ pp/)
   } else assert.equal(await first.locator('.playoff-compact-odds').count(),0)
   await first.locator('.playoff-game-details>summary').focus()
   await page.keyboard.press('Enter')
   assert.ok(await first.locator('.playoff-outcome').first().isVisible())
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`expanded overflow ${width} ${kind}`)
   await first.locator('.playoff-game-details>summary').focus()
   await page.keyboard.press('Enter')
   await page.getByRole('button',{name:`View All Key Matchups (${remaining.length})`,exact:true}).click()
   assert.equal(await page.locator('.playoff-key-game').count(),remaining.length)
   await page.getByRole('button',{name:'Show Top Three Matchups',exact:true}).click()
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow ${width} ${kind}`)
  }
 }
 assert.equal(await page.evaluate(()=>window.__requests),requests,'View changes must not resimulate')
 assert.equal(await page.locator('.playoff-weeks p').count(),remaining.length)
 assert.deepEqual(await page.locator('.playoff-weeks h3').allTextContents(),weeks.map(week=>`Week ${week}`))
 for(const width of [1440,390,320]){
  await page.setViewportSize({width,height:width===1440?1000:844})
  await page.getByRole('button',{name:'Bye Battle',exact:true}).click()
  await page.locator('.playoff-key-games').evaluate(e=>e.scrollIntoView({block:'start'}))
  await page.screenshot({path:`${output}/playoffs-v121-bye-${width}.png`})
 }
 // Cancel an expensive count change; inject a queued stale error from its worker.
 await page.getByRole('combobox').selectOption('25000')
 await page.getByRole('combobox').selectOption('1000')
 await page.evaluate(()=>{for(const w of window.__workers.filter(w=>w.wasTerminated)) w.dispatchEvent(new MessageEvent('message',{data:{error:'STALE WORKER RESULT'}}))})
 await page.locator('.playoff-key-game').first().waitFor({timeout:90000})
 assert.match(await page.locator('.playoff-key-games>.playoff-note').textContent(),/1,000 runs/)
 assert.ok(!(await page.locator('.playoff-page').textContent()).includes('STALE WORKER RESULT'))
 assert.ok(await page.evaluate(()=>window.__workers.some(w=>w.wasTerminated)))
 await page.getByRole('button',{name:'Midseason Report',exact:true}).click();await page.locator('.midseason-report').waitFor()
 assert.match(await page.locator('.dashboard').textContent(), /frozen snapshot after Week 7/)
 await page.getByRole('button',{name:'League History',exact:true}).click();await page.getByRole('button',{name:'Managers',exact:true}).click();await page.getByRole('button',{name:'H2H Matrix',exact:true}).waitFor()
 assert.deepEqual(errors,[])
 const report={currentWorkerMs:currentRuntime,viewSwitchAdditionalRequests:0,widths:[320,390,768,1366,1440],keyboard:'Space selects views; Enter toggles Advanced Analysis',result:'passed'}
 fs.writeFileSync(`${output}/playoffs-v121-browser-qa.json`,JSON.stringify(report,null,2)+'\n')
 console.log(JSON.stringify(report))
 console.log('PASS rankings, conditional display, three-view expansion, no resimulation, responsive widths, count changes, worker cancellation/stale messages, schedule and existing navigation.')
} finally {await browser.close()}
