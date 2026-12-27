import {angle,clone,create,HZ,step,toDeg,type Match} from './core.ts'
import {trimStart} from './aero.ts'
import {FlightControls} from './controls.ts'
import type {Selection} from './catalog.ts'

type TrackPoint={x:number,z:number,course:number}
export type TurnTrace={trial:TrackPoint[],cup:TrackPoint[]}

// Fly two separate aircraft with identical stores and mouse travel. Measure
// course from the velocity vector, so yawing the nose cannot win the test.
// Let each aircraft roll out at its OWN half-turn. Lock its time and speed
// there rather than comparing a recovering jet with one still in the bend.
function pass(config:Selection,simulate:typeof step){
  const s=create(true,92,{...config,map:'coast',physics:'realistic'})
  const a=s.p[0],controls=new FlightControls()
  Object.assign(a,{x:0,y:1500,z:1370,yaw:0,speed:916/3.6,throttle:1,lever:1})
  trimStart(a)
  controls.lever=1
  const point=()=>({x:a.x,z:a.z,course:Math.atan2(a.vx,-a.vz)})
  const track=[point()]
  let arc=0,quarter=0,finish=0,exit=0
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
      if(!quarter&&arc>=90)quarter=s.tick
      if(arc>=180){finish=s.tick;exit=a.speed}
    },
    line(name:string){
      const mark=finish?'出弯 '+(finish/HZ).toFixed(2)+' 秒':Math.floor(arc)+'°'
      return name+'  '+mark+'  ·  '+Math.round((finish?exit:a.speed)*3.6)+' km/h'
    }
  }
}

export function energyTour(config:Selection,simulate:typeof step){
  const trial=pass(config,simulate),cup=pass(config,step)
  const frames:Match[]=[],comparison:string[]=[]
  // Keep the last two readings on screen while the trial jet regains speed.
  for(;;){
    frames.push(clone(trial.s))
    comparison.push(trial.line('新版')+'\n'+cup.line('首届'))
    if(cup.finish&&trial.finish&&trial.s.tick>=Math.max(cup.finish,trial.finish)+5*HZ)break
    if(trial.s.tick>=24*HZ)throw Error('未完成急转对照')
    trial.advance()
    if(!cup.finish)cup.advance()
  }
  return {frames,comparison,trace:{trial:trial.track,cup:cup.track},
    chapters:[0,trial.quarter,trial.finish,Math.max(cup.finish,trial.finish)+HZ]}
}
