import assert from 'node:assert/strict'
import fs from 'node:fs'
import { loadHistory } from '../helpers/historyBaseline.mjs'
import { buildHistoryScopes } from '../../src/utils/historyScopes.js'
import { buildRecordBook } from '../../src/utils/recordAnalytics.js'
import { buildScoringRecords, formatRelativeScore } from '../../src/utils/recordScoring.js'
import { formatScore } from '../../src/utils/scoreDisplay.js'
import { resolveLeagueEras } from '../../src/config/leagueEras.js'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const out = process.env.ARTIFACT_DIR ?? '/tmp/record-scoring'
fs.mkdirSync(out, { recursive: true })
const history = loadHistory()
const names = new Map(JSON.parse(fs.readFileSync('src/data/history/managers.json')).managers.map(m => [m.id, m.displayName]))
const labels = ['Most Wins','Best Win %','Most Points','Best PPG','Most Championships','Most Playoff Appearances','Most Podiums','Most Weekly High Scores',
  'Most Wins','Most Weekly High Scores','Best Win %','Most Points','Best PPG','Highest Score','Lowest Score','Largest Victory','Closest Victory']
const targets = [
  [3,'career','pointsPerGame','Adjusted'], [12,'season','pointsPerGame','Adjusted'],
  [13,'game','highestScore','Relative'], [14,'game','lowestScore','Relative'],
]
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium' })
try {
  const errors = []
  for (const width of [1440,390,320,768,1366,1920]) {
    const touch = width <= 390
    const page = await browser.newPage({ viewport: { width, height: 960 }, hasTouch: touch })
    page.setDefaultTimeout(6000)
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    const button = (root,name) => root.getByRole('button',{ name, exact:true })
    const press = locator => touch ? locator.tap() : locator.click()
    await page.goto(process.env.BASE_URL ?? 'http://127.0.0.1:5173/')
    await press(button(page,'League History'))
    const nav = page.getByRole('navigation')
    await press(button(nav,'Records'))
    const cards = page.locator('.record-book-card:visible')
    const modes = () => page.locator('.record-scoring-mode:visible [aria-pressed=true]').allTextContents()
    const selected = Array(4).fill('Raw')
    assert.deepEqual(await modes(),selected)
    const toggle = page.getByRole('switch',{name:'Include Current Season'})
    for (const includeCurrentSeason of [true,false]) {
      await toggle.setChecked(includeCurrentSeason)
      assert.deepEqual(await modes(),selected)
      const scopes = buildHistoryScopes(history, {managerIds:[...names.keys()],includeCurrentSeason})
      for (const era of resolveLeagueEras(scopes.gameEligibleSeasons)) {
        await press(page.locator('.record-book-era-options button').filter({hasText:era.label}))
        assert.deepEqual(await modes(),selected)
        assert.deepEqual(await cards.locator('.record-book-card-label').allTextContents(),labels)
        const raw = buildRecordBook(history,{scopes,startSeason:era.start,endSeason:era.end,includePopulations:true})
        const alt = buildScoringRecords(raw.populations)
        const before = await cards.allTextContents()
        for (const [i,[index,section,id,mode]] of targets.entries()) {
          const card = cards.nth(index)
          const group = card.getByRole('group',{name:new RegExp(labels[index])})
          await press(card.locator('.record-book-expand'))
          const panel = page.locator('.record-book-inline-panel:visible').filter({hasText:labels[index]}).last()
          for (let step=0; step<2; step++) {
            if (step) {
              selected[i] = selected[i] === 'Raw' ? mode : 'Raw'
              const control = button(group,selected[i])
              if (!touch) {
                await control.focus()
                await page.keyboard.press('Space')
                assert.ok(await control.evaluate(el => el.matches(':focus-visible')))
              } else await press(control)
              assert.deepEqual(await modes(),selected)
            }
            const alternate = selected[i] !== 'Raw'
            const rows = alternate ? alt[section][id].leaderboard : raw.leaderboards[section][id]
            const field = alternate ? alt[section][id].field : section === 'game' ? 'score' : id
            const value = row => field === 'relativePercent' ? formatRelativeScore(row[field]) : formatScore(row[field])
            assert.equal(await card.locator('.record-book-card-value').textContent(),value(rows[0]))
            assert.equal(await card.locator('.record-book-holder strong').first().textContent(),names.get(rows[0].managerId))
            const actual = await panel.locator('.record-book-inline-row').evaluateAll(nodes => nodes.map(el => [
              el.querySelector('strong').textContent,el.querySelector('.record-book-inline-value').textContent,
              el.querySelector('.record-relative-details')?.textContent,el.querySelector('.record-book-inline-context').textContent,
            ]))
            assert.equal(actual.length,rows.length)
            for (const [j,row] of rows.entries()) {
              const [name,score,details,context] = actual[j]
              assert.equal(name,names.get(row.managerId))
              assert.equal(score,value(row))
              if (row.teamName) assert.ok(context.includes(row.teamName))
              if (row.week) assert.ok(context.includes(row.season+' · Week '+row.week))
              if (field === 'relativePercent') {
                const info = formatScore(row.score)+' pts · '+formatScore(row.leaguePPG)+' season avg'
                assert.equal(details,info)
                if (!j) assert.equal(await card.locator('.record-relative-details').first().textContent(),info)
              }
            }
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
            assert.ok(await card.evaluate(el => {
              const mode = el.querySelector('.record-scoring-mode').getBoundingClientRect()
              const icon = el.querySelector('.record-book-symbol').getBoundingClientRect()
              return mode.right <= icon.left && el.scrollWidth <= el.clientWidth + 1
            }))
            if (includeCurrentSeason && era.id === 'all' && [1440,390,320].includes(width)) {
              await card.evaluate(el => el.scrollIntoView({block:'start'}))
              await page.screenshot({path:out+'/'+width+'-'+index+'-'+selected[i]+'.png'})
            }
          }
          await press(panel.locator('.record-book-inline-close'))
        }
        const after = await cards.allTextContents()
        labels.forEach((_,i) => { if (!targets.some(([index]) => index === i)) assert.equal(before[i],after[i]) })
        console.log('PASS',width,includeCurrentSeason,era.id)
      }
    }
    // Leave a deliberately mixed selection and an expanded panel through both filters.
    await press(button(page,'All Time'))
    await press(button(cards.nth(3),'Adjusted'))
    await press(button(cards.nth(14),'Relative'))
    await press(cards.nth(3).locator('.record-book-expand'))
    const mixed = ['Adjusted','Raw','Raw','Relative']
    for (const include of [true,false]) {
      await toggle.setChecked(include)
      assert.deepEqual(await modes(),mixed)
      const value = include ? '142.56' : '140.54'
      assert.equal(await cards.nth(3).locator('.record-book-card-value').textContent(),value)
      assert.equal(await page.locator('.record-book-inline-panel:visible .record-book-inline-value').first().textContent(),value)
    }
    await press(page.locator('.record-book-era-options button').filter({hasText:'High School'}))
    assert.deepEqual(await modes(),mixed)
    assert.equal(await cards.nth(3).locator('.record-book-card-value').textContent(),'142.54')
    await press(button(nav,'Overview'))
    await press(button(nav,'Records'))
    assert.deepEqual(await modes(),Array(4).fill('Raw'))
    await press(button(cards.nth(12),'Adjusted'))
    await press(button(cards.nth(13),'Relative'))
    await toggle.check()
    assert.deepEqual(await modes(),['Raw','Adjusted','Relative','Raw'])
    await page.reload()
    await cards.first().waitFor()
    assert.deepEqual(await modes(),Array(4).fill('Raw'))
    console.log('PASS mixed state, expanded panel, navigation and reload',width)
    await page.close()
  }
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
}
