import {chromium} from 'playwright-core'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--enable-unsafe-swiftshader']})
const [view='1',name='view',width='1024',mode='clear']=process.argv.slice(2)
try{
 const p=await b.newPage({viewport:{width:+width,height:Math.round(width*9/16)}})
 let failed=false
 p.on('pageerror',e=>{failed=true;console.error(e.message)})
 p.on('console',m=>{if(m.type()==='error')failed=true;console.log(m.text().slice(0,900))})
 await p.evaluate(id=>{location.hash=id;window.requestAnimationFrame=f=>window.frame=f},view)
 const src=readFileSync('dist/index.html','utf8')
 await p.setContent(src,{timeout:150000})
 await p.waitForSelector('canvas[data-ready]',{state:'attached',timeout:150000})
 if(mode==='clear')await p.addStyleTag({content:'main{display:none}'})
 console.log('Frame ready',Date.now())
 await p.screenshot({path:join(tmpdir(),name+'.jpg'),quality:94,timeout:180000})
 if(failed)process.exitCode=1
}finally{await b.close()}
