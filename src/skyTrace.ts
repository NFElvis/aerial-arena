import {united,flight131,teams14,diversity15,balance15,wargame15,review141} from './missionHost.ts'
import {motion13} from './skyEdition.ts'
import {ground} from './terrain.ts'
import type {Plane} from './core.ts'
import type {SkyDirection} from './skyDirection.ts'
import type {SkyMark} from './skyView.ts'

// Ephemeral, per-sortie flight measurements. Relative travel on the play
// surface only. No device identity, desktop coordinates, text, keys, wall
// clock, web requests or persistent writes. Export is a local button click.
type Travel={count:number,rawX:number,rawY:number,largest:number,dx:number,dy:number}
const empty=():Travel=>({count:0,rawX:0,rawY:0,largest:0,dx:0,dy:0})
export class SkyTrace{
  private travel=empty()
  private rows:unknown[]=[]
  private total=0
  private clock=0
  private start=0
  reset(){
    this.rows=[];this.travel=empty()
    this.total=this.clock=this.start=0
  }
  input(e:Pick<MouseEvent,'movementX'|'movementY'>,x:number,y:number){
    const m=this.travel
    m.count++
    m.rawX+=e.movementX;m.rawY+=e.movementY
    m.largest=Math.max(m.largest,Math.hypot(e.movementX,e.movementY))
    m.dx+=x;m.dy+=y
  }
  frame(tick:number,a:Plane,sky:SkyDirection,view:string,mark:SkyMark|undefined,locked:boolean,sensitivity:number){
    const now=performance.now(),m=this.travel
    if(!this.total)this.start=now
    if(this.total&&!m.count&&this.clock===tick)return
    this.travel=empty();this.clock=tick
    this.rows[this.total++%720]={
      tick,elapsedMs:Math.round(now-this.start),view,locked,sensitivity,width:innerWidth,height:innerHeight,
      ...m,jet:a.jet,map:a.map,x:a.x,y:a.y,z:a.z,clearance:a.y-ground(a.x,a.z,a.map),
      speed:a.speed,yaw:a.yaw,pitch:a.pitch,bank:a.bank,horizon:a.horizon,zoom:a.zoom,
      ...(motion13?{rollVelocity:a.rollVelocity,alpha:a.alpha,beta:a.beta,stalled:a.stalled}:{}),
      assistEnabled:sky.protect,assistActive:a.lowAssist,returnTurn:a.returnTurn,returnDive:a.returnDive,
      respawned:!!a.respawned,orbit:sky.enabled,destination:sky.active?[sky.yaw,sky.pitch]:null,
      ring:mark?[mark.x,mark.y]:null
    }
  }
  snapshot(){
    const k=this.total%720
    const frames=this.total<=720?this.rows.slice():[...this.rows.slice(k),...this.rows.slice(0,k)]
    return {format:'AA-R12.1-sight',units:'angles in radians, positions in m, relative inputs and ring in px, 60 ticks/s',frames}
  }
  bind(button:HTMLButtonElement){
    button.title='只在点击时下载最近 720 帧的游戏内相对位移、白圈和机况，供排查跳圈。'
    button.disabled=!this.total
    button.onclick=()=>{
      const file=new Blob([JSON.stringify(this.snapshot())],{type:'application/json'})
      const url=URL.createObjectURL(file),a=document.createElement('a')
      a.href=url;a.download=(diversity15?'苍穹竞技场-R15C-白圈记录-':balance15?'苍穹竞技场-R15B-白圈记录-':wargame15?'苍穹竞技场-R15-白圈记录-':review141?'苍穹竞技场-R14.1-白圈记录-':teams14?'苍穹竞技场-R14-白圈记录-':flight131?'苍穹竞技场-R13.1-白圈记录-':motion13?'苍穹竞技场-R13-白圈记录-':united?'苍穹竞技场-R12.2-白圈记录-':'苍穹竞技场-R12.1-白圈记录-')+this.clock+'.json'
      a.click()
      setTimeout(()=>URL.revokeObjectURL(url),30000)
    }
  }
}
