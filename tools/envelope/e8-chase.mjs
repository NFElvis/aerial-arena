// Reproduce an ordinary mouse pursuit through FlightControls. This is a
// scripted player on the live engine. Red is allowed to turn and fire back.
import {e8Step as fly} from './physical.mjs'
import {FlightControls} from '../../src/controls.ts'
import {steeringCue} from '../../src/steering.ts'
import {angle,relative,clamp,HZ,BRAIN,toDeg,LIMIT} from '../../src/core.ts'
import {matchSetup} from '../../src/catalog.ts'
import {sense} from '../../src/e6/observe.ts'
import {setRange} from '../../src/e6/range.ts'
import {travel} from '../../src/projectiles.ts'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const target=(a,b,d)=>{
  const dt=a.gun==='laser'?0:d/(travel[a.gun]*HZ)
  const r=relative(a,{x:b.x+dt*b.vx,y:b.y+dt*b.vy,z:b.z+dt*b.vz})
  return {yaw:angle(a.yaw-r.right),pitch:a.pitch+r.up}
}
const zero={x:0,y:0}
const pixel=(a,dir)=>steeringCue(a,1280,720,0,false,zero,dir)
const round=x=>Number(x.toFixed(3))
function duel(jet,enemy,gun,seed,chase,skill){
  const pack=chase?'FFBB----':'MMMMSSLB'
  const setup=matchSetup(new URLSearchParams({jet,gun,pack,red_jet:enemy,red_gun:gun,red_pack:pack,map:'coast',physics:'realistic'}))
  const s=fly.create(false,seed,setup),c=new FlightControls()
  const [a,b]=s.p
  if(chase)setRange(s,'trail',fly.trim)
  c.resumePower(a)
  let ai,aim,inputs=0,close=0,firing=0,entered=0,last=0,rollChange=0,firstDamage
  const shots=[[],[]],track=[]
  while(s.winner===null){
    if(s.tick%BRAIN===0)ai=fly.bot(sense(s,1),skill)
    const o=sense(s,0),r=o.target
    if(s.tick%4===0){
      aim=o.visible?target(a,o.other,r.range):o.lastSeen?target(a,{...o.lastSeen,vx:0,vy:0,vz:0},0):undefined
      c.lever=r.range<430?.22:r.range>1150?1:.66
    }
    if(aim){
      const goal=pixel(a,aim),now=c.cursor.active?pixel(a,c.cursor):zero
      const dx=Math.round(clamp((goal.x-now.x)*.23,-16,16))
      const dy=Math.round(clamp((goal.y-now.y)*.23,-9,9))
      if(dx||dy){c.pointer(a,dx,dy,720,1,0,false,true,1280);inputs++}
    }
    const near=o.visible&&r.range<980
    const err=near?Math.hypot(r.right*Math.cos(a.pitch),r.up):Infinity
    const aligned=near&&Math.abs(angle(a.yaw-b.yaw))<.92&&err<.25
    if(aligned)close++
    const command=c.steer(a,false,[0,0])
    command.lowAssist=true
    command.fire=near&&err<.095&&a.heat<88
    command.missile=o.visible&&o.locked
    command.flare=o.incomingTime!=null&&o.incomingTime<.64
    if(command.fire)firing++
    const error=Math.abs(command.cursorX??0)*toDeg
    const prev=a.bank
    fly(s,[command,ai])
    const velocity=angle(a.bank-prev)*toDeg*HZ
    if(aligned){
      if(error>=3.4&&error<=8.31)entered++
      rollChange=Math.max(rollChange,Math.abs(velocity-last)/HZ)
      if(s.tick%3===0)track.push([s.tick,round(error),round(a.bank*toDeg),round(velocity),round(r.range)])
    }
    if(a.life<100||b.life<100)firstDamage??=s.tick
    last=velocity
    for(const id of [0,1])if(s.p[id].departure===s.tick)shots[id].push(s.tick)
    assert.ok(s.tick<=LIMIT&&Number.isFinite(a.speed+b.speed+velocity))
  }
  return {jet,enemy,gun,chase,skill,seed,duration:round(s.tick/HZ),winner:s.winner,reason:s.reason,
    life:[a.life,b.life],hits:[a.hits,b.hits],inputs,firstDamage,tracking:round(close/HZ),firing:round(firing/HZ),
    transitionTicks:entered,rollChange:round(rollChange),shots,track}
}
const games=[]
for(const [i,jet] of ['falcon','raven','orca','wisp','volt','falcon','volt','raven'].entries()){
  const enemy=['volt','falcon','wisp','raven','orca','volt','raven','falcon'][i]
  games.push(duel(jet,enemy,['stream','classic','stream','laser','heavy','classic','stream','laser'][i],18245+i,i<5,i%2?'hunter':'ace'))
}
console.table(games.map(({jet,enemy,chase,duration,winner,life,hits,tracking,transitionTicks,rollChange,shots})=>
  ({jet,enemy,chase,duration,winner,life:life.join('/'),hits:hits.join('/'),tracking,transitionTicks,rollChange,groups:shots.map(x=>x.length).join('/')})))
if(process.argv[2])await writeFile(process.argv[2],JSON.stringify(games))
