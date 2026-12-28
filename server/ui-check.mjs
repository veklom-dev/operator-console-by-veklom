import { chromium } from 'playwright-core'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage()
 const errors=[]
 page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
 page.on('pageerror',e=>{console.error(e);errors.push(e.message)})
 page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
 for(const [width,height] of [[1440,940],[390,844]]){
  await page.setViewportSize({width,height})
  await page.goto('http://127.0.0.1:4000/')
  await page.waitForSelector('article canvas',{timeout:45000})
  await page.locator('article').first().getByText(/^\d+ promoted$/).waitFor({timeout:25000})
  assert.equal(await page.locator('article').count(),8)
  await page.locator('.lifecycle').getByText(/48 frame checks/).waitFor({timeout:30000})
  await page.locator('.lifecycle').getByText(/prefix tokens/).nth(1).waitFor({timeout:30000})
  await page.locator('.plant canvas').waitFor({timeout:20000})
  assert.equal(await page.locator('.specimen canvas').count(),2)
  assert.equal(await page.getByRole('button',{name:'Parallel',exact:true}).getAttribute('aria-pressed'),'true')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  console.log(width,await page.locator('.guard').innerText(),await page.locator('article').first().innerText())
  if(process.env.ARTIFACTS)await page.screenshot({path:join(process.env.ARTIFACTS,width+'.png'),fullPage:true})
  await page.getByRole('button',{name:'Control plane'}).click()
  await page.getByText('Audit & sensors',{exact:true}).click()
  await page.getByText(/blocked by Windows Code Integrity/).waitFor()
  await page.getByText('Audit & sensors',{exact:true}).click()
  await page.locator('aside button').first().click()
  await page.getByRole('button',{name:'Capsules',exact:true}).click()
  await page.getByLabel('Flip Factory flow').click()
  await page.getByLabel('Minimize Host memory').click()
  await page.getByLabel('Expand Host memory').click()
  await page.getByText('Edit layout',{exact:true}).click()
  await page.getByLabel('Clone Factory flow').click()
  assert.equal(await page.locator('article').count(),9)
  await page.getByText('Reset',{exact:true}).click()
  await page.getByText('Finish layout').click()
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
