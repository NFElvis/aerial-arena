// Live, stepped browser sorties. Only key and pointer events are sent to
// the game page. No overrides, camera jumps, enemy edits or replay injection.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {mkdir,writeFile} from 'node:fs/promises'
const output=process.env.RAID_SHOTS??'.cache/seat4'
const three=process.env.RAID_TEAM==='3',pair=process.env.RAID_TEAM==='2'
await mkdir(output,{recursive:true})
const browser=await createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright').chromium.launch({
  executablePath:process.env.CHROME,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio','--no-first-run','--disable-background-networking']})
const errors=[],results=[]
try{
  const p=await browser.newPage({viewport:{width:1280,height:720}})
  p.setDefaultTimeout(80000)
  p.on('pageerror',e=>{console.log('page',e.message.slice(0,180));errors.push(e.message)})
  p.on('console',m=>{if(m.type()==='error'){console.log('gl',m.text().slice(0,170));errors.push(m.text().slice(0,200))}})
  const html=pathToFileURL(resolve(process.env.RAID_HTML??'dist/raid-r4/index.html')).href
  const ids=process.argv.slice(2).map(Number)
  const click=async id=>p.locator('#'+id).evaluate(b=>b.click())
  const captured=new Set()
  async function shot(name){
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
    await p.screenshot({path:output+'/'+name+'.jpg',quality:94,animations:'disabled'})
    captured.add(name)
  }
  await p.goto(html+'?test=1&stepped=1&silent=1')
  await p.waitForFunction(()=>!!window.raidTest)
  await click('dossier');await click('done')
  await p.locator('#shapes button').nth(1).evaluate(b=>b.click());await shot('fold')
  await p.locator('#shapes button').nth(2).evaluate(b=>b.click());await shot('open')
  await p.locator('#shapes button').nth(3).evaluate(b=>b.click());await shot('sweep')
  await p.locator('#shapes button').first().evaluate(b=>b.click())
  for(const [n,seed] of (ids.length?ids:[7100,7102,7107]).entries()){
    await p.evaluate(seed=>{const b=document.getElementById('seed');b.value=String(seed);b.dispatchEvent(new Event('change'))},seed)
    await click(three?'size':pair||!process.env.RAID_TEAM&&n%3===2?'pair':'solo')
    await click('pilot')
    await p.evaluate(({n,three,pair})=>{
      const canvas=document.querySelector('#scene')
      const k=(code,v)=>window.dispatchEvent(new KeyboardEvent(v?'keydown':'keyup',{code,bubbles:true}))
      const tap=code=>{k(code,true);k(code,false)}
      const left=v=>canvas.dispatchEvent(new MouseEvent(v?'mousedown':'mouseup',{button:0,bubbles:true}))
      const move=(dx,dy)=>canvas.dispatchEvent(new MouseEvent('mousemove',{movementX:Math.round(dx),movementY:Math.round(dy),bubbles:true}))
      const clamp=(v,b)=>Math.max(-b,Math.min(v,b))
      const d={events:[],shots:0,moves:0,active:0,closest:1e9,stages:[],keys:new Set(),gun:false}
      d.runs=[];d.optic=false
      window.route=d
      function hold(code,value){
        if(value!==d.keys.has(code)){k(code,value);if(value)d.keys.add(code);else d.keys.delete(code)}
      }
      if(three||pair||n%3===2)tap(n%2?'Digit2':'Digit3')
      if(n%3!==1)canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:-560,bubbles:true}))
      window.simulate=(taken)=>{
        const q=raidTest,s=q.state
        for(let i=0;i<s.config.limit+200&&!s.winner;i++){
          const a=s.p[1],b=s.p[0],t=s.tick
          const range=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
          if(a.life&&q.flow.control===1){
            d.active=t;d.closest=Math.min(d.closest,range)
            if(t%6===0){
              const look=q.sight
              const cursor=look.cursor
              const lead=range<1030?range/1420:0
              const x=b.x-a.x+b.vx*lead,z=b.z-a.z+b.vz*lead,y=b.y-a.y+b.vy*lead
              const yaw=Math.atan2(-x,-z),pitch=Math.atan2(y,Math.hypot(x,z))
              const r=b.arsenal?.target===1?b.arsenal:null
              let ax=0,ay=0
              if(['R7','R8','R9'].includes(s.config.rules)){
                if(r?.kind==='lance'&&r.age>=r.charge-39&&r.age<r.charge+8){
                  ax=(n%2?-1:1)*[.43,.79,.59,.32][n%4];ay=a.y<450?.45:.19
                }
              }else if(r?.kind==='lance'&&r.age>r.charge-55&&n%3!==1){ax=n<4?.66:1.08;ay=n<4?.35:.84}
              const threat=s.projectiles.some(v=>v.special==='fence'&&v.target===1)
              if(['R6','R7','R8','R9'].includes(s.config.rules)){
                const clear=r?.kind==='fence'&&r.age>=30||threat
                if(clear){ax=-.68;ay=.31}
              }else if(threat){ay=.49;ax=-.48}
              const aimY=look.visible?pitch:Math.max(.03,a.pitch)
              const aimX=look.visible?yaw:a.yaw
              const dx=(cursor.active?cursor.yaw:a.yaw)-aimX+ax
              const u=clamp(Math.atan2(Math.sin(dx),Math.cos(dx)),1.3)*Math.max(.54,Math.cos(a.pitch))*514
              const v=clamp((cursor.active?cursor.pitch:a.pitch)-(a.y<275?Math.max(.3,aimY):aimY+ay),.85)*514
              const c=Math.cos(a.horizon),l=Math.sin(a.horizon)
              move(clamp(u*c-v*l,129),clamp(u*l+v*c,100));d.moves++
              const firing=look.visible&&range<1250&&Math.cos(a.yaw-yaw)>.92&&Math.abs(a.pitch-pitch)<.3
              if(d.gun!==firing){left(firing);d.gun=firing}
              if(look.visible&&a.lock>=36&&range<2450&&!a.recycle&&t>405)tap('Space')
              if(a.ammo<4&&!a.reload)tap('KeyR')
              hold('ShiftLeft',a.speed<163&&a.boost>16)
              if(!a.flareCD&&s.projectiles.some(q=>q.kind==='chaser'&&q.target===1&&!q.passed&&Math.hypot(a.x-q.x,a.y-q.y,a.z-q.z)<690))tap('KeyG')
            }
          }
          q.step(1)
          d.shots=a.shots
          for(const e of s.events)if(!['hit','switch','flare'].includes(e.type))d.events.push([e.tick,e.type,e.detail,e.target])
          const shot=name=>{
            if(taken.includes(name)||q.flow.control!==1||s.winner||q.flow.cam.mode!=='chase')return
            return {name,tick:s.tick,seed:s.config.seed,range:Math.round(range),stage:s.phase?.index+1}
          }
          let item
          if(b.stage&&!d.stages.includes(b.stage))d.stages.push(b.stage)
          if(b.stage===1&&range<345&&q.sight?.visible)item=shot('merge')
          if(b.stage===2&&b.sweep>.33&&b.sweep<.48&&q.sight?.visible)item=shot('transform')
          if(b.stage===3&&b.sweep>.84&&b.sweep<.97&&q.sight?.visible)item=shot('last')
          if(b.tactics?.mode&&b.stage===2&&range<780&&t-b.tactics.since>33&&q.sight?.visible)item=shot('fight')
          const a1=b.arsenal
          if(['R6','R7','R8','R9'].includes(s.config.rules)){
            if(q.flow.cam.optic)d.optic=true
            if(b.stage===1&&['ashOpen','vetOpen'].includes(s.radio?.cue)&&t===65)item=shot('ace')
            if(a1?.kind==='fence'&&a1.age===6&&a1.target===1)item=shot('fixed-'+s.config.seed)
            if(s.projectiles.some(q=>q.special==='fence'&&q.target===1&&q.pop-s.tick===(['R8','R9'].includes(s.config.rules)?73:103)))item=shot('evade-'+s.config.seed)
            if(s.contacts.some(q=>q.special==='fence'&&q.target===1&&q.power))d.burstHits=(d.burstHits??0)+1
          }
          if((s.config.rules==='R5'||['R6','R7','R8','R9'].includes(s.config.rules))&&q.flow.control===1){
            d.optic||=!!q.flow.cam.optic
            if(b.run?.leg&&d.runs.at(-1)?.[1]!==b.run.leg)d.runs.push([t,b.run.leg])
            const angle=Math.acos(Math.min(1,Math.max(-1,((a.x-b.x)*Math.sin(a.yaw)*Math.cos(a.pitch)+(a.z-b.z)*Math.cos(a.yaw)*Math.cos(a.pitch)+(b.y-a.y)*Math.sin(a.pitch))/Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z))))
            if(angle<.42&&q.sight?.visible){
              if(b.run?.leg==='extend'&&range<850&&t-b.run.since>95)item=shot('outbound')
              if(b.run?.leg==='reverse'&&t-b.run.since>138&&range>900)item=shot('turnback')
              if(b.run?.leg==='pass'&&range<250)item=shot('cross-'+s.config.seed)
              if(a1?.kind==='lance'&&a1.age===a1.charge-8)item=shot('rail-'+s.config.seed)
            }
          }
          if(a1?.kind==='lance'&&a1.target===1&&a1.age===a1.charge-25)item=shot('warning-'+s.config.seed)
          if(a1?.kind==='salvo'&&a1.age===a1.charge+32)item=shot('salvo')
          if(s.projectiles.some(e=>e.special==='fence'&&e.target===1&&e.pop-s.tick===49))item=shot('fence')
          if(s.projectiles.some(e=>e.special==='lance'&&e.target===1&&Math.hypot(a.x-e.x,a.y-e.y,a.z-e.z)<130))d.past=t
          if(s.contacts.some(q=>q.special==='lance'&&q.target===1))d.direct=t
          if(t-d.past===6)item=shot('wave-'+s.config.seed)
          if(s.config.rules==='R5'&&t-d.past===15)item=shot('cone-'+s.config.seed)
          if(t-d.past===22)item=shot('trail-'+s.config.seed)
          if(Math.abs((d.direct??-999)-d.past)>4){
            if(t-d.past===10)item=shot('slip-'+s.config.seed)
            if(t-d.past===35)item=shot('dodge-'+s.config.seed)
          }
          if(b.vent===90&&q.sight?.visible)item=shot('cooling')
          if(['R7','R8','R9'].includes(s.config.rules)){
            if(b.vent&&q.sight?.visible&&s.contacts.some(h=>h.owner===1&&h.target===0&&h.power&&['engine','hull'].includes(h.part))){
              d.returnHit=(d.returnHit??0)+1
              item=shot('reply-'+s.config.seed)
            }
            if(s.events.some(e=>e.weapon==='lance'&&e.target===1&&e.type==='launch'))d.rails=(d.rails??0)+1
          }
          if(s.contacts.some(q=>q.airburst)&&q.sight?.visible)item=shot('burst-'+s.config.seed)
          if(item)return item
        }
        left(false)
        for(const code of d.keys)k(code,false)
        return {done:true,record:q.record(),report:{...d,keys:undefined,seed:s.config.seed,winner:s.winner,tick:s.tick}}
      }
    },{n,three,pair})
    for(let seq=0;seq<25;seq++){
      const data=await p.evaluate(t=>window.simulate(t),[...captured])
      if(data.done){
        assert.ok(data.report.winner&&data.report.moves>0)
        assert.equal(data.record.format,'AA-'+data.record.config.rules)
        if(['R5','R6','R7','R8','R9'].includes(data.record.config.rules))assert.equal(data.report.optic,false)
        await writeFile(output+'/'+seed+'.raid.json',JSON.stringify(data.record))
        results.push(data.report);console.log(seed,data.report.winner,data.report.tick,data.report.active,data.report.stages,data.report.shots)
        break
      }
      console.log('驾驶',JSON.stringify(data))
      await shot(data.name)
    }
    await p.waitForFunction(()=>raidTest.flow.dialog==='result')
    if(!n)await shot('result')
    await click('leave')
    assert.equal(await p.evaluate(()=>document.pointerLockElement),null)
  }
  await writeFile(output+'/results.json',JSON.stringify(results,null,2))
  await p.setViewportSize({width:412,height:890});await shot('phone')
  assert.equal(results.length,ids.length||3)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
