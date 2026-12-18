import type {Slot} from './core.ts'
import type {ViewAngles} from './chase.ts'
import {HZ,LIMIT} from './contestRules.ts'
import type {Sortie} from './sortie.ts'
import {ties,type Cup,type Flight} from './tournament.ts'

export type Moment={tick:number,focus:Slot,view:string,pose?:ViewAngles,wide?:boolean,directed?:boolean,tail?:number,review?:boolean,full?:boolean}
export type Spotlight=Moment&{tag:string,detail:string,weight:number}

// Use the actual 1 Hz judge checkpoints. Never infer a comeback from a
// close score alone, or present a program crash as a spectacular attack.
export function spotlight(record:Sortie):Spotlight|undefined{
  const {decision:{score:r,failures,lastDamage},checkpoints}=record
  if(failures.length||r.tick<3*HZ||!lastDamage)return
  const winner=r.winner,focus=winner===1?1:0,other=1-focus
  const ending=r.tick-lastDamage<=4*HZ?r.tick:lastDamage
  let window=6,weight=1,tag='最后交锋',detail=r.reason
  if(winner!==2){
    let deficit=0
    for(const frame of checkpoints)deficit=Math.max(deficit,frame.p[other].life-frame.p[focus].life)
    const life=r.life[focus],gap=life-r.life[other]
    if(deficit>=20){
      weight=180+deficit;window=10;tag='逆转取胜';detail='一度落后 '+deficit+' 点机况'
    }else if(life>0&&life<=20){
      weight=175-life;window=8;tag='绝境险胜';detail='胜方只剩 '+life+'% 机况'
    }else if(r.tick>LIMIT){
      weight=130;window=9;tag='加时决战';detail='鏖战 '+Math.floor(r.tick/HZ)+' 秒'
    }else if(gap>0&&gap<=10){
      weight=115-gap;tag='毫厘之间';detail='最终仅差 '+gap+' 点机况'
    }else if(r.verdict==='elimination'){
      weight=45+Math.max(0,45-Math.floor(r.tick/HZ));tag=r.tick<=25*HZ?'速战速决':'制胜一刻'
      detail=Math.floor(r.tick/HZ)+' 秒结束战斗'
    }
  }
  const tick=Math.max(0,ending-window*HZ)
  const before=checkpoints[Math.floor(tick/HZ)].p[focus]
  const after=checkpoints.at(-1)!.p[focus]
  const view=after.rocketHits>before.rocketHits?'trail':'pair'
  return {tick,focus,view,tag,detail,weight}
}
export function highlightAt(g:Flight):Moment{
  if(g.pick)return g.pick
  const {score,lastDamage}=g.decision!
  const decisive=score.tick-lastDamage<=HZ*4||!lastDamage?score.tick:lastDamage
  return {tick:Math.max(0,decisive-6*HZ),focus:score.winner===1?1:0,view:'pair'}
}
export function topMoments(cup:Cup){
  // At most one clip from each pairing. Keep all remaining replays in the schedule.
  return ties(cup).flatMap(t=>{
    const game=t.games.filter(g=>g.pick).sort((a,b)=>b.pick!.weight-a.pick!.weight)[0]
    return game?[{tie:t,game,point:game.pick!}]:[]
  }).sort((a,b)=>b.point.weight-a.point.weight).slice(0,3)
}
