import {angle,clone,create,HZ,step,toDeg,type Match} from './core.ts'
import type {FlightStep} from './flightStep.ts'
import {trimStart} from './aero.ts'
import {comparisonStart,setTestPoint} from './e2/entry.ts'
import {FlightControls} from './controls.ts'
import type {Selection} from './catalog.ts'

type TrackPoint={x:number,z:number,course:number}
export type TurnTrace={trial:TrackPoint[],cup:TrackPoint[]}

// Fly two separate aircraft with identical stores and mouse travel. Measure
// course from the velocity vector, so yawing the nose cannot win the test.
// Let each aircraft roll out at its OWN half-turn. Lock its time and speed
// there rather than comparing a recovering jet with one still in the bend.
function pass(config:Selection,simulate:FlightStep){
  const s=(simulate.create??create)(true,92,{...config,map:'coast',physics:'realistic'})
  const a=s.p[0],controls=new FlightControls()
  setTestPoint(s,comparisonStart,simulate.trim??trimStart)
  controls.lever=1
  const point=()=>({x:a.x,z:a.z,course:Math.atan2(a.vx,-a.vz)})
  const track=[point()]
  const entryHeight=a.y,initialYaw=a.yaw
  let firstSecond='',atQuarter=''
  function reading(mark:string,speed:number,height:number){
    const dh=Math.round(height-entryHeight)
    const vertical=dh===0?'等高':(dh>0?'升':'降')+Math.abs(dh)+' 米'
    return mark+'  ·  '+Math.round(speed*3.6)+' km/h  ·  '+vertical
  }
  let arc=0,quarter=0,finish=0,exit=0,exitHeight=0
  return {
    s,track,get quarter(){return quarter},get finish(){return finish},
    advance(){
      if(finish){
        simulate(s,[{level:true,lever:1},{}])
        return
      }
      controls.pointer(a,60,0,720,1,0,false,true,1280)
      simulate(s,[controls.steer(a,false,[0,0]),{}])
      const current=point()
      arc+=angle(current.course-track[track.length-1].course)*toDeg
      track.push(current)
      if(s.tick<=HZ){
        const yaw=angle(initialYaw-a.yaw)*toDeg
        firstSecond=(s.tick===HZ?'首秒':(s.tick/HZ).toFixed(2)+' 秒')+
          '  机头 '+yaw.toFixed(1)+'°  ·  航迹 '+arc.toFixed(1)+'°'
      }
      if(!quarter&&arc>=90){
        quarter=s.tick
        atQuarter=reading('90° '+(quarter/HZ).toFixed(2)+' 秒',a.speed,a.y)
      }
      if(arc>=180){finish=s.tick;exit=a.speed;exitHeight=a.y}
    },
    line(name:string,entry:boolean,quarterHold:boolean){
      // Hold the labelled first-second reading for two more seconds so
      // it can be read at normal playback speed, including after a seek.
      if(entry&&s.tick>0&&s.tick<=3*HZ)return name+'  '+firstSecond
      const mark=finish?'出弯 '+(finish/HZ).toFixed(2)+' 秒':Math.floor(arc)+'°'
      if(!finish&&quarterHold&&quarter)return name+'  '+atQuarter
      return name+'  '+reading(mark,finish?exit:a.speed,finish?exitHeight:a.y)
    }
  }
}

export function energyTour(config:Selection,simulate:FlightStep){
  const trial=pass(config,simulate),cup=pass(config,simulate.comparison??step)
  const prior=simulate.comparison?.revision??(simulate.comparison?'E1':'首届')
  const current=simulate.revision==='E8'||simulate.revision==='E7'||simulate.revision==='E6'||simulate.revision==='E5'||simulate.revision==='E4',entry=current||simulate.revision==='E3'
  const frames:Match[]=[],comparison:string[]=[]
  // Keep the last two readings on screen while the trial jet regains speed.
  for(;;){
    frames.push(clone(trial.s))
    // Keep each 90° reading until both are visible together. No pause or
    // change to the underlying trajectory when either jet reaches the gate.
    const hold=current&&(!trial.quarter||!cup.quarter||trial.s.tick<=Math.max(trial.quarter,cup.quarter)+2*HZ)
    comparison.push(trial.line(simulate.revision??'新版',entry,hold)+'\n'+cup.line(prior,entry,hold))
    if(cup.finish&&trial.finish&&trial.s.tick>=Math.max(cup.finish,trial.finish)+5*HZ)break
    if(trial.s.tick>=24*HZ)throw Error('未完成急转对照')
    trial.advance()
    if(!cup.finish)cup.advance()
  }
  return {frames,comparison,trace:{trial:trial.track,cup:cup.track},
    chapters:[0,...(entry?[HZ]:[]),trial.quarter,trial.finish,Math.max(cup.finish,trial.finish)+HZ]}
}
