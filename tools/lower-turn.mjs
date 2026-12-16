// Mouse input, measured from the normal chase view. Use --root=... to run
// exactly these gestures against the source tree of a trusted older build.
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const root=import.meta.main&&process.argv.find(a=>a.startsWith('--root='))?.slice(7)
const load=file=>import(root?pathToFileURL(resolve(root,file)).href:new URL('../'+file,import.meta.url).href)
const [{create,step,angle,toDeg,HZ},{FlightControls},{trimStart},{steeringCue}]=await Promise.all(
  ['src/core.ts','src/controls.ts','src/aero.ts','src/steering.ts'].map(load))
const round=x=>+x.toFixed(3)

// Sample the same stroke at different rates. A little wobble can be added
// between the endpoints without changing the total mouse displacement.
function stroke(c,a,i,length,dx,dy,interval,wobble,ease){
  if(i<0||i>=length||i%interval)return
  const next=Math.min(length,i+interval)
  const progress=t=>t-ease*Math.sin(2*Math.PI*t)/(2*Math.PI)
  const offset=t=>!t||t===length?0:Math.sin((t-interval)*2.4+.05)
  const f=progress(next/length)-progress(i/length)
  const jitter=wobble*(offset(next)-offset(i))
  c.pointer(a,dx*f+jitter,dy*f-.7*jitter,720,1,0,false,true,1280)
}

// entry is measured immediately BEFORE the second stroke. Signed bank is
// unwrapped step by step so +179 to -179 is two degrees of continued roll.
// Both directions use the same convention: positive is the initial roll.
export function lowerTurn({jet='falcon',speed=185,side=1,x=160,y=x*Math.sqrt(3),first=9,
  lag=0,second=9,swipe='clock',dx,dy=0,interval=1,wobble=0,ease=0,altitude=2450,lever=0}={}){
  const s=create(true,0,{physics:'realistic',map:'coast',blue:{jet}})
  const a=s.p[0],c=new FlightControls()
  a.y=altitude;a.speed=speed;c.lever=a.lever=a.throttle=lever
  trimStart(a)
  const cue=()=>steeringCue(a,1280,720,0,false,{x:0,y:0},c.cursor)
  const pitch=a.pitch
  let roll=0,entry=0,rate=0,peak=0,back=0,travel=0,through=null,roll20=0,guarded=false
  let closest=Infinity,rebound=0,down=0,lift=0,settle=0,px=0,late=0
  let firstGap=0,exitFraction=0,turning=false
  for(let i=-lag;i<5*HZ;i++){
    if(i===0&&lag){
      entry=peak=roll
      rate=side*a.rollVelocity*toDeg
      const p=cue()
      // Either aim at seven o'clock from the CURRENT nose, or move the
      // same fixed distance on every build, regardless of nose movement.
      dx??=swipe==='clock'?-(side*p.x+p.y/Math.sqrt(3)):-2*x
    }
    if(i+lag<first)stroke(c,a,i+lag,first,side*x,y,interval,wobble,ease)
    else if(lag)stroke(c,a,i,second,side*dx,dy,interval,wobble,ease)
    const bank=a.bank
    step(s,[c.steer(a,false,[0,0]),{}])
    if(a.lowAssist||a.returnTurn||a.returnDive||a.respawned)guarded=true
    const delta=side*angle(bank-a.bank)*toDeg
    roll+=delta
    if(i<0)continue
    travel+=Math.abs(delta)
    if(i>=4*HZ)late+=Math.abs(delta)
    if(i===19)roll20=roll-entry
    peak=Math.max(peak,roll)
    if(through===null){
      if(roll>=180)through=i+1
      else back=Math.max(back,peak-roll)
    }
    if(i<(lag?second:first)-1)continue
    const p=cue()
    px=Math.hypot(p.x,p.y)
    if(i===first-1)firstGap=px
    if(roll>=70)turning=true
    else if(turning&&!exitFraction&&firstGap)exitFraction=px/firstGap
    closest=Math.min(closest,px)
    rebound=Math.max(rebound,px-closest)
    const drop=(pitch-a.pitch)*toDeg
    down=Math.max(down,drop)
    lift=Math.max(lift,down-drop)
    if(px>4)settle=i+1
  }
  return {jet,speed,side,x,first,lag,second,swipe,guarded,entry:round(entry),rate:round(rate),
    roll20:round(roll20),through,back:lag?round(back):null,peak:round(peak),travel:round(travel),late:round(late),
    lift:round(lift),rebound:round(rebound),settle4px:settle===5*HZ?null:round(settle/HZ),endPx:round(px),
    exit70:turning?round(exitFraction):null}
}

// Full throttle, mirror both directions and keep the ground protection
// out of the timed segment. A second run starts at the normal coast altitude.
function diagonals(){
  const rows=[]
  for(const side of [-1,1])for(const speed of [135,185,250,278,320])
    for(const x of [85,100,125,145,165])for(const ratio of [1.5,Math.sqrt(3),2,2.35])
      for(const first of [1,9,24])rows.push(lowerTurn({side,speed,x,y:ratio*x,first,lever:1}))
  return {full:summarize(rows),early:rows.filter(r=>r.exit70===null||r.exit70>.2).length,
    coast:[185,278].map(speed=>lowerTurn({speed,x:85,altitude:820,lever:1}))}
}

const speeds=[135,185,250,320]
function summarize(rows){
  const stat=k=>{
    const xs=rows.map(r=>r[k]).filter(Number.isFinite).sort((a,b)=>a-b)
    return {mean:round(xs.reduce((a,b)=>a+b,0)/xs.length),p95:xs[Math.floor(xs.length*.95)],max:xs.at(-1)}
  }
  const count=f=>rows.filter(f).length
  const common={n:rows.length,protected:count(r=>r.guarded),miss:count(r=>r.settle4px===null),
    rebound5:count(r=>r.rebound>5),rebound:stat('rebound'),lift:stat('lift'),settle:stat('settle4px')}
  if(!rows[0].lag)return common
  return {...common,through:count(r=>r.through!==null),back5:count(r=>r.back>5),back:stat('back'),
    travel:stat('travel'),late:stat('late')}
}
function review(stress){
  const direct=[],cross=[],fleet=[]
  for(const side of [-1,1]){
    if(stress){
      for(const x of [105,135,160,185])for(const speed of speeds)for(const lag of [22,36,51])
      for(const first of [9,20])for(const second of [9,19,30])for(const interval of [1,2,4])
      for(const wobble of [0,2])cross.push(lowerTurn({side,speed,x,lag,first,second,interval,wobble,ease:.65}))
      continue
    }
    for(const x of [55,70,88,102,118,135,145,155,170,188])for(const speed of [128,150,185,220,270,320])
    for(const first of [1,9,24])direct.push(lowerTurn({side,speed,x,first}))
    for(const speed of speeds)for(const x of [110,145,180])for(const first of [1,9])
    for(const lag of [16,28,40,52])for(const second of [1,9,24])for(const swipe of ['clock','fixed'])
      cross.push(lowerTurn({side,speed,x,first,lag,second,swipe}))
    for(const jet of ['falcon','wisp','volt','orca','raven'])for(const speed of speeds)
    for(const x of [120,160,185])for(const lag of [20,40,50])for(const second of [1,9,24])
      fleet.push(lowerTurn({jet,side,speed,x,lag,second}))
  }
  if(stress)return {uneven:summarize(cross)}
  return {five:lowerTurn(),fiveToSeven:lowerTurn({lag:40}),direct:summarize(direct),
    sweep:summarize(cross),fleet:summarize(fleet)}
}
if(import.meta.main)console.log(JSON.stringify(process.argv.includes('--diagonal')?diagonals():review(process.argv.includes('--stress')),null,2))
