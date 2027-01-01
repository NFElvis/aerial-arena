import {SkyDirection} from '../skyDirection.ts'
import {FlightControls} from '../controls.ts'
import {FlightPad} from '../gamepad.ts'
import {defaults,normalCode,type Binding} from '../bindings.ts'
import {nextType} from '../payload.ts'
import {pointerBank} from '../steering.ts'
import type {Plane} from '../core.ts'
import type {Order,RaidInput} from './types.ts'

const codes=Object.entries(defaults())
export class Human{
  readonly pilot:FlightControls
  readonly sky?:SkyDirection
  constructor(orbit=false){
    if(orbit)this.sky=new SkyDirection()
    this.pilot=new FlightControls(this.sky)
  }
  pad=new FlightPad()
  order?:Order
  private tap=new Set<Binding>()
  private held=new Set<Binding>()
  stick:[number,number]=[0,0]
  expert=false
  padEnabled=true
  dead=.08
  invert=false
  showLead=true
  sensitivity=1
  clear(){
    this.pilot.clear();this.pad.clear();this.tap.clear();this.held.clear();this.order=undefined;this.stick=[0,0]
  }
  enter(a:Plane){
    this.clear();this.pilot.resumePower(a);this.pilot.cursor.resume(a);if(this.padEnabled)this.pad.connect(navigator)
  }
  input(code:string,down:boolean){
    const match=codes.find(([,key])=>key===normalCode(code))
    if(!match)return
    const key=match[0] as Binding
    if(down){
      if(this.held.has(key))return
      this.held.add(key);this.tap.add(key);this.pilot.down(key,this.expert)
      if(key==='expert'){this.expert=!this.expert;this.pilot.resetAim()}
    }else{
      this.pilot.keys.delete(key);this.held.delete(key)
    }
  }
  move(a:Plane,dx:number,dy:number,view:'chase'|'hud'|'cockpit'='chase'){
    if(!Number.isFinite(dx+dy)||!this.sky&&(Math.abs(dx)>innerWidth*.65||Math.abs(dy)>innerHeight*.7))return
    const seat=this.sky?.enabled&&view==='cockpit'
    this.pilot.pointer(a,dx,dy,innerHeight,this.sensitivity,pointerBank(a,seat?6:0,false),this.expert,!seat||this.pilot.looking(this.expert),innerWidth,seat)
  }
  command(a:Plane){
    const pad=this.padEnabled?this.pad.poll(navigator,this.invert,this.dead):undefined
    const pressed=(key:Binding)=>this.held.has(key)||this.tap.has(key)
    const cmd:RaidInput=this.pilot.steer(a,this.expert,this.stick,pad)
    if(this.sky)cmd.lowAssist=this.sky.protect
    cmd.flaps=this.tap.has('flaps')||pad?.toggleFlaps?!a.flaps:!!a.flaps
    if(this.tap.has('cycleStore')||pad?.cycleStore)cmd.select=nextType(a.stock??'',a.missile)
    if(this.tap.has('swapPod')||pad?.swapPod)cmd.pod=!a.podLinked
    cmd.fire=pressed('fire')||!!pad?.fire
    cmd.missile=pressed('missile')||!!pad?.missile
    cmd.flare=this.tap.has('flare')||!!pad?.flare
    cmd.reload=pressed('reload')||!!pad?.reload
    cmd.zoom=pressed('zoom')
    if(this.order)cmd.order=this.order
    this.tap.clear();this.order=undefined
    return cmd
  }
}
