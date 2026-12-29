import {chromium} from '@playwright/test'
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
const page=await b.newPage({viewport:{width:1250,height:980}})
page.on('pageerror',e=>console.log(e.message))
await page.route('**/src/Stage.tsx*',async route=>{
 const res=await route.fetch();let body=await res.text()
 body=body.replace("const craft = q.craft;", "const craft=q.craft; (window.monitor??=[]).push({t:Math.round(now),phase,elapsed:Math.round(elapsed),craft:+q.craft.toFixed(3),orbit:+orbit.current.toFixed(3),R:Math.round(window.orbitHeight||0),dom:document.querySelector('main').className});")
 body=body.replace('const m = motion.current;', 'const m = motion.current;if(main){window.orbitHeight=off.r;window.world={planet,m,terrain:terrain.current,input,cluster};}')
 await route.fulfill({response:res,body})
})
await page.route('**/src/Walkers.tsx*',async route=>{
 const res=await route.fetch();let body=await res.text()
 body=body.replace('if (!pilot) explorer.copy(normal);','if (!pilot) explorer.copy(normal); (window.members??=[])[pilot?1:0]=normal;')
 await route.fulfill({response:res,body})
})
await page.goto('http://localhost:5173/?user=whitsats&repo=neon-rift')
await page.locator('main.ready .launch').waitFor({timeout:30000})
await page.waitForTimeout(1200)
for(let n=0;n<(process.env.FRUIT?1:5);n++){
 await page.evaluate(()=>{window.monitor=[];document.querySelector('.launch').click()})
 await page.waitForSelector('.groundnav')
 await page.waitForTimeout(480)
 const rows=await page.evaluate(()=>{
 const list=window.monitor
 const end=list.findIndex(e=>e.phase==='walk')
 const resets=list.filter((t,i)=>t.phase==='flight'&&list[i-1]?.phase==='flight'&&t.elapsed<list[i-1].elapsed)
 return [list.length,end,resets.length,list.slice(end-2,end+1).map(r=>[r.phase,r.dom,r.elapsed,r.R,r.craft,r.orbit])]
 })
 console.log(n,JSON.stringify(rows))
 if(process.env.FRUIT){
 const report=await page.evaluate(()=>{
   const {m,planet,terrain}=window.world
   const dir=window.members[0].clone().applyQuaternion(terrain.quaternion)
   const locations=[[-.779,-.535],[.63,-.656],[-.338,-.758],[.221,-.666]]
   window.fruits=locations.map(([x,y])=>dir.clone().set(x,y,Math.sqrt(1-x*x-y*y)))
   const out=window.fruits.map(p=>[planet.userData.regions.zone(p).name,planet.userData.obstacles.some(b=>p.distanceTo(b.center)<.002)])
   const id=out.findIndex(([flavor])=>flavor!=='JavaScript')
   const p=window.fruits[id]
   const q=m.rotation.clone().setFromUnitVectors(p.clone().applyQuaternion(m.rotation),dir)
   m.rotation.premultiply(q)
   window.site=p
   return [id,...out]
 })
 console.log(report)
 await page.waitForTimeout(1600)
 console.log('distance',await page.evaluate(()=>window.members.map(n=>n.distanceTo(window.site))))
 await page.screenshot({path:'artifacts/apple-'+process.env.FRUIT+'.jpg',quality:93})
 break
 }
 await page.evaluate(()=>document.querySelector('.groundTop button').click())
 await page.waitForTimeout(700)
}
}finally{await b.close()}
