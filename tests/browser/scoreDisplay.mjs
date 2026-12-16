import assert from 'node:assert/strict'
import fs from 'node:fs'
import { useWeek10 } from './useWeek10.mjs'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const out = process.env.ARTIFACT_DIR ?? '/tmp/score-display'
fs.mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium' })
const widths = [1440, 390, 1920, 1366, 768, 320]
const errors = []
try {
  for (const inSeason of [false, true]) {
    const page = await browser.newPage()
    page.on('pageerror', error => errors.push(error.message))
    if (inSeason) await useWeek10(page)
    await page.goto(process.env.BASE_URL ?? 'http://127.0.0.1:5173/')
    const click = name => page.getByRole('button', { name, exact: true }).click()
    async function scores(selector, suffix = '') {
      const cells = page.locator(selector).filter({ visible: true })
      await cells.first().waitFor()
      for (const value of await cells.allTextContents()) {
        assert.match(value.trim(), new RegExp('^[+-]?\\d{1,3}(,\\d{3})*\\.\\d{2}' + suffix + '$'), selector + ' ' + value)
      }
    }
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 })
      async function capture(name) {
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ' overflow ' + width)
        if ([1440, 390].includes(width)) {
          await page.evaluate(() => scrollTo(0, 0))
          await page.screenshot({ path: `${out}/${name}-${width}.png` })
        }
      }
      if (inSeason) {
        await click('Midseason Report')
        await scores('.midseason-table-wrap td:nth-child(n+4), .midseason-momentum-value')
        await scores('.midseason-momentum-heading strong', ' PPG')
        await capture('halftime')
        await click('Playoff Scenarios')
        await scores('.playoff-record span:nth-child(2)', ' PF')
        await capture('playoffs')
      } else {
        await click('Current Season')
        await click('Dashboard')
        await scores('.hero-stat:nth-child(2) span, .hero-stat:nth-child(3) span')
        await capture('dashboard')
        await click('Standings')
        await scores('.full-row:not(.full-heading) > div:nth-child(n+4):nth-child(-n+7)')
        await capture('standings')
        await click('Matchups')
        await scores('.matchup-team strong')
        await capture('matchups')
        await click('Teams')
        await scores('.team-card-stats > div:nth-child(-n+2) strong')
        await capture('teams')
        await click('Analytics')
        await scores('.power-row:not(.power-heading) > div:nth-last-child(-n+2)')
        await capture('analytics')
        await click('League History')
        await click('Overview')
        await scores('.history-manager-row:not(.history-manager-heading) > :nth-child(5)')
        await scores('.history-timeline-chart text[orientation="left"]')
        await capture('overview')
        await click('Seasons')
        await scores('.history-row:not(.history-heading) > :nth-child(5), .history-row:not(.history-heading) > :nth-child(6)')
        await capture('history')
        await click('Records')
        for (const label of ['Best PPG', 'Most Points', 'Highest Score', 'Lowest Score', 'Largest Victory', 'Closest Victory']) {
          await scores(`.record-book-card-summary:has(.record-book-card-label:text-is("${label}")) .record-book-card-value`)
        }
        await capture('records')
      }
      console.log('PASS', width, inSeason ? 'in-season reports' : 'current and history')
    }
    await page.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
