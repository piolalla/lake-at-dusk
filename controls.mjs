import {chromium} from 'playwright-core'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--enable-unsafe-swiftshader']})
try{
const page=await browser.newPage()
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
await page.evaluate(()=>{window.requestAnimationFrame=f=>window.step=f})
// Keep simulation and DOM updates but omit GPU draws for deterministic input tests.
const raw=readFileSync('dist/index.html','utf8')
const camera=raw.match(/(\w+)\.rotation\.set\(\w+,\w+,0,"YXZ"\)/)?.[1]
assert(camera)
const html=raw.replace(/\w+\(\),requestAnimationFrame\((\w+)\)\}\w+\.onLoad=/,'window.camera='+camera+',requestAnimationFrame($1)}'+raw.match(/\}(\w+)\.onLoad=\(\)=>\{[^}]*dataset\.ready/)[1]+'.onLoad=')
assert(html.includes('window.camera='))
await page.setContent(html)
await page.waitForSelector('canvas[data-ready]',{state:'attached'})
assert.equal(await page.title(),'Lake at Dusk')
assert.equal(await page.locator('html').getAttribute('lang'),'en')
const overlay=await page.locator('main').textContent()
assert.doesNotMatch(overlay,/[\u3400-\u9fff]/u)
assert.equal(await page.locator('header').textContent().then(t=>t.trim()),'')
assert.deepEqual(await page.locator('nav button').evaluateAll(items=>items.map(i=>i.title)),['Ambient sound','Controls','Fullscreen'])
await page.locator('#help').evaluate(el=>el.click())
assert.equal(await page.locator('article').isVisible(),true)
await page.keyboard.press('h')
assert.equal(await page.locator('main').getAttribute('class'),'hide')
await page.keyboard.press('h')
const results=await page.evaluate(()=>{
 let t=performance.now()
 function run(frames,...codes){
 for(const code of codes)window.dispatchEvent(new KeyboardEvent('keydown',{code}))
 for(let i=0;i<frames;i++)window.step(t+=50)
 for(const code of codes)window.dispatchEvent(new KeyboardEvent('keyup',{code}))
 return [document.querySelector('label').textContent,...window.camera.position.toArray()]
 }
 return [run(150,'KeyF'),run(60,'KeyW'),run(1,'KeyF'),run(80,'ShiftLeft','Space'),run(1,'KeyR'),run(1,'Digit2'),run(1,'Digit3'),run(1,'Digit4'),run(1,'Digit1')]
})
console.log(results)
assert.equal(results[0][0],'Walking')
assert(results[1][3]<results[0][3]-8)
assert.equal(results[2][0],'Flying')
assert(results[3][2]>190)
assert.deepEqual(results[4],['Flying',0,8,160])
assert.equal(results[5][0],'Walking')
assert.equal(results[5][3],-12.2)
assert.equal(results[6][3],-20.32)
assert.equal(results[7][2],195)
assert.deepEqual(results[8],results[4])
assert.deepEqual(errors,[])
}finally{await browser.close()}
