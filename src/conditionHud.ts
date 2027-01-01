import {isE5} from './e5/revision.ts'
import {pulsePower} from './e5/weapons.ts'
import {isE8} from './e8/revision.ts'
import {recoveryCountdown} from './e8/afterburner.ts'
import * as e6 from './e6/weapons.ts'
import {readyIn,focusLevel,rampLength,restBeforeCharge} from './armament.ts'
import {HZ,MAX_DECOYS,type Plane} from './core.ts'
import {activeCount,packFlares,packReserve,totalStores,hasPod,specials} from './payload.ts'
import type {Keymap} from './bindings.ts'
import {fleet,jetName} from './fleet.ts'
import {capacity,guns,missiles,LINK_TICKS,rangeStatus} from './catalog.ts'
import {decoySpan} from './projectiles.ts'
import {conditionInk,damageLevel,diagram} from './airframeDiagram.ts'
import {damageFocus,partName,remaining,statusLine} from './damage.ts'
import {conciseHud,label,polygon,arc,stroke,segment,amber,white,pale,phosphor,coral,skyBlue,tau,type Context,type Layout} from './hudCanvas.ts'

const seconds=(ticks:number)=>ticks?Math.max(.1,ticks/HZ).toFixed(1)+'s':''
function primaryStatus(a:Plane,preview:boolean){
  if(a.gun==='laser'&&e6.isE6(a))
    return a.overheat?'过热 '+seconds(a.overheat):a.flash?'照射中':a.heat>0?'散热中':'就绪'
  // If the two timers overlap, show the one that actually gates the next shot.
  if(a.overheat&&a.overheat>=a.reload)return '过热 '+seconds(a.overheat)
  if(a.reload)return '装填 '+seconds(a.reload)
  if(a.gun==='heavy')return a.cd?'待发 '+(a.cd/HZ).toFixed(2)+'s':'就绪'
  if(a.gun==='burst')return '连中 '+a.chain+'/3'
  if(a.gun==='pod')return a.burst?'连放中':'双翼短放'
  if(a.gun==='stream'||a.gun==='laser'&&a.pack){
    const heat='热'+Math.min(99,Math.round(a.heat))+'%'
    if(a.gun==='stream')return (a.spinUp===rampLength?'全速 ':'')+heat
    if(a.focusHits)return '聚焦'+(isE5(a)?pulsePower(a.focusHits):focusLevel(a))+' '+heat
    if(a.heat>0)return heat
    if(a.ammo<guns.laser.clip&&(a.restTicks??0)>restBeforeCharge)return '回充中'
    return ''
  }
  return preview?'预瞄':''
}
export function inventory(a:Plane,distance:number|null,preview:boolean){
  const trial=e6.isE6(a),beam=trial&&a.gun==='laser'
  const gun=(trial?e6.guns:guns)[a.gun],m=(trial?e6.missiles:missiles)[a.missile]
  const distanceBand=distance===null?0:(trial?e6.rangeStatus:rangeStatus)(a.missile,distance)
  const relay=a.missile==='relay'&&a.flight>0
  const locked=distance!==null&&a.lock===m.lock
  const signal=a.channel===LINK_TICKS?'续引中':a.channel?conciseHud?'续引减弱':'返回蓝框':'失联直飞'
  const recovery=trial?e6.readyIn(a):readyIn(a)
  const count=a.stock?activeCount(a.stock,a.missile):a.rockets/m.cost
  // In E6 an outgoing weapon can coexist with a fresh lock. This row
  // belongs to the selected rack. In-flight reports use the actual rounds.
  const retry=!trial&&a.followUp
  const status=relay?signal:!trial&&a.flight>0&&!a.diverted?(a.missile==='twin'&&a.waveHits?'已中一枚':'飞行中'):
    !(trial?count:a.rockets)?'用尽':!trial&&a.missile==='horizon'&&a.warming?'预热 '+seconds(a.warming):recovery?(isE8(a)?'挂架 ':'')+seconds(recovery):
    locked?'已锁定':isE8(a)&&a.lock>0?'锁定 '+seconds(m.lock-a.lock):retry?'可补发':distanceBand<0?'过近':distanceBand>0?'过远':''
  const pulse=a.flareAge<decoySpan
  return [
    {name:gun.name,kind:beam?'热量':a.gun==='laser'?'激光':a.gun==='pod'?'吊舱':'机炮',
      heat:beam,value:beam?Math.round(a.heat):a.ammo,full:beam?100:gun.clip,status:primaryStatus(a,preview),
      color:a.overheat||a.heat>=75||!beam&&(a.reload||a.ammo<gun.clip*.2)?amber:white},
    {name:a.pack&&!totalStores(a.pack)?'空载':m.name,kind:a.pack?'':m.cost>1?'双联':'导弹',
      value:count,
      full:a.pack?activeCount(a.pack,a.missile):capacity(a.gun)/m.cost,
      status:!trial&&a.salvo?'等待次枚':a.queued?'待切 '+missiles[a.queued].name:a.pack&&!totalStores(a.pack)?'':status,
      color:relay?(a.channel===LINK_TICKS?skyBlue:a.channel?amber:coral):retry||locked?amber:(trial?count:a.rockets)?white:coral},
    {name:'诱饵',kind:'',value:a.flares,full:MAX_DECOYS+packFlares(a.pack),status:pulse?'释放中':!a.flares?'用尽':seconds(a.flareCD),
      color:pulse?amber:a.flares?white:coral}
  ]
}

const outlines=new WeakMap<[number,number][],Path2D>()
function outline(g:Context,points:[number,number][]){
  if(typeof Path2D==='undefined'){
    polygon(g,points)
    return
  }
  let path=outlines.get(points)
  if(!path){
    path=new Path2D('M'+points.map(([x,y])=>x+' '+y).join('L')+'Z')
    outlines.set(points,path)
  }
  return path
}

export function silhouette(g:Context,a:Plane,cx:number,cy:number,span:number,instrument=false){
  const shape=diagram(a.jet)
  const scale=span/shape.size
  g.save()
  g.translate(cx,cy);g.scale(scale,scale);g.translate(0,-shape.center)
  g.lineJoin='round'
  for(const {part,points} of shape.parts){
    const d=damageLevel(a,part)
    const path=outline(g,points)
    const color=conditionInk(d,instrument?'#c6d7eb':phosphor)
    g.fillStyle=color
    g.globalAlpha=d>.01?.97:instrument?(part==='engine'?.46:.18):part==='engine'?.65:.39
    if(path)g.fill(path)
    else g.fill()
    g.globalAlpha=1
    stroke(g,color,(instrument?.98:1.15)/scale,.65/scale,path)
    if(instrument&&d<1){
      // A thin inset contour makes each wing, boom and nacelle legible
      // over the dark grid. Keep the same outline as the pause inspector.
      const [x,y]=points[0],last=points[points.length-1]
      g.save()
      g.translate((x+last[0])*.09,(y+last[1])*.09)
      g.scale(.82,.82)
      g.globalAlpha=.55
      if(!path)polygon(g,points)
      stroke(g,color,.85/scale,0,path)
      g.restore()
    }
    if(d>=1){
      // The hatch is visible even without colour discrimination.
      g.save()
      if(path)g.clip(path)
      else g.clip()
      g.beginPath()
      for(let i=-20;i<22;i+=4/scale)segment(g,i-12,12,i+12,-12)
      stroke(g,'#471c28c7',1.4/scale);g.restore()
    }
  }
  polygon(g,shape.canopy);g.fillStyle='#121728';g.fill()
  stroke(g,white,.72/scale)
  g.restore()
}

function reserveLabel(a:Plane,prefix:string){
  if(a.realistic&&a.engine>=1)return '动力受限'
  if(a.drain)return '加力暂停'
  const pct=Math.round(a.boost)+'%',wait=recoveryCountdown(a)
  if(wait)return pct+' 等'+wait
  const capacity=packReserve(a.pack)
  return prefix+pct+(capacity>1?' ×'+capacity:'')
}

export function reserve(g:Context,a:Plane,cx:number,cy:number,r:number){
  const pct=a.realistic&&a.engine>=1?0:a.boost
  const start=tau*.34,sweep=tau*.82
  const color=a.drain||a.boosting||pct<15?amber:phosphor
  const cell=sweep*r/20
  g.setLineDash([cell*.78,cell*.22])
  arc(g,cx,cy,r,start,start+sweep,'#ccd2e74d',3)
  if(pct>0)arc(g,cx,cy,r,start,start+sweep*Math.round(pct)/100,color,2.7)
  g.setLineDash([])
  arc(g,cx,cy,r-4,start,start+sweep,'#cbd5ee59',.74)
  silhouette(g,a,cx,cy,1.46*r)
}

function resourceMarks(g:Context,x:number,y:number,n:number,current:number,unit:number){
  g.save();g.translate(x,y);g.scale(unit,unit)
  for(let i=0;i<n;i++){
    g.fillStyle=i<current?phosphor:'#d5deea55'
    const b=i*7
    polygon(g,[[b,4],[b+2,-4],[b+6,-4],[b+4,4]])
    g.fill()
  }
  g.restore()
}

// On a phone the fire keys already carry the live counters. Keep damage,
// weapon identity and the rest of the loadout in the lane above the keys.
type ResourceLine={line:string,color:string,reserve?:boolean}
function touchSystems(g:Context,a:Plane,layout:Layout,blind:boolean,free:boolean,
                      rows:ReturnType<typeof inventory>,extra:ResourceLine[],faults:ReturnType<typeof damageFocus>){
  const {bottom,right,width}=layout,left=right-width
  const top=(layout.thumbs?.toolsBottom??43)+6
  const space=bottom-top
  const tiny=space<129||width<132,large=space>210&&width>=158
  const line=tiny?14:large?19:16,size=large?13:11.5
  const [gun,store]=rows
  const detail=gun.name+(gun.status&&!['预瞄','就绪'].includes(gun.status)&&(!a.reload||a.overheat)?' '+gun.status:'')
  const group=free?'':store.name+(store.status?' '+store.status:'')
  const part=faults[0]
  const health=conditionInk(1-a.life/100,'#92ebff')
  const fault=part?(a.realistic?statusLine(a,part):partName[part]+' '+remaining(a,part)+'%'):''
  // A browser toolbar and a home indicator can leave a very short lane.
  // Show damage before optional stores. Always retain a health readout.
  const capacity=Math.max(0,Math.floor((space-33)/line))
  const lines:ResourceLine[]=fault?[{line:fault,color:conditionInk(a[part])}]:[]
  for(const item of extra)if(!item.reserve&&lines.length<capacity-1)lines.push(item)
  for(const item of extra)if(item.reserve&&lines.length<capacity-1)lines.push(item)
  const showWeapons=capacity>lines.length
  const base=bottom-(lines.length+Number(showWeapons))*line
  const header=Math.min(large?66:tiny?44:54,Math.max(18,base-top))
  const radius=Math.min(large?27:22,(header-5)/2)
  const cy=base-header*.5,tx=left+header+4
  g.save()
  const wash=g.createLinearGradient(left-7,0,right+5,0)
  if(wash){
    wash.addColorStop(0,'#06182c64');wash.addColorStop(.32,'#071b30a0');wash.addColorStop(1,'#051729ba')
    const y=base-header-2
    polygon(g,[[left-5,y+9],[left+4,y],[right+4,y],[right+4,bottom+3],[left-5,bottom+3]])
    g.fillStyle=wash;g.fill()
  }
  const life=Math.round(a.life)+'%'
  if(radius>=11){
    reserve(g,a,left+header*.5,cy,radius)
    const jet=blind?'试飞机':fleet[a.jet].name
    label(g,jet,tx,cy-header*.23,size,white,'left',false,true,Math.max(24,right-tx-(large?60:45)))
    label(g,life,right,cy-header*.23,large?20:16,health,'right',true)
    g.fillStyle='#ccd7e854';g.fillRect(tx,cy-1,right-tx,3)
    g.fillStyle=health;g.fillRect(tx,cy-1,(right-tx)*a.life/100,3)
    const boost=reserveLabel(a,'加力 ')
    label(g,boost,right,cy+header*.25,size,a.drain||a.boosting?amber:pale,'right',false,true,right-tx)
  }else label(g,'机体  '+life,right,cy,13,health,'right',true)
  lines.forEach((row,i)=>label(g,row.line,right,base+(i+.52)*line,size,row.color,'right',false,true,width))
  if(showWeapons){
    const y=bottom-line*.43,split=left+width*.5
    g.fillStyle='#c1e3ff42';g.fillRect(left,bottom-line,width,1)
    g.fillStyle='#ffad73';g.fillRect(left,y-4,2,8)
    label(g,detail,left+6,y,size,gun.color,'left',false,true,group?width*.5-9:width-7)
    if(group){
      g.fillStyle='#90dfff';g.fillRect(split+1,y-4,2,8)
      label(g,group,split+7,y,size,store.color,'left',false,true,width*.5-7)
    }
  }
  g.restore()
}

// The geometry is retained. Dynamic labels use the current frame, including
// changes to the camera, selected aircraft and playback position.
export function conditionHud(g:Context,a:Plane,layout:Layout,free:boolean,distance:number|null,preview:boolean,
                             panel?:{top:number;bottom:number},blind=false,keys?:Keymap){
  const rows=inventory(a,distance,preview)
  const {compact,dense,width,right}=layout
  const u=compact?1:layout.unit
  const left=right-width
  const count=!free?3:rows[0].heat||a.heat>0||a.overheat||a.reload>0||a.ammo<rows[0].full||hasPod(a.pack)?1:0
  const other=!free&&a.stock?specials.filter(id=>id!==a.missile&&activeCount(a.stock!,id))
    .map(id=>missiles[id].name+activeCount(a.stock!,id)):[]
  const hint=(key?:string)=>!conciseHud&&key?key+'  ':''
  const extra:ResourceLine[]=[]
  if(other.length)extra.push({line:hint(keys?.cycleStore)+other.join('  '),color:skyBlue,reserve:true})
  if(hasPod(a.pack)){
    const mode=a.podLinked?'联动':a.podBurst?'收尾':'关闭'
    const supply=a.spareReload?'装填 '+seconds(a.spareReload):a.spareAmmo
    extra.push({line:hint(keys?.swapPod)+'双岚 '+mode+'  '+supply,color:a.spareReload?amber:a.podLinked?skyBlue:pale})
  }
  const faults=a.life<100?damageFocus(a).slice(0,compact?1:2):[]
  if(layout.touch)return touchSystems(g,a,layout,blind,free,rows,extra,faults)
  const spacing=dense?17:compact?19:23*u
  const foot=count?(dense?24:count*spacing+9*u)+extra.length*spacing:0
  const faultSpace=faults.length*(compact?17:20*u)
  if(panel&&!count&&!faults.length)return
  // Leave the physical readout clear. Urgent captions and inventory still
  // belong on the HUD even when both instruments can be read directly.
  const bottom=panel&&panel.bottom+foot+faultSpace+39*u>layout.bottom?
    Math.min(layout.bottom,panel.top-40*u):layout.bottom
  const base=bottom-foot-faultSpace
  const radius=dense?24:compact?30:43*u
  const cy=base-radius-(dense?9:compact?12:15*u),cx=left+radius+3
  const start=panel?base:cy-radius-11*u
  g.save()
  // Feather the backdrop into the scene on all sides. An offset ellipse
  // keeps the readouts legible on snow without a hard-edged panel.
  g.save();g.translate(left+width*.61,(start+bottom)*.5)
  g.scale(width*.91,(bottom-start)*.84)
  const wash=g.createRadialGradient(0,0,0,0,0,1)
  if(wash){
    wash.addColorStop(0,'#090f1ed6');wash.addColorStop(.57,'#0a1123ab');wash.addColorStop(1,'#0a112300')
    g.fillStyle=wash;g.fillRect(-1,-1,2,2)
  }
  g.restore()
  if(!panel){
    reserve(g,a,cx,cy,radius)
    const power=reserveLabel(a,dense?'':a.boosting?'加力中 ':free&&a.boost>=99.9?'储备 ':'加力 ')
    label(g,power,cx,cy+radius+3*u,compact?11:12*u,a.drain||a.boosting?amber:phosphor,'center',false,true,2*radius+11)
    const health=conditionInk(1-a.life/100)
    const maxName=right-cx-radius-10*u
    const healthSize=dense?20:compact?24:31*u
    label(g,blind?'试飞机':dense?fleet[a.jet].name:jetName(a.jet),right,cy-radius*.64,compact?12:15*u,white,'right',false,true,maxName)
    label(g,Math.round(a.life)+'%',right,cy+2*u,healthSize,health,'right',true,true,maxName)
    const condition=a.life<=0?'损毁':Math.max(a.port,a.starboard,a.tail,a.engine,a.hull)>=1?'部件失效':a.life<100?'受损':'正常'
    label(g,(dense?'机体 ':'机体  /  ')+condition,right,cy+radius*.77+3*u,compact?11:12*u,health,'right',false,true,maxName)
  }
  for(let i=0;i<faults.length;i++){
    const part=faults[i]
    const message=a.realistic?statusLine(a,part):(part==='engine'?'机身与动力':partName[part])+' '+remaining(a,part)+'%'
    label(g,message,right,base+(i+.54)*(compact?17:20*u),compact?11:13*u,conditionInk(a[part]),'right',false,true,width+8)
  }
  if(!count){g.restore();return}
  g.beginPath();segment(g,left,bottom-foot+4*u,right,bottom-foot+4*u);stroke(g,'#e3edff66')
  extra.forEach(({line,color},i)=>label(g,line,right,bottom-foot+(i+.73)*spacing,compact?11:12*u,color,'right',false,true,width))
  if(dense){
    const visible=rows.slice(0,count)
    label(g,visible.map(row=>row.name+(row.heat?' 热'+row.value+'%':' '+row.value)).join('  '),right,
      bottom-6,11,white,'right',false,true,width+5)
    const warning=visible.find(row=>row.status&&row.color!==white)??(a.heat>0?visible[0]:undefined)
    if(warning)label(g,warning.name+' '+warning.status,right,start-8,11,warning.color,'right',false,true,width)
  }else{
    for(let i=0;i<count;i++){
      const row=rows[i],y=bottom-(count-i-.5)*spacing
      const text=compact&&!row.heat?row.name:row.name+(row.kind?' '+row.kind:'')
      const font=compact?12:13*u
      label(g,text,left,y,font,pale,'left',false,true,width*.42)
      const countX=right-(i===0&&!row.status?27*u:0)
      label(g,String(row.value)+(row.heat?'%':''),countX,y+.5,compact?15:18*u,row.color,'right',true)
      if(i===0&&!row.status)label(g,'/'+row.full,right,y+1,font-1,pale,'right',true,true,26*u)
      if(row.status)label(g,row.status,right-(row.heat?54:i===0?36:25)*u,y,font-1,row.color,'right',false,true,width*(row.heat?.3:.41))
      else if(i>0)resourceMarks(g,right-24*u-row.full*7*u,y,row.full,row.value,u)
    }
  }
  g.restore()
}
