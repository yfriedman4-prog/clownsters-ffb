import assert from 'node:assert/strict'
import fs from 'node:fs'
import { loadHistory } from '../helpers/historyBaseline.mjs'
import { buildScoringNormalization } from '../../src/utils/scoringAnalytics.js'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const out = process.env.ARTIFACT_DIR ?? '/tmp/profile-scoring'
fs.mkdirSync(out, { recursive: true })
const { managers } = JSON.parse(fs.readFileSync('src/data/history/managers.json'))
const names = new Map(managers.map(m => [m.id, m.displayName]))
const benchmarks = {
  finn: [51, '116.35', '140.54', '106.4'],
  halpert: [187, '133.65', '138.15', '104.4'],
  jeff: [93, '124.39', '137.15', '104.3'],
  yaakov: [238, '126.51', '135.16', '102.3'],
  massey: [39, '123.61', '134.27', '103.9'],
  'daniel-dunietz': [12, '54.13', '98.25', '74.4'],
}
const metrics = row => [row.rawPPG.toFixed(2), row.adjustedPPG.toFixed(2), row.ppgPlus.toFixed(1)]
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium' })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(process.env.BASE_URL ?? 'http://127.0.0.1:5173/')
  const click = name => page.getByRole('button', { name, exact: true }).click()
  await click('League History')
  await click('Managers')
  await click('Manager Profiles')
  const toggle = page.getByRole('switch', { name: 'Include Current Season' })
  const scoring = page.locator('.profile-scoring')
  const rows = page.locator('.history-profile-season-row:not(.history-profile-season-heading)')
  for (const includeCurrentSeason of [false, true]) {
    const scope = includeCurrentSeason ? 'on' : 'off'
    const { careers, managerSeasons } = buildScoringNormalization(loadHistory(), [...names.keys()], { includeCurrentSeason })
    assert.equal(careers.length, 29)
    await toggle.setChecked(includeCurrentSeason)
    for (const width of [1440, 390, 1920, 1366, 768, 320]) {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 1080 })
      for (const career of careers) {
        const id = career.managerId
        const name = names.get(id)
        await page.locator('.history-directory-card').filter({ hasText: name }).click()
        await scoring.waitFor()
        const values = await scoring.locator('dd').allTextContents()
        assert.deepEqual(values, metrics(career), name)
        assert.ok((await scoring.locator('h3').textContent()).includes(`${career.games} GP through ${includeCurrentSeason ? 2026 : 2025}`))
        if (!includeCurrentSeason && benchmarks[id]) assert.deepEqual([career.games, ...values], benchmarks[id])
        await page.locator('.history-profile-seasons').getByRole('button', { name: 'Regular Season', exact: true }).click()
        const actual = await rows.evaluateAll(nodes => nodes.map(row =>
          [...row.children].map(cell => cell.textContent)))
        const expected = managerSeasons.filter(r => r.managerId === id).reverse()
        if (actual[0][0].startsWith('2026')) {
          assert.ok(includeCurrentSeason)
          assert.deepEqual(actual[0].slice(8), ['Pending', 'Pending'])
          actual[0][0] = '2026'
        }
        assert.deepEqual(actual.map(r => [r[0], r[1], ...r.slice(5, 8)]),
          expected.map(r => [String(r.season), r.teamName, ...metrics(r)]), name)
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          `${width} overflow for ${name}`)
        if (id === 'yaakov') {
          await scoring.locator('summary').click()
          assert.ok(await scoring.locator('p').isVisible())
          assert.match(await scoring.locator('p').textContent(), /fixed multipliers.*2018–2026/s)
          await scoring.locator('summary').click()
        }
        if ([1440, 390].includes(width) && ['yaakov', 'daniel-dunietz'].includes(id)) {
          await page.evaluate(() => scrollTo(0, 0))
          await page.screenshot({ path: `${out}/${scope}-${id}-${width}.png`, fullPage: true })
          await page.locator('.history-profile-career').screenshot({ path: `${out}/${scope}-career-${id}-${width}.png` })
        }
        if (id === 'yaakov') {
          const table = page.locator('.history-profile-season-table-wrap')
          const visible = await table.evaluate(element => {
            const cells = element.querySelector('.history-profile-season-heading tr').children
            const bounds = element.getBoundingClientRect()
            const rect = i => cells[i].getBoundingClientRect()
            element.scrollLeft = rect(5).left - bounds.left - rect(0).width - 6
            return rect(0).left >= bounds.left && rect(0).right <= rect(5).left && rect(7).right <= bounds.right
          })
          assert.ok(visible, `Season and scoring columns must fit at ${width}px`)
          await page.locator('.history-profile-seasons').screenshot({ path: `${out}/${scope}-seasons-${width}.png` })
        }
        await page.locator('.history-profile-back').click()
      }
      console.log('PASS', width, careers.length, 'profiles')
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
