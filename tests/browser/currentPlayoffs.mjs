import assert from 'node:assert/strict'
import fs from 'node:fs'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const out = process.env.ARTIFACT_DIR ?? '/tmp/current-playoffs'
fs.mkdirSync(out, { recursive:true })
const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH ?? '/usr/bin/chromium', args:['--no-sandbox'] })
try {
  for (const width of [1440,768,390,320]) {
    const p = await browser.newPage({ viewport:{ width, height:1000 } })
    const errors = []
    p.on('pageerror', e => errors.push(e.message))
    await p.goto(process.env.BASE_URL ?? 'http://127.0.0.1:5173/')
    const click = name => p.getByRole('button',{ name, exact:true }).click()
    await click('Playoffs')
    await p.locator('.current-draw').waitFor()
    await p.reload()
    await p.locator('.current-draw').waitFor()
    await click('League History')
    await click('Current Season')
    const root = p.locator('.current-draw')
    await root.waitFor()
    assert.equal(await p.locator('nav [aria-current]').innerText(),'Playoffs')
    assert.doesNotMatch(await p.locator('nav').innerText(),/Scenarios|Midseason/)
    const text = await root.innerText()
    for (const s of ['130.98','128.18','170.40','160.64','Week 15','Week 16','Postseason','Semifinals','Third place','Fifth place']) assert.ok(text.includes(s),s)
    assert.doesNotMatch(text,/Source and methodology|Fantasy Record Book|December 23|export|inferred|classification/i)
    assert.equal(await root.locator('details + *').count(),0)
    assert.equal(await root.locator('.draw-progress li').count(),3)
    assert.doesNotMatch(text,/0\.00/)
    assert.equal(await root.locator('details').evaluate(d => d.open),false)
    const tree = root.locator('.post-tree').first()
    assert.deepEqual(await tree.locator('.post-win .post-name').evaluateAll(nodes =>
      nodes.map(n => n.firstChild.textContent)),['ZDAWG','mongrel'])
    assert.equal(await tree.getByText('First-round bye',{exact:false}).count(),2)
    assert.equal(await tree.locator('.semifinal .draw-status').allTextContents().then(a => a.join()),'Scheduled,Scheduled')
    assert.equal(await tree.locator('.championship').getByText('TBD').count(),2)
    const verifyWidth = async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      [...document.querySelectorAll('.draw-team')].every(n => n.scrollWidth <= n.clientWidth+1)), 'Overflow '+width)
    await verifyWidth()
    await p.screenshot({path:out+'/'+width+'.png',fullPage:true})
    await root.locator('summary').press('Enter')
    assert.equal(await root.locator('details').evaluate(d => d.open),true)
    const extra = await root.locator('details').innerText()
    for (const s of ['The Injured Reserves','Team Sandwich Club','123.90','146.30','Seventh place','Ninth place','Eleventh place'])
      assert.ok(extra.includes(s),s)
    await verifyWidth()
    await p.screenshot({path:out+'/'+width+'-expanded.png',fullPage:true})
    assert.deepEqual(errors,[])
    await p.close()
    console.log('Passed',width)
  }
} finally { await browser.close() }
