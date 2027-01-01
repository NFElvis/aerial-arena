import * as T from 'three'
import {conciseHud} from '../hudCanvas.ts'
import {inSight} from '../sight.ts'
import {ahead,position,skyDist,clamp} from '../core.ts'
import type {Raid,RaidCamera} from './types.ts'

export function tracking(s:Raid,cam:RaidCamera){
  const b=s.p[0],p=s.p[cam.focus]
  if(!cam.optic||!b.relic||!cam.focus||!p.life||!b.life||!s.phase||innerWidth<850||innerHeight<515)return
  const range=skyDist(p,b)
  const change=s.phase.index>0&&s.tick-s.phase.since<154
  const action=b.tactics?.mode??0
  const closeApproach=range<1400&&s.phase.index===0
  const attack=b.arsenal
  if(!change&&!action&&!closeApproach&&!attack&&!b.vent&&!(b.frostWindup||b.talonBurst))return
  if(range<88||range>5480||!inSight(p,{...b,clouded:p.clouded}))return
  const w=Math.round(Math.min(310,innerWidth*.21,innerHeight*.356)),h=Math.round(w*.59)
  const label=change?'翼面重构':b.vent?'散热板开启':attack?({lance:'炮轨通电',fence:'空爆布设',salvo:'弹舱开启',sun:''})[attack.kind]:
    ({5:'过失速反咬',6:'跃升翻顶',7:'倒扣俯冲',8:'加力脱离',9:'折返截击',10:'滚剪交会',11:'侧滚横切',12:'翻身反咬'} as Record<number,string>)[action]??'近距接敌'
  return {x:innerWidth-w-22,y:66,w,h,label,range}
}

// Render the real articulated airframe along the player's current sight line.
// No remote pose, no observer cut, no second world pass, no GPU readback.
export class OpticalSight{
  private lens=new T.PerspectiveCamera()
  private clear=new T.Color()
  private viewport=new T.Vector4()
  private scissor=new T.Vector4()
  private bits=new Map<T.Object3D,number>()
  private lights:T.Object3D[]=[]
  draw(s:Raid,cam:RaidCamera,scene:T.Scene,renderer:T.WebGLRenderer,jet:T.Object3D){
    const shot=tracking(s,cam)
    if(!shot||!jet.visible)return
    const {range,x,y,w,h}=shot
    const lens=this.lens
    lens.position.copy(position(s.p[cam.focus]))
    lens.lookAt(position(s.p[0]))
    lens.layers.set(6);lens.aspect=w/h
    lens.fov=360/Math.PI*Math.atan(20.6/range)
    lens.near=Math.max(.2,range-47);lens.far=range+85
    lens.updateProjectionMatrix();lens.updateMatrixWorld(true)
    const auto=renderer.autoClear,shadow=renderer.shadowMap.autoUpdate,test=renderer.getScissorTest(),alpha=renderer.getClearAlpha()
    const background=scene.background,fog=scene.fog
    renderer.getClearColor(this.clear);renderer.getViewport(this.viewport);renderer.getScissor(this.scissor)
    const apply=(v:T.Object3D)=>{this.bits.set(v,v.layers.mask);v.layers.enable(6)}
    try{
      if(!this.lights.length)scene.traverse(v=>{if(v instanceof T.Light)this.lights.push(v)})
      for(const lamp of this.lights)apply(lamp)
      jet.traverse(apply)
      scene.fog=null;scene.background=null
      renderer.autoClear=false;renderer.shadowMap.autoUpdate=false
      const bottom=innerHeight-y-h
      renderer.setViewport(x,bottom,w,h);renderer.setScissor(x,bottom,w,h);renderer.setScissorTest(true)
      renderer.setClearColor(0x697888,1)
      renderer.clear(true,true,false)
      renderer.render(scene,lens)
    }finally{
      this.bits.forEach((mask,v)=>v.layers.mask=mask);this.bits.clear()
      scene.background=background;scene.fog=fog
      renderer.setScissorTest(test);renderer.setViewport(this.viewport);renderer.setScissor(this.scissor)
      renderer.setClearColor(this.clear,alpha)
      renderer.shadowMap.autoUpdate=shadow;renderer.autoClear=auto
    }
  }
}
export function opticalFrame(c:CanvasRenderingContext2D,s:Raid,cam:RaidCamera){
  const frame=tracking(s,cam)
  if(!frame)return
  const {x,y,w,h,label,range}=frame
  c.save()
  c.translate(x,y)
  const g=c.createLinearGradient(0,0,0,h)
  g.addColorStop(0,'#00101ab3');g.addColorStop(.25,'#08223a0b')
  g.addColorStop(.76,'#1a263000');g.addColorStop(1,'#021523c4')
  c.fillStyle=g;c.fillRect(0,0,w,h)
  c.strokeStyle='#bbdae358';c.lineWidth=1;c.strokeRect(.5,.5,w-1,h-1)
  for(const i of [0,w])for(const j of [0,h]){
    c.strokeStyle='#e3ebf1';c.beginPath();c.moveTo(i,j+(j?-10:10));c.lineTo(i,j);c.lineTo(i+(i?-10:10),j);c.stroke()
  }
  c.font='bold 11px "Microsoft YaHei",sans-serif'
  const p=s.p[cam.focus],b=s.p[0]
  const dot=ahead(p).dot(position(b).sub(p))/range
  const sector=dot<-.25?'后方':dot>.25?'前方':'侧方'
  c.fillStyle=dot<-.25&&b.arsenal?.target===cam.focus?'#ffbc8a':'#ecf3ff'
  c.textAlign='left';c.fillText('光电　/　'+sector,10,16)
  c.textAlign='right';c.fillText(Math.round(range)+' m',w-9,16)
  c.fillStyle='#ffcd9f';c.textAlign='left';c.fillText(label,10,h-10)
  if(!conciseHud){c.fillStyle='#fff';c.textAlign='right';c.fillText('I  收起',w-10,h-10)}
  const sweep=clamp(s.p[0].sweep??0,0,1)
  c.fillStyle='#323c4b';c.fillRect(0,h-3,w,3);c.fillStyle='#ffe1b3';c.fillRect(0,h-3,w*sweep,3)
  c.restore()
}
