import assert from 'node:assert/strict'
import fs from 'node:fs'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const out = process.env.ARTIFACT_DIR ?? '/tmp/playoff-records'
fs.mkdirSync(out,{recursive:true})
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH ?? '/usr/bin/chromium'})
const values = {
  appearances:'14', byes:'7', wins:'14', finals:'6', championships:'4',
  qualificationRate:'80.0%', byeRate:'80.0%', winPercentage:'80.0%', conversionRate:'60.0%',
  rawPPG:'161.86', highestScore:'204.48', lowestScore:'51.45', largestVictory:'114.86',
  closestVictory:'0.56', appearanceStreak:'7 seasons', byeStreak:'3 seasons', winningStreak:'7 games',
  finalsStreak:'2 seasons', titleStreak:'2 seasons', lowestSeed:'#6',
}

try {
  for (const width of [1440,768,390,320]) {
    const touch = width <= 390
    const page = await browser.newPage({viewport:{width,height:960},hasTouch:touch})
    const errors = []
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(8000)
    const press = target => touch ? target.tap() : target.click()
    const click = (name,root=page) => press(root.getByRole('button',{name,exact:true}))
    await page.goto(process.env.BASE_URL ?? 'http://127.0.0.1:5173/')
    await click('League History')
    await click('Records',page.getByRole('navigation'))
    const league = page.locator('.record-book-section .record-book-card-label:visible')
    const titles = await league.allTextContents()
    assert.equal(titles.length,17)
    const toggle=page.getByRole('switch',{name:'Include Current Season'})
    const appearance = page.locator('article.record-book-card:visible').filter({hasText:'Most Playoff Appearances'})
    const leagueValue = () => appearance.locator('.record-book-card-value').innerText()
    assert.equal(await leagueValue(),'14')
    assert.match(await appearance.innerText(),/Yaakov Friedman/)
    await appearance.screenshot({path:out+'/league-'+width+'.png'})
    await press(toggle)
    assert.equal(await leagueValue(),'13')
    await press(toggle)
    for (const [i,n] of [[1,'3'],[2,'5'],[3,'8'],[0,'14']]) {
      await press(page.locator('.record-book-era-options button').nth(i))
      assert.equal(await leagueValue(),n)
    }
    await click('Playoff Records')
    const book = page.locator('.playoff-records')
    const card = key => page.locator('#playoff-'+key)
    const value = key => card(key).locator('.record-book-card-value').textContent()
    const text = key => card(key).textContent()
    const shot = (name,locator) => locator.screenshot({path:out+'/'+name+'-'+width+'.png'})
    assert.deepEqual(await book.locator('h3').allTextContents(),[
      'Career Achievements','Career Performance','Career Scoring','Single-Game Records','Streaks and Achievements',
    ])
    assert.equal(await book.locator('article').count(),Object.keys(values).length)
    for (const [key,expected] of Object.entries(values)) assert.equal(await value(key),expected,key)
    assert.match(await book.innerText(),/seeds are inferred/)
    await press(book.locator('summary'))
    assert.match(await book.innerText(),/2009 and 2012/)
    assert.match(await text('qualificationRate'),/Minimum 4 completed seasons.*Jacob Cherney.*4 appearances \/ 5 completed seasons/)
    assert.match(await text('byeRate'),/Minimum 4 appearances.*4 byes \/ 5 appearances/)
    assert.match(await text('conversionRate'),/Minimum 4 appearances.*3 championships \/ 5 appearances/)
    assert.match(await text('winPercentage'),/Minimum 6 playoff games.*8 wins \/ 10 playoff games/)
    assert.match(await text('rawPPG'),/Minimum 6 playoff games.*Yair Rudick.*10 playoff games/)
    for (const id of ['wins','finals','championships']) {
      assert.deepEqual(await card(id).locator('.pr-manager').allTextContents(),['Jonathon Halpert','Yaakov Friedman'])
    }
    assert.equal(await card('finalsStreak').locator('.pr-manager').count(),5)
    assert.match(await text('winningStreak'),/2006–2009.*Week 14.*Week 16/)
    assert.match(await text('lowestSeed'),/Sammy Shefler.*2008.*Championship.*165.69.*141.59/)
    assert.match(await book.innerText(),/All other playoff records use completed seasons/)
    for (const key of ['appearances','byes']) assert.match(await text(key),/Yaakov Friedman.*current season/)
    await press(toggle)
    for (const [key,expected] of Object.entries({...values,appearances:'13',byes:'6'})) assert.equal(await value(key),expected,key)
    assert.doesNotMatch(await text('byes'),/current season/)
    await press(toggle)
    assert.equal(await value('appearances'),'14')
    assert.equal(await value('byes'),'7')
    await shot('records',book)
    for (const [mode,expected] of [['aPPG','164.47'],['PPG+','125.2'],['Raw PPG','161.86']]) {
      await click(mode,card('rawPPG'))
      assert.equal(await value('rawPPG'),expected)
    }
    for (const [id,holder,result] of [['highestScore','Adir Pinchot','+66.9%'],['lowestScore','Alex Jakubowski','−47.4%']]) {
      await click('Relative',card(id))
      assert.equal(await value(id),result)
      assert.equal(await card(id).locator('.pr-manager').textContent(),holder)
    }
    assert.equal(await value('closestVictory'),'0.56')
    await shot('relative',book.locator('.pr-group').nth(3))
    assert.ok(await book.evaluate(el=>document.documentElement.scrollWidth<=innerWidth &&
      [...el.querySelectorAll('article,button,.record-scoring-mode')].every(n=>n.scrollWidth<=n.clientWidth+1)))
    await click('Yair Rudick',card('byeRate'))
    await page.locator('.manager-playoffs').waitFor()
    assert.match(await page.locator('.history-manager-profile h1').innerText(),/Yair Rudick/)
    await press(page.locator('.history-profile-back'))
    await card('byeRate').waitFor()
    assert.equal(await value('highestScore'),'+66.9%')
    for (const [key,year] of [['highestScore',2006],['lowestSeed',2008]]) {
      await press(card(key).locator('.pr-match button'))
      await page.locator('.post-bracket').waitFor()
      assert.equal((await page.locator('.history-season').innerText()).trim(),String(year))
      assert.ok(await page.locator('.post-bracket').evaluate(el=>el.getBoundingClientRect().top<innerHeight))
      await press(page.locator('.history-profile-back'))
      await card(key).waitFor()
      assert.equal(await value('highestScore'),'+66.9%')
    }
    await click('League Records')
    assert.deepEqual(await league.allTextContents(),titles)
    assert.deepEqual(errors,[])
    await page.close()
    console.log('PASS',width)
  }
} finally {
  await browser.close()
}
