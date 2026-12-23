import { normalizeScoringScopes } from '../../src/utils/scoringAnalytics.js'
import { getManagerProfile } from '../../src/utils/managerAnalytics.js'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { loadHistory } from '../helpers/historyBaseline.mjs'
import { buildHistoryScopes } from '../../src/utils/historyScopes.js'
import { buildManagerPlayoffs } from '../../src/utils/managerPlayoffAnalytics.js'
import { formatScore, formatPPGPlus } from '../../src/utils/scoreDisplay.js'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const out = process.env.ARTIFACT_DIR ?? '/tmp/manager-playoffs'
fs.mkdirSync(out, { recursive: true })
const { managers } = JSON.parse(fs.readFileSync('src/data/history/managers.json'))
const names = new Map(managers.map(m => [m.id, m.displayName]))
const history = loadHistory()
const scopes = buildHistoryScopes(history, { managerIds: [...names.keys()], includeCurrentSeason: false })
const rows = buildManagerPlayoffs(scopes)
const scores = normalizeScoringScopes(scopes).managerSeasons
const placement = s => ({1:'Champion',2:'Runner-Up',3:'3rd'}[s.placement] ?? '#'+s.placement)
const pct = n => n == null ? '—' : (100*n).toFixed(1)+'%'
const record = r => r.games ? r.wins+'–'+r.losses : '—'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium' })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(10000)
  await page.goto(process.env.BASE_URL ?? 'http://127.0.0.1:5173/')
  for (const name of ['League History','Managers','Manager Profiles']) {
    await page.getByRole('button', { name, exact: true }).click()
  }
  const section = page.locator('.manager-playoffs')
  const toggle = page.getByRole('switch', { name: 'Include Current Season' })
  await toggle.setChecked(false)
  const table = page.locator('.history-profile-seasons')
  const switchView = name => table.getByRole('button',{name,exact:true}).click()
  const cells = () => table.locator('tbody tr').evaluateAll(nodes => nodes.map(tr => [...tr.cells].map(c => c.textContent)))
  const open = id => page.locator('.history-directory-card').filter({ hasText: names.get(id) }).click()
  for (const width of [1440,768,390,320]) {
    await page.setViewportSize({ width, height: 950 })
    for (const r of rows) {
      await open(r.managerId)
      await section.waitFor()
      const label = r.managerId + ' at ' + width
      assert.deepEqual(await section.locator('.mp-grid strong').allTextContents(), [
        r.appearances+' / '+r.eligibleCount, String(r.byes), record(r), formatScore(r.rawPPG),
        String(r.finals), String(r.championships),
      ], label)
      assert.deepEqual(await section.locator('.mp-grid small').allTextContents(), [
        pct(r.qualificationRate)+' qualified',pct(r.byeRate)+' of appearances',pct(r.winPercentage)+' win rate',
        r.games+(r.games===1?' game':' games'),pct(r.finalRate)+' of appearances',pct(r.conversionRate)+' of appearances',
      ], label)
      assert.equal((await section.innerText()).includes('No playoff appearances'), !r.appearances)
      const regular = getManagerProfile(history,r.managerId,{scopes}).seasons
      const byYear = new Map(scores.filter(t=>t.managerId===r.managerId).map(t=>[t.season,t]))
      assert.equal(await page.locator('.history-profile-seasons table, .manager-playoffs table').count(),1)
      assert.equal(await table.locator('[aria-pressed=true]').textContent(),'Combined')
      const combined = (key,format) => r.seasons.map((s,i) => [
        String(s.season),s.teamName,regular[i].wins+'-'+regular[i].losses+(regular[i].ties?'-'+regular[i].ties:''),
        format(byYear.get(s.season)[key]),String(s.seed ?? '—')+(s.bye?'Bye':''),record(s),format(s[key]),
        placement(s)+(s.placement<=2?'':s.qualified?s.outcome:'DNQ'),
      ])
      assert.deepEqual(await cells(),combined('rawPPG',formatScore),label)
      for (const [rank,style] of [[1,'champion'],[2,'runner-up'],[3,'third']]) {
        assert.equal(await table.locator('.history-profile-finish.'+style).count(),r.seasons.filter(s=>s.placement===rank).length)
      }
      const capture = async view => {
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label+' '+view)
        if (r.managerId==='yaakov') await table.screenshot({path:out+'/'+view+'-'+width+'.png'})
      }
      await capture('combined')
      await switchView('Regular Season')
      assert.deepEqual(await cells(),regular.map((s,i)=>{
        const row=byYear.get(s.season)
        return [String(s.season),s.teamName,s.wins+'-'+s.losses+(s.ties?'-'+s.ties:''),
          s.winPercentage.toFixed(1)+'%',formatScore(s.pointsFor),formatScore(row.rawPPG),
          formatScore(row.adjustedPPG),formatPPGPlus(row.ppgPlus),s.madePlayoffs?'Yes':'DNQ',placement(r.seasons[i])]
      }),label)
      await capture('regular')
      await switchView('Playoffs')
      assert.deepEqual(await cells(),r.seasons.map(s => [
        String(s.season),s.teamName,String(s.seed ?? '—'),s.qualified ? (s.bye?'Yes':'No') : '—',
        record(s),formatScore(s.rawPPG),s.outcome,placement(s),
      ]),label)
      await capture('playoffs')
      assert.ok(await section.evaluate(root => {
        const cards = [...root.querySelectorAll('.mp-grid > div, .mp-modes button, .mp-comparison > div')]
        return document.documentElement.scrollWidth <= innerWidth &&
          cards.every((el,i) => {
            const a = el.getBoundingClientRect()
            return el.scrollWidth <= el.clientWidth+1 && cards.slice(i+1).every(other => {
              const b = other.getBoundingClientRect()
              return a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top
            })
          })
      }), label)
      if (['yaakov','q','massey','halpert'].includes(r.managerId)) {
        for (const [mode,key] of [['Raw PPG','rawPPG'],['aPPG','adjustedPPG'],['PPG+','ppgPlus']]) {
          await section.getByRole('button',{name:mode,exact:true}).click()
          const format = key==='ppgPlus' ? formatPPGPlus : formatScore
          const diff = r[key]-r.regular[key]
          assert.deepEqual(await section.locator('.mp-comparison b').allTextContents(), [
            format(r.regular[key]),format(r[key]),r.games ? (diff>0?'+':'')+format(diff)+(key==='ppgPlus'?' index pts':' pts') : '—',
          ])
          assert.deepEqual(await table.locator('tbody td:nth-child(6)').allTextContents(),r.seasons.map(s=>format(s[key])))
          await switchView('Combined')
          assert.deepEqual(await cells(),combined(key,format))
          await switchView('Playoffs')
          if (mode==='PPG+' || mode==='Raw PPG') await section.screenshot({path:out+'/'+r.managerId+'-'+width+'-'+key+'.png'})
        }
        await table.locator('.history-profile-season-table-wrap').evaluate(el => { el.scrollLeft = el.scrollWidth })
        assert.ok(await table.locator('tbody tr:first-child td:last-child').evaluate(el=>el.getBoundingClientRect().right<=innerWidth))
      }
      await page.locator('.history-profile-back').click()
    }
    await open('yaakov')
    const totals = await section.innerText()
    await toggle.setChecked(true)
    const current = table.locator('tbody tr').filter({hasText:'2026'})
    for (const view of ['Combined','Regular Season','Playoffs']) {
      await switchView(view)
      assert.equal(await current.count(),1)
      assert.match(await current.innerText(),/Pending/)
      assert.doesNotMatch(await current.innerText(),/DNQ|Did not qualify/)
      assert.equal(await section.innerText(),totals)
    }
    await current.getByRole('button',{name:'2026'}).click()
    await page.locator('.history-season').waitFor()
    assert.equal(await page.locator('.post-bracket').count(),0)
    await page.locator('.history-manager-name').filter({hasText:names.get('yaakov')}).click()
    await toggle.setChecked(false)
    assert.equal(await current.count(),0)
    for (const view of ['Combined','Regular Season','Playoffs']) {
      await switchView(view)
      await switchView('2025')
      const champion = page.locator('.post-bracket .championship .post-win')
      await champion.waitFor()
      assert.match(await champion.textContent(), /Couchpotatoes/)
      const target = page.locator(view==='Regular Season'?'.history-header':'.post-bracket')
      await target.evaluate(el=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(el.clientHeight)))))
      assert.ok(await target.evaluate(el=>el.getBoundingClientRect().top<innerHeight && el.getBoundingClientRect().bottom>0))
      await champion.click()
      await section.waitFor()
    }
    await page.locator('.history-profile-back').click()
    await page.getByRole('button',{name:'Managers',exact:true}).click()
    await page.getByRole('button',{name:'Manager Profiles',exact:true}).click()
    console.log('PASS',width,rows.length)
  }
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
}
