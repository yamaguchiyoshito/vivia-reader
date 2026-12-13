// Browser smoke uses only synthetic generated Evidence in an ephemeral directory.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {chromium} from 'playwright';
import {startFormationExperience} from '../../pie/core/formation-experience-server.mjs';
import {populateFormationExperience,populateSemanticLinks,at,later} from '../../tests/pie-formation-experience-fixture.mjs';
const dir=mkdtempSync(join(tmpdir(),'pie-browser-fixture-')),key=randomBytes(32);
let browser,app;
try{
 populateFormationExperience(dir,key);populateSemanticLinks(dir,key,at);populateFormationExperience(dir,key,{second:true});populateSemanticLinks(dir,key,later);app=await startFormationExperience(dir,key);
 browser=await chromium.launch({headless:true});
 for(const width of [390,768,1440]){
  const page=await browser.newPage({viewport:{width,height:900}}),errors=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(app.origin+'/'))external.push(r.url())});
  await page.goto(app.url);
  await page.getByRole('heading',{name:'形成タイムライン'}).waitFor();
  assert.equal(await page.evaluate(()=>location.hash),'');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.getByRole('button',{name:/水の探究/}).click();
  await page.getByRole('heading',{name:'水の探究',exact:true}).waitFor();
  await page.getByRole('button',{name:/根拠を見る/}).first().click();
  await page.locator('#evidence blockquote').first().waitFor();
  await page.locator('#close-evidence').click();
  await page.locator('#clock').selectOption('known_at_cutoff');
  await page.locator('#cutoff').selectOption('2020-01-01T00:00:00.000Z');
  await page.getByText('この時点に観測された関心経路はありません。').waitFor();
  await page.locator('#clock').selectOption('retrospective');
  await page.locator('#cutoff').selectOption('2026-02-01T00:00:00.000Z');
  await page.getByRole('button',{name:'本人レビュー',exact:true}).click();
  await page.getByRole('heading',{name:'形成史に対する本人レビュー'}).waitFor();
  if(width===1440){
   const form=page.locator('.review-form').first();await form.locator('select').selectOption('accept');await form.locator('input[type=checkbox]').check();await form.getByRole('button',{name:'判断を保存'}).click();
   await page.getByText('本人の判断を暗号化履歴に保存しました。').waitFor();
   await page.locator('#review .review-controls select').selectOption('accepted_by_self');
   await page.locator('#review .review-claim .tag').filter({hasText:/^本人承認$/}).first().waitFor();
   assert.equal(await page.locator('#review .review-claim').count(),1);
  }
  await page.locator('#snapshot').selectOption({index:1});
  await page.locator('#status').filter({hasText:'過去の時点・履歴（閲覧専用）'}).waitFor();
  assert.equal(await page.locator('.review-form').count(),0);
  await page.getByRole('button',{name:'意味的接続',exact:true}).click();
  await page.getByRole('heading',{name:'意味的接続の探索・本人レビュー'}).waitFor();
  await page.locator('#links .semantic-link-card details summary').first().click();
  await page.locator('#links .semantic-link-card blockquote').first().waitFor();
  if(width===1440){
   const form=page.locator('.semantic-review-form').first();
   await form.locator('select').selectOption('accept');await form.locator('input[type=checkbox]').check();await form.getByRole('button',{name:'接続の判断を保存'}).click();
   await page.getByText('接続に対する本人の判断を保存しました。').waitFor();
   await page.locator('#link-filter').selectOption('accepted_by_self');
   await page.locator('#links .semantic-link-card .tag').filter({hasText:/^本人承認$/}).first().waitFor();
   assert.equal(await page.locator('#links .semantic-link-card').count(),1);
  }
  await page.locator('#link-snapshot').selectOption({index:1});
  await page.locator('#status').filter({hasText:'過去の接続・古い解析（閲覧専用）'}).waitFor();
  assert.equal(await page.locator('.semantic-review-form').count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  await page.close();
 }
 console.log('PIE local browser smoke passed: 390 / 768 / 1440, time controls, evidence, explicit review, historical read-only, semantic link review, no external requests.');
}finally{if(browser)await browser.close();if(app)await app.close();key.fill(0);rmSync(dir,{recursive:true,force:true})}
