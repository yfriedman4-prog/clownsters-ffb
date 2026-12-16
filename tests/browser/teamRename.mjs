import { formatScore } from '../../src/utils/scoreDisplay.js'
/** Import-to-built-app regression. All data writes occur in a disposable copy. */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import {execFileSync,spawnSync,spawn} from 'node:child_process'
import {createHash} from 'node:crypto'
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright')
const port=process.env.RENAME_PORT??'5187'
const source=process.cwd(),root=fs.mkdtempSync(path.join(os.tmpdir(),'clownsters-rename-')),out=process.env.ARTIFACT_DIR??'/tmp/clownsters-rename-evidence';fs.mkdirSync(out,{recursive:true})
const run=(cmd,args)=>{const r=spawnSync(cmd,args,{cwd:root,encoding:'utf8'});fs.appendFileSync(out+'/commands.log',JSON.stringify({cmd,args,exit:r.status,stdout:r.stdout,stderr:r.stderr})+'\n');assert.equal(r.status,0,r.stderr);return r}
let server,browser,devServer
try{
 fs.cpSync(source,root,{recursive:true,filter:p=>!['.git','node_modules','dist'].includes(path.basename(p))});fs.symlinkSync(path.join(source,'node_modules'),root+'/node_modules','dir')
 const seasonPath='src/data/history/seasons/2026.json'
 const file=path.join(root,seasonPath),liveSource=path.join(source,seasonPath)
 const liveBytes=fs.readFileSync(liveSource)
 // Rehearse the Week 12 to 13 rename against the approved release snapshot.
 const original=execFileSync('git',['show',`a0b02b64441af8bbab0c31729baacf2b47b137f1:${seasonPath}`],{cwd:source})
 assert.equal(createHash('sha256').update(original).digest('hex'),'ab83aec5ca46bbc46793f8ca77a93d071606a9e5b77a427c139bb3e8ee4b505d')
 fs.writeFileSync(file,original)
 const s=JSON.parse(original),old=s.seasonTeams.find(t=>t.managerId==='jeff').teamName,renamed='Jeff Rename Regression'
 const games=structuredClone(s.matchups);for(const g of games.filter(g=>g.week===13)){g.home.score=130.25;g.away.score=119.75}
 const csv=rows=>Object.keys(rows[0]).join(',')+'\n'+rows.map(r=>Object.values(r).map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\n')+'\n'
 fs.mkdirSync(root+'/frb');fs.writeFileSync(root+'/frb/FRB_teams_test.csv',csv(s.seasonTeams.map(t=>({'Seasons Active':'2026','Owner Name':t.sourceManagerName,'Team Name':t.managerId==='jeff'?renamed:t.teamName}))))
 fs.writeFileSync(root+'/frb/FRB_matchups_test.csv',csv(games.map(g=>({'Season Year':2026,'Week Number':g.week,'Home Owner':g.home.sourceManagerName,'Home Team':g.week===13&&g.home.managerId==='jeff'?renamed:g.home.teamName,'Away Owner':g.away.sourceManagerName,'Away Team':g.week===13&&g.away.managerId==='jeff'?renamed:g.away.teamName,'Home Score':g.home.score,'Away Score':g.away.score}))))
 const rows=s.seasonTeams.map(t=>{const scores=games.filter(g=>g.week<=13&&[g.home.managerId,g.away.managerId].includes(t.managerId)).map(g=>g.home.managerId===t.managerId?[g.home.score,g.away.score]:[g.away.score,g.home.score]);return {'Season Year':2026,Rank:s.standings.find(r=>r.managerId===t.managerId).rank,'Owner Name':t.sourceManagerName,'Team Name':t.managerId==='jeff'?renamed:t.teamName,Wins:scores.filter(([a,b])=>a>b).length,Losses:scores.filter(([a,b])=>a<b).length,Ties:scores.filter(([a,b])=>a===b).length,'Points For':scores.reduce((n,[a])=>n+Math.round(a*100),0)/100,'Points Against':scores.reduce((n,[,b])=>n+Math.round(b*100),0)/100}})
 fs.writeFileSync(root+'/frb/FRB_standings_test.csv',csv(rows))
 run('node',['scripts/history/import-frb.mjs','2026','--source-dir',root+'/frb','--through-week','13','--out',root+'/candidate.json'])
 run('node',['scripts/history/validate-season.mjs','2026','--candidate',root+'/candidate.json'])
 const bytes=fs.readFileSync(root+'/candidate.json'),candidate=JSON.parse(bytes);assert.equal(candidate.matchups.filter(g=>g.week<=13).length,78);assert.equal(candidate.seasonTeams.filter(t=>t.managerId==='jeff').length,1)
 for(const g of candidate.matchups.filter(g=>g.week<=12||g.week===14)){const prior=s.matchups.find(p=>p.week===g.week&&p.home.managerId===g.home.managerId);assert.equal(g.home.teamName,prior.home.teamName);assert.equal(g.away.teamName,prior.away.teamName)}
 const {buildHistoryScopes}=await import(source+'/src/utils/historyScopes.js');const history=Object.fromEntries(fs.readdirSync(root+'/src/data/history/seasons').map(f=>{const row=JSON.parse(fs.readFileSync(root+'/src/data/history/seasons/'+f));return [row.season,row]}));history[2026]=candidate;const ids=JSON.parse(fs.readFileSync(root+'/src/data/history/managers.json')).managers.map(m=>m.id);const scope=buildHistoryScopes(history,{managerIds:ids});assert.equal(scope.completedRegularSeasonMatchups.filter(g=>g.season===2026).length*2,156);assert.equal(scope.completedRegularSeasonMatchups.filter(g=>g.season===2026&&[g.home.managerId,g.away.managerId].includes('jeff')).length,13);
 fs.writeFileSync(file,bytes);run('npm',['run','build'])
 server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',port,'--strictPort'],{cwd:root,stdio:'ignore'})
 for(let i=0;i<100;i++){try{if((await fetch(`http://127.0.0.1:${port}`)).ok)break}catch{/* Preview is still starting. */}await new Promise(r=>setTimeout(r,100))}
 browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});const errors=[]
 for(const width of [1440,390,320]){const p=await browser.newPage({viewport:{width,height:1000}});p.on('pageerror',e=>{errors.push(e.message);fs.appendFileSync(out+'/page-errors.log',e.message+'\n')});p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});await p.goto(`http://127.0.0.1:${port}`);await p.getByRole('button',{name:'Current Season',exact:true}).waitFor();const nav=name=>p.getByRole('navigation').getByRole('button',{name,exact:true}).click();await nav('Standings');assert.equal(await p.locator('.full-row:not(.full-heading)').count(),12);assert.equal(await p.locator('.full-row').filter({hasText:renamed}).count(),1);const expected=rows.find(r=>r['Owner Name']===s.seasonTeams.find(t=>t.managerId==='jeff').sourceManagerName);const standing=await p.locator('.full-row').filter({hasText:renamed}).textContent();assert.ok(standing.includes(`${expected.Wins}-${expected.Losses}`));assert.ok(standing.includes(formatScore(Number(expected['Points For']))));await nav('Matchups');await p.getByRole('combobox').selectOption('14');assert.match(await p.locator('.dashboard').textContent(),new RegExp(renamed));assert.ok(!(await p.locator('.dashboard').textContent()).includes(old));await p.screenshot({path:out+`/week14-${width}.png`});await nav('Teams');await p.getByText(renamed,{exact:true}).click();const text=await p.locator('.dashboard').textContent();assert.match(text,new RegExp(renamed));assert.equal(await p.locator('.results-row:not(.results-heading)').count(),14);assert.equal(await p.locator('.results-row .result-badge').count(),13);await nav('Analytics');await p.getByRole('button',{name:'League History',exact:true}).click();await nav('Scoring Analytics');assert.match(await p.locator('.history-inclusion-control').textContent(),/Week 13/);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await p.screenshot({path:out+`/rename-${width}.png`});await p.close()}
 const {createServer}=await import(root+'/node_modules/vite/dist/node/index.js');devServer=await createServer({root,cacheDir:root+'/.rename-cache',server:{host:'127.0.0.1',port:Number(port)+1,strictPort:true}});await devServer.listen();const devPage=await browser.newPage();devPage.on('pageerror',e=>errors.push(e.message));devPage.on('console',m=>{if(m.type()==='error')errors.push(m.text())});await devPage.goto(`http://127.0.0.1:${Number(port)+1}`);await devPage.getByRole('button',{name:'Current Season',exact:true}).waitFor();await devPage.getByRole('navigation').getByRole('button',{name:'Standings',exact:true}).click();assert.equal(await devPage.locator('.full-row').filter({hasText:renamed}).count(),1);await devPage.close();
 assert.deepEqual(errors,[]);assert.deepEqual(fs.readFileSync(liveSource),liveBytes)
 fs.writeFileSync(out+'/result.json',JSON.stringify({passed:true,developmentVerified:true,root,completed:78,teamGames:156,jeffGames:13,originalLabelsPreserved:true,candidateSha256:createHash('sha256').update(bytes).digest('hex'),widths:[1440,390,320],errors},null,2));console.log('PASS actual FRB rename import -> validator -> exact candidate -> production build -> browser, preserved labels and identities')
}finally{await browser?.close();await devServer?.close();server?.kill();fs.rmSync(root,{recursive:true,force:true})}
