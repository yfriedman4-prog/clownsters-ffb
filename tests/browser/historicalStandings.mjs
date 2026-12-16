import assert from 'node:assert/strict'
import fs from 'node:fs'
import { loadHistory } from '../helpers/historyBaseline.mjs'
import { buildScoringNormalization, buildManagerCareerScoring } from '../../src/utils/scoringAnalytics.js'
import { formatScore, formatPPGPlus } from '../../src/utils/scoreDisplay.js'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const out = process.env.ARTIFACT_DIR ?? '/tmp/history-standings'
fs.mkdirSync(out, { recursive: true })
const history = loadHistory()
const names = new Map(JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m => [m.id, m.displayName]))
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium' })
const metrics = [['Raw PPG','rawPPG'], ['aPPG','adjustedPPG'], ['PPG+','ppgPlus']]
const overview = '.history-manager-row:not(.history-manager-heading)'
const season = '.season-score-table .history-row:not(.history-heading)'
const directory = '.history-directory-card'
const errors = []
try {
  const p = await browser.newPage()
  p.setDefaultTimeout(9000)
  p.on('pageerror', e => errors.push(e.message))
  const button = name => p.getByRole('button', { name, exact: true })
  const click = name => button(name).click()
  const toggle = p.getByRole('switch', { name: 'Include Current Season' })
  const select = p.getByRole('combobox', { name: 'Select season' })
  await p.goto(process.env.BASE_URL ?? 'http://127.0.0.1:5173/')
  await click('League History')
  const verify = async (selector, rows, positions) => {
    const expected = new Map(rows.map(r => [names.get(r.managerId), r]))
    const actual = await p.locator(selector).evaluateAll(nodes => nodes.map(node => ({
      name: node.querySelector('.history-manager-name,.history-directory-name').textContent,
      values: [...node.querySelectorAll('.history-score-value')].map(v => (v.querySelector('strong') ?? v).textContent),
      position: Number(node.firstElementChild.textContent),
      team: node.querySelector('.team-name')?.textContent,
    })))
    assert.deepEqual(new Set(actual.map(r => r.name)), new Set(expected.keys()))
    assert.equal(actual.length, rows.length)
    return actual.map(({name, values, position, team}) => {
      const row = expected.get(name)
      assert.deepEqual(values, [formatScore(row.rawPPG),formatScore(row.adjustedPPG),formatPPGPlus(row.ppgPlus)], name)
      if (positions) {
        assert.equal(position, positions.get(row.managerId))
        assert.equal(team, row.teamName)
      }
      return row
    })
  }
  const sorts = async (selector, rows, positions) => {
    for (const [label, key] of metrics) {
      assert.ok(await button(label).getAttribute('aria-description'))
      const title = await button(label).getAttribute('title')
      assert.ok(title)
      if (key === 'adjustedPPG') assert.match(title, /Fixed multipliers.*2018–2026/)
      for (const sign of [1,-1]) {
        await click(label)
        const sorted = await verify(selector, rows, positions)
        assert.ok(sorted.every((r,i) => !i || sign * (sorted[i-1][key] - r[key]) >= 0), label)
      }
    }
  }
  const back = async locator => {
    await locator.first().click()
    await p.locator('.profile-scoring').waitFor()
    await p.locator('.history-profile-back').click()
    await locator.first().waitFor()
  }
  for (const width of [1440,390,320,768,1366,1920]) {
    await p.setViewportSize({width,height:width < 600 ? 880 : 1050})
    for (const includeCurrentSeason of [true,false]) {
      const scoring = buildScoringNormalization(history, [...names.keys()], {includeCurrentSeason})
      const capture = async (name, table, anchor) => {
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name+' overflow '+width)
        if (table) {
          const visible = await p.locator(table).evaluate(el => {
            const first = el.querySelector('.history-score-value')
            const identity = el.querySelector('.team-name,.history-manager-name')
            const bounds = node => node.getBoundingClientRect()
            if (el.scrollWidth > el.clientWidth) {
              el.scrollLeft += bounds(first).left - bounds(el).left - bounds(identity).width - 6
            }
            const end = first.nextElementSibling.nextElementSibling
            return bounds(identity).left >= bounds(el).left - 1 && bounds(identity).right <= bounds(first).left &&
              bounds(end).right <= bounds(el).right + 1
          })
          assert.ok(visible, name+' scoring visibility '+width)
        }
        if (![1440,390].includes(width) || !includeCurrentSeason) return
        await p.locator(anchor).first().evaluate(el => window.scrollBy(0,el.getBoundingClientRect().top-55))
        await p.mouse.move(1,1)
        await p.screenshot({path:`${out}/phase3-${name}-${width}.png`})
      }
      await click('Overview')
      await toggle.setChecked(includeCurrentSeason)
      await p.reload()
      assert.equal(await toggle.isChecked(), includeCurrentSeason)
      await click('All Time')
      await verify(overview, scoring.careers)
      const shot = name => capture(name,'.history-manager-table-wrap','.history-manager-section')
      await shot('overview')
      await sorts(overview,scoring.careers)
      await click('aPPG')
      await shot('adjusted')
      for (const [label,start,end] of [['High School',2006,2009],['Revival',2012,2017],['Modern',2018,2026],['Custom',2009,2014]]) {
        if (label === 'Custom') {
          await click('All Time')
          await p.getByLabel('Starting season').fill('3')
          await p.getByLabel('Ending season').fill('6')
        } else await click(label)
        const rows = buildManagerCareerScoring(scoring.games.filter(g => g.season >= start && g.season <= end))
        const sorted = await verify(overview,rows)
        assert.ok(sorted.every((r,i) => !i || sorted[i-1].adjustedPPG >= r.adjustedPPG))
        if (label === 'High School') {
          const jeff = sorted.find(row => row.managerId === 'jeff')
          assert.ok(Math.abs(jeff.adjustedPPG - 142.54112889332865) < 1e-10)
          assert.equal(formatScore(jeff.adjustedPPG), '142.54')
          await shot('school')
        }
      }
      await back(p.locator('.history-manager-link'))
      await click('Seasons')
      for (const {season: year} of scoring.seasons) {
        await select.selectOption(String(year))
        const rows = scoring.managerSeasons.filter(r => r.season === year)
        const official = [...history[year].standings].sort((a,b) => b.wins-a.wins || b.pointsFor-a.pointsFor)
        const positions = new Map(official.map((t,i) => [t.managerId,i+1]))
        const current = await verify(season,rows,positions)
        assert.deepEqual(current.map(r => r.managerId), [...positions.keys()])
        if (year === 2006 || year === 2026) {
          await capture(String(year),'.season-score-table','.season-score-table')
          if (year === 2026) {
            assert.match(await p.locator('.history-scope-note').first().textContent(), /Podium · Pending/)
            await capture('pending',null,'.history-header')
          }
          await sorts(season,rows,positions)
          await click('Restore standings order')
          const restored = await verify(season,rows,positions)
          assert.deepEqual(restored.map(r => r.managerId), [...positions.keys()])
        }
      }
      const selected = await select.inputValue()
      await back(p.locator('.season-score-table .history-manager-name'))
      assert.equal(await select.inputValue(),selected)
      await click('Managers')
      await click('Manager Profiles')
      const cards = await verify(directory,scoring.careers)
      const listed = cards.map(r => names.get(r.managerId))
      assert.deepEqual(listed,[...listed].sort((a,b) => a.localeCompare(b)))
      const directoryShot = name => capture(name,null,'.directory-controls')
      await directoryShot('directory')
      await sorts(directory,scoring.careers)
      await click('PPG+')
      await directoryShot('index')
      const search = p.getByRole('searchbox',{name:'Search managers'})
      await search.fill('  FiN  ')
      await verify(directory,scoring.careers.filter(r => names.get(r.managerId).toLowerCase().includes('fin')))
      await directoryShot('search')
      await search.fill('no such manager')
      assert.equal(await p.locator(directory).count(),0)
      await search.fill('')
      await click('Name')
      await back(p.locator(directory))
      console.log('PASS',width,includeCurrentSeason,scoring.managerSeasons.length)
    }
  }
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
}
