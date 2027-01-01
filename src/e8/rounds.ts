import type {Plane} from '../core.ts'
import type {Gun} from '../catalog.ts'
import {travel} from '../projectiles.ts'
import {classicSpread,heavyStride,isE8} from './weapons.ts'

// Keep the round, sight and pilot on the same in-game distance per tick.
export function strideOf(a:Plane,gun:Gun){
  // R15 arena shells inherit velocity after separation. Restore the
  // heavy cannon's 1290 m/s relative muzzle speed in ordinary combat.
  if(gun==='heavy'&&'battle15' in a&&a.battle15)return heavyStride+2.5
  return gun==='heavy'&&isE8(a)?heavyStride:travel[gun]
}

// Let the mount settle gradually between bursts. This is a value in the
// aircraft snapshot, never a render clock or a shared random sequence.
type Cannon=Plane&{lastClassic?:number,classicRun?:number}
export function residualRun(a:Cannon,tick:number){
  if(a.shots===(a.podShots??0))return 0
  const gap=tick-(a.lastClassic??tick)
  return Math.max(0,(a.classicRun??0)-Math.max(0,gap-4)*.75)
}
export function spreadOnShot(a:Cannon,tick:number,index:number){
  const old=index===0?0:residualRun(a,tick)
  a.classicRun=Math.min(12,old+1)
  a.lastClassic=tick
  return Math.max(0,a.classicRun-4)/8*classicSpread
}
