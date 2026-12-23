import assert from 'node:assert/strict'
import fs from 'node:fs'
import { loadHistory } from '../helpers/historyBaseline.mjs'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const out = process.env.ARTIFACT_DIR ?? '/tmp/history-playoffs'
fs.mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium' })
try {
  const p = await browser.newPage()
  p.setDefaultTimeout(8000)
  const errors = []
  p.on('pageerror', error => errors.push(error.message))
  await p.goto(process.env.BASE_URL ?? 'http://127.0.0.1:5173/')
  for (const name of ['League History', 'Seasons']) await p.getByRole('button', { name, exact: true }).click()
  const select = p.getByRole('combobox', { name: 'Select season' })
  const bracket = p.locator('.post-bracket')
  for (const width of [1440, 851, 390, 320]) {
    await p.setViewportSize({ width, height: 950 })
    for (const s of Object.values(loadHistory()).filter(s => s.podium)) {
      await select.selectOption(String(s.season))
      assert.equal(await bracket.locator('.post-game').count(), 6)
      assert.equal(await bracket.locator('.post-win').count(), 6)
      assert.ok((await bracket.locator('.championship .post-win').innerText()).includes(s.podium.champion.teamName))
      assert.ok(await bracket.evaluate(root => {
        const cards = [...root.querySelectorAll('.post-game')].map(node => node.getBoundingClientRect())
        return document.documentElement.scrollWidth <= innerWidth &&
          [...root.querySelectorAll('button')].every(b => b.scrollWidth <= b.clientWidth + 1) &&
          cards.every((a, i) => cards.slice(i + 1).every(b =>
            a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top))
      }), s.season + ' at ' + width)
      if ([2006, 2024, 2025].includes(s.season)) await bracket.screenshot({ path: out + '/' + s.season + '-' + width + '.png' })
    }
  }
  await bracket.locator('.championship .post-win').click()
  await p.locator('.history-profile-back').waitFor()
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
