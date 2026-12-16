// Run one flight model with either current or archived input policies.
// Every pairing is flown from both seats. No renderer or audio required.
import {pathToFileURL} from 'node:url'
import {angle,bot,create,sense,skyDist,step,BRAIN,HZ,LIMIT} from '../src/core.ts'
import {arenaIds} from '../src/catalog.ts'

const levels={r:'rookie',h:'hunter',a:'ace'}
const seconds=BRAIN/HZ
export function review(map,seed,pair,swap,first=bot,second=bot,full=false,kits=[{},{}]){
  const s=create(false,seed,{map,physics:'realistic',blue:kits[swap],red:kits[1-swap]})
  const inputs=[first,second],seat=[swap,1-swap]
  const previous=[0,0],arc=[0,0],history=[]
  let controls,last=0,circle=false,closest=0,close=0,far=0,quiet=0,collide=0
  const speed=[0,0],slow=[0,0],flick=[0,0],old=[0,0],edge=[0,0]
  const roll=[0,0],stalled=[0,0],loaded=[0,0],flaps=[0,0]
  const banked=[0,0],vertical=[0,0],reversals=[0,0],chatter=[0,0],starved=[0,0]
  const lastBank=[0,0],lastSide=[0,0],lastFlip=[-1000,-1000]
  const rollShake=[0,0],lastRoll=[0,0],rollSwap=[-1000,-1000]
  let firstTouch=null,firstLoss=null,orbitWindows=0,closeSince=0,closeLull=0
  while(s.winner===null){
    if(s.tick%BRAIN===0){
      const obs=[sense(s,0),sense(s,1)]
      controls=seat.map((index,i)=>{
        const o=obs[i],a=o.self,c=inputs[index](o,levels[pair[index]])
        if(full&&index===1){c.thrust=1;c.lever=1}
        const heading=Math.atan2(a.vx,-a.vz)
        if(s.tick)arc[i]+=angle(heading-previous[i])
        previous[i]=heading
        speed[index]+=a.speed*3.6
        roll[index]+=Math.abs(a.rollVelocity)*180/Math.PI
        if(a.stalled)stalled[index]++
        if(a.normalG>4)loaded[index]++
        if(a.flapPosition>.1)flaps[index]++
        if(Math.abs(a.rollVelocity)>.55){
          if(lastRoll[index]*a.rollVelocity<0){
            if(s.tick-rollSwap[index]<=.4*HZ)rollShake[index]++
            rollSwap[index]=s.tick
          }
          lastRoll[index]=Math.sign(a.rollVelocity)
        }
        if(a.speed<95)starved[index]++
        if(Math.abs(a.vy)>24)vertical[index]++
        if(Math.abs(a.bank)>1.04)banked[index]++
        // One roll from bank to opposite bank counts once. A pair of
        // contrary stick commands inside 0.5 s is a different event.
        const bank=-Math.sin(a.bank)
        if(Math.abs(bank)>.64){
          if(lastBank[index]*bank<0)reversals[index]++
          lastBank[index]=Math.sign(bank)
        }
        if(Math.abs(c.right)>.66){
          if(lastSide[index]*c.right<0){
            if(s.tick-lastFlip[index]<=HZ*.5)chatter[index]++
            lastFlip[index]=s.tick
          }
          lastSide[index]=Math.sign(c.right)
        }
        if(a.speed<132)slow[index]++
        if(a.returnTurn||a.returnDive)edge[index]++
        if(c.right*old[i]<-.36)flick[index]++
        old[i]=c.right
        return c
      })
      // The referee can measure both paths even when neither pilot can.
      const distance=skyDist(...s.p),near=distance<2200
      // A parallel weave may never complete a circle. Track uninterrupted
      // time within 800 m without progress as a separate diagnostic.
      if(distance>800)closeSince=s.tick+BRAIN
      else closeLull=Math.max(closeLull,s.tick-Math.max(last,closeSince))
      if(s.tick>=15*HZ){
        if(near)close++
        if(distance>3500)far++
        closest++
      }
      const pos=s.tick/BRAIN%(25/seconds),past=history[pos]
      if(past&&near&&past.near&&s.tick-last>=25*HZ){
        const x=arc[0]-past.x,y=arc[1]-past.y
        if(x*y>0&&Math.min(Math.abs(x),Math.abs(y))>=2*Math.PI){circle=true;orbitWindows++}
      }
      history[pos]={near,x:arc[0],y:arc[1]}
    }
    const hp=s.p[0].life+s.p[1].life
    step(s,controls)
    if(s.collision?.tick===s.tick){collide++;firstTouch??=s.tick}
    if(s.p[0].life+s.p[1].life!==hp){
      firstLoss??=s.tick
      quiet=Math.max(quiet,s.tick-last)
      last=s.tick
    }
  }
  return {map,seed,pair,swap,win:s.winner===2?2:seat[s.winner],ticks:s.tick,timeout:s.tick===LIMIT,
    gap:Math.max(quiet,s.tick-last)/HZ,endGap:(s.tick-last)/HZ,closeLull:closeLull/HZ,circle,collide,
    crash:seat.map(i=>s.p[i].crashed),hp:seat.map(i=>s.p[i].life),
    speed,slow,flick,edge,close,far,closest,firstTouch,firstLoss,orbitWindows,roll,stalled,loaded,flaps,
    banked,vertical,reversals,chatter,rollShake,starved,jets:seat.map(i=>s.p[i].jet),reason:s.reason}
}

export function summary(rows){
  const total=f=>rows.reduce((n,row)=>n+Number(f(row)),0)
  const n=rows.length,decisions=total(r=>Math.ceil(r.ticks/BRAIN)),samples=total(r=>r.closest)
  const fmt=x=>+x.toFixed(1)
  const both=(key,divide)=>[0,1].map(i=>fmt(total(r=>r[key][i])/divide))
  return {n,win:total(r=>r.win===0),loss:total(r=>r.win===1),draw:total(r=>r.win===2),
    sec:fmt(total(r=>r.ticks)/HZ/n),time:total(r=>r.timeout),quiet:total(r=>r.endGap>=60),
    lull45:total(r=>r.gap>=45),orbit:total(r=>r.circle),under30:total(r=>r.ticks<30*HZ),
    crash:both('crash',1),touch:total(r=>r.collide>0),near:fmt(100*total(r=>r.close)/samples),
    far:fmt(100*total(r=>r.far)/samples),kmh:both('speed',decisions),low:both('slow',decisions/100),
    flick:both('flick',decisions*seconds/60),edge:both('edge',decisions/100)}
}

export function group(rows){
  return Object.fromEntries(Object.entries(Object.groupBy(rows,r=>r.pair)).map(([pair,rs])=>[pair,summary(rs)]))
}

if(import.meta.main){
  const opt=(key,otherwise)=>process.argv.find(s=>s.startsWith('--'+key+'='))?.split('=')[1]??otherwise
  const run=opt('run','current'),full=process.argv.includes('--full')
  if(!['current','old','compare'].includes(run))throw Error('Unknown run')
  const reference=run==='current'?bot:(await import(pathToFileURL(opt('ref','.cache/ref222/src/core.ts')).href)).bot
  const maps=opt('maps',arenaIds.join(',')).split(',')
  const seeds=opt('seeds','0,1,2,3,4').split(',').map(Number)
  const pairs=opt('pairs',full?'rh,hh,ah':'hr,ar,ah').split(',')
  if(maps.some(m=>!arenaIds.includes(m))||seeds.some(s=>!Number.isSafeInteger(s))||
     pairs.some(p=>!(/^[rha]{2}$/).test(p)))throw Error('Invalid match')
  const rows=[]
  for(const seed of seeds)for(const map of maps)for(const pair of pairs)for(const swap of [0,1]){
    // Swapping identical pilots without a control intervention only
    // duplicates the very same game, including the seat-specific styles.
    if(swap&&pair[0]===pair[1]&&run!=='compare'&&!full)continue
    rows.push(review(map,seed,pair,swap,run==='old'?reference:bot,reference,full))
  }
  console.log(JSON.stringify(process.argv.includes('--raw')?rows:group(rows)))
}
