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
const rows = buildManagerPlayoffs(buildHistoryScopes(loadHistory(), { managerIds: [...names.keys()] }))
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
      const actual = await section.locator('tbody tr').evaluateAll(nodes => nodes.map(tr => [...tr.cells].map(c => c.textContent)))
      assert.deepEqual(actual, r.seasons.map(s => [
        String(s.season),s.teamName,String(s.seed ?? '—'),s.qualified ? (s.bye?'Yes':'No') : '—',
        record(s),formatScore(s.rawPPG),s.outcome,
      ]), label)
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
          assert.deepEqual(await section.locator('tbody td:nth-child(6)').allTextContents(),r.seasons.map(s=>format(s[key])))
          if (mode==='PPG+' || mode==='Raw PPG') await section.screenshot({path:out+'/'+r.managerId+'-'+width+'-'+key+'.png'})
        }
        await section.locator('.mp-history').evaluate(el => { el.scrollLeft = el.scrollWidth })
        assert.ok(await section.locator('tbody tr:first-child td:last-child').evaluate(el=>el.getBoundingClientRect().right<=innerWidth))
      }
      await page.locator('.history-profile-back').click()
    }
    await open('yaakov')
    await section.getByRole('button',{ name:'2025',exact:true }).click()
    const champion = page.locator('.post-bracket .championship .post-win')
    await champion.waitFor()
    assert.match(await champion.textContent(), /Couchpotatoes/)
    await champion.click()
    await section.waitFor()
    await page.locator('.history-profile-back').click()
    await page.getByRole('button',{name:'Managers',exact:true}).click()
    await page.getByRole('button',{name:'Manager Profiles',exact:true}).click()
    console.log('PASS',width,rows.length)
  }
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
}
