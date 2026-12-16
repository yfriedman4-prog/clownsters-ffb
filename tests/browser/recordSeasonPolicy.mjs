import assert from 'node:assert/strict'
import fs from 'node:fs'
import { useWeek10 } from './useWeek10.mjs'
import { loadWeek10History } from '../helpers/historyBaseline.mjs'
import { buildScoringNormalization } from '../../src/utils/scoringAnalytics.js'
import { formatScore } from '../../src/utils/scoreDisplay.js'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const out = process.env.ARTIFACT_DIR ?? '/tmp/record-season-policy'
fs.mkdirSync(out, { recursive: true })
const ids = JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m => m.id)
const scoring = buildScoringNormalization(loadWeek10History(), ids, { includeCurrentSeason: true })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium' })
try {
  for (const width of [1440,390,320,768,1366,1920]) {
    const page = await browser.newPage({ viewport: { width, height: 960 } })
    page.setDefaultTimeout(8000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
    await useWeek10(page)
    await page.goto(process.env.BASE_URL ?? 'http://127.0.0.1:5173/')
    const click = (root,name) => root.getByRole('button',{name,exact:true}).click()
    await click(page,'League History')
    await click(page.getByRole('navigation'),'Records')
    const toggle = page.getByRole('switch',{name:'Include Current Season'})
    await toggle.check()
    const cards = page.locator('.record-book-card:visible')
    const notices = page.locator('.record-pending:visible')
    assert.equal(await notices.count(),0)
    await click(cards.nth(3),'Adjusted')
    assert.equal(await cards.nth(3).locator('.record-book-card-value').textContent(),
      formatScore(scoring.leaderboard[0].adjustedPPG))
    await cards.nth(3).locator('.record-book-expand').click()
    const panel = page.locator('.record-book-inline-panel:visible')
    assert.deepEqual(await panel.locator('.record-book-inline-value').allTextContents(),
      scoring.leaderboard.slice(0,10).map(row => formatScore(row.adjustedPPG)))
    await panel.locator('.record-book-inline-close').click()
    for (const [index,value] of [[13,'+100.8%'],[14,'−65.6%']]) {
      const card = cards.nth(index)
      await click(card,'Relative')
      await card.locator('.record-book-expand').click()
      const note = '2026 Relative results pending regular-season completion.'
      assert.equal(await card.locator('.record-pending').textContent(),note)
      assert.equal(await panel.locator('.record-pending').textContent(),note)
      assert.equal(await card.locator('.record-book-card-value').textContent(),value)
      assert.equal(await panel.locator('.record-book-inline-value').first().textContent(),value)
      assert.doesNotMatch(await panel.locator('.record-book-inline-list').textContent(),/2026 · Week|NaN/)
      assert.ok(await notices.evaluateAll(nodes => nodes.every(el =>
        el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().height < 85)))
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      if ([1440,390,320].includes(width)) {
        await card.evaluate(el => el.scrollIntoView({block:'start'}))
        await page.screenshot({path:out+'/'+width+'-'+index+'.png'})
      }
      await toggle.uncheck()
      assert.equal(await notices.count(),0)
      assert.equal(await panel.locator('.record-book-inline-value').first().textContent(),value)
      await toggle.check()
      await page.locator('.record-book-era-options button').filter({hasText:'High School'}).click()
      assert.equal(await notices.count(),0)
      await click(page,'All Time')
      assert.equal(await panel.locator('.record-pending').textContent(),note)
      await panel.locator('.record-book-inline-close').click()
    }
    assert.deepEqual(errors,[])
    console.log('PASS',width,'in-season adjusted career board, both Relative cards and panels, notices and filters')
    await page.close()
  }
} finally {
  await browser.close()
}
