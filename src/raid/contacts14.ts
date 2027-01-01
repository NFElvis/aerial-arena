import {type PerspectiveCamera} from 'three'
import {clamp,position,skyDist} from '../core.ts'
import {fleet} from '../fleet.ts'
import {inSight} from '../sight.ts'
import {stroke,type Layout} from '../hudCanvas.ts'
import {unit14,wingBox14} from './tactics14.ts'
import type {Raid,RaidCamera} from './types.ts'

type Point={x:number,y:number}
type Box=Point&{w:number,h:number}
type Mark=Point&{r:number}
type Pilot={layout:Layout,nose?:Point,lead?:Point,cursor?:Point,lock:number,locked:boolean,visible:boolean}
const blue='#9aebff',red='#ff967e',gold='#ffdc8c'
const distance=(v:number)=>v>=1000?(v/1000).toFixed(1)+' km':Math.round(v)+' m'
const overlap=(a:Box,b:Box)=>2*Math.abs(a.x-b.x)<a.w+b.w+7&&2*Math.abs(a.y-b.y)<a.h+b.h+5

// Reserve the cockpit first. A label can move, its aircraft bracket
// cannot. Prefer the selected contact, then nearby threats, then allies.
export function place14(p:Mark,width:number,height:number,occupied:Box[],w:number,h:number,selected:boolean){
  const dx=p.r+width/2+12,dy=p.r+height/2+11
  const test=(x:number,y:number)=>{
    const b={x:clamp(x,width/2+5,w-width/2-5),y:clamp(y,height/2+5,h-height/2-5),w:width,h:height}
    if(!occupied.some(q=>overlap(b,q))){occupied.push(b);return b}
  }
  const side=p.x>w/2?-1:1
  const offsets=[[0,-dy],[0,dy],[side*dx,0],[-side*dx,0]]
  for(const sign of [side,-side])for(const v of [-1,1])offsets.push([sign*dx,v*dy],[sign*dx*.62,v*(dy+23)])
  if(selected)for(const offset of [46,74,103]){
    for(const sign of [-1,1])offsets.push([0,sign*(dy+offset)],[side*dx,sign*(dy+offset)],[-side*dx,sign*(dy+offset)])
  }
  for(const [u,v] of offsets){
    const place=test(p.x+u,p.y+v)
    if(place)return place
  }
}

export function drawContacts14(c:CanvasRenderingContext2D,s:Raid,cam:RaidCamera,camera:PerspectiveCamera,replay:boolean,pilot?:Pilot,watch?:{boxes:Box[],deckTop:number}){
  const w=innerWidth,h=innerHeight,small=w<900||h<540,m=w/2,id=cam.focus,a=s.p[id],target=s.target[id]
  const local=!!pilot||cam.mode==='chase'||cam.mode==='track'||cam.mode==='portrait'
  const compact=w<910||h<530,upper=compact?83:s.network?48:80
  const warning=Math.max(h*.186,h>665?133:105)
  const marks=[]
  for(const [i,b] of s.p.entries()){
    if(!b.life||i===id&&local)continue
    const hostile=s.sides?s.sides[i]!==s.sides[id]:(i===0)!==(id===0)
    const selected=local&&i===target&&hostile
    if(pilot&&hostile){
      if(selected&&!pilot.visible)continue
      if(s.network?s.network.lines[id][i].sight?.tick!==s.tick:!inSight(a,{...b,clouded:a.clouded}))continue
    }
    const pos=position(b),pt=pos.clone().project(camera),d=skyDist(a,b)
    let x=(pt.x+1)*m,y=(1-pt.y)*h/2,arrow:number|undefined
    // An aircraft behind the score strip needs a bearing, not brackets
    // drawn over the phase name or the weapons warning.
    const underBar=y<upper+16&&Math.abs(x-m)<(s.network?225:Math.min(312,w*.28+17))
    if(underBar||pt.z>1||pt.z< -1||x<18||x>w-18||y<24||y>h-22){
      if(!selected)continue
      const v=pos.sub(position(a)).applyQuaternion(camera.quaternion.clone().invert())
      arrow=Math.abs(v.x)+Math.abs(v.y)<.0001?Math.PI/2:Math.atan2(-v.y,v.x)
      x=m+Math.min(w*.29,(pilot?.layout.tapeOffset??w*.43)*.73)*Math.cos(arrow)
      const up=Math.min(h*.252,Math.max(16,h*.455-(h<530?91:warning+45)))
      y=h*.455+(Math.sin(arrow)<0?up:h*.252)*Math.sin(arrow)
    }
    const r=arrow!==undefined?10:selected?clamp(16*h/Math.max(1,d),small?12:16,d<540?64:38):
      cam.mode==='wide'?8:clamp(6*h/Math.max(1,d),7,16)
    const tint=selected?(b.vent?'#88f9d9':gold):pilot?hostile?red:blue:s.sides?.[i]===0||!s.network&&!i?red:blue
    const rank=selected?0:hostile?1:2
    marks.push({x,y,r,d,i,selected,hostile,arrow,tint,rank})
  }
  marks.sort((a,b)=>a.rank-b.rank||a.d-b.d||a.i-b.i)
  const occupied:Box[]=marks.map(p=>({x:p.x,y:p.y,w:p.r*2,h:p.r*2}))
  const wing=wingBox14(w,h)
  occupied.push({x:m,y:small?43:49,w:Math.min(w,small?460:580),h:small?88:104},
    {x:wing.x+wing.width/2,y:50,w:wing.width+20,h:110},{x:w-148,y:27,w:296,h:54})
  if(pilot){
    const {layout:l}=pilot
    for(const p of [pilot.nose,pilot.lead,pilot.cursor])if(p)occupied.push({...p,w:58,h:58})
    if(w>450)for(const k of [-1,1])occupied.push({x:m+k*l.tapeOffset,y:h*.442,w:152*l.unit,h:175*l.unit})
    occupied.push({x:l.rx,y:l.ry,w:2*l.radius+14,h:2*l.radius+14},
      {x:l.right-l.width/2,y:l.bottom-59,w:l.width+24,h:134},
      {x:m,y:h,w,h:(l.touch?92:64)*2},
      {x:m,y:warning,w:Math.min(w*.60,350),h:62})
    if(l.touch)occupied.push({x:80,y:h-88,w:160,h:176},{x:w-93,y:h-88,w:186,h:176})
    if(cam.mode==='chase'&&!cam.look&&cam.cockpitView!=='cockpit')
      occupied.push({x:m,y:h*.68,w:Math.min(h*.5,w*.32),h:h*.18})
  }else if(watch)occupied.push(...watch.boxes,{x:m,y:h,w,h:2*(h-watch.deckTop)})
  else occupied.push({x:m,y:h,w,h:2*(small?108:replay?171:144)},{x:w-89,y:h-(replay?207:161),w:131,h:131})
  c.save()
  c.lineJoin='round'
  // Draw the target last. Suppress only small marks that physically
  // coincide with it, leaving the selected bracket and lock arc readable.
  const first=marks[0]
  for(let n=marks.length-1;n>=0;n--){
    const p=marks[n],{x,y,r,tint,selected}=p
    if(!selected&&first.selected&&Math.hypot(first.x-x,first.y-y)<Math.min(first.r,13))continue
    c.save();c.translate(x,y)
    if(p.arrow!==undefined){
      c.rotate(p.arrow)
      if(h<530)c.scale(.68,.68)
      c.beginPath();c.moveTo(-8,-8);c.lineTo(9,0);c.lineTo(-8,8)
      stroke(c,tint,3,2)
    }else if(!selected&&pilot&&!p.hostile){
      c.beginPath();c.moveTo(-7,-r);c.lineTo(0,-r-5);c.lineTo(7,-r)
      stroke(c,tint,1.8,1.5)
    }else{
      const arm=selected?Math.min(11,r*.52):r*.55
      c.beginPath()
      for(const i of [-1,1])for(const j of [-1,1]){
        c.moveTo(i*r,j*(r-arm));c.lineTo(i*r,j*r);c.lineTo(i*(r-arm),j*r)
      }
      stroke(c,tint,selected?2.35:1.25,1.9)
      if(selected){
        c.beginPath();c.moveTo(-5,-r-9);c.lineTo(0,-r-4);c.lineTo(5,-r-9)
        stroke(c,tint,2,1.5)
        if(pilot&&pilot.lock>0&&a.rockets>0){
          const close=p.d<540,arc=close?Math.PI*.6:Math.PI*2,start=close?-Math.PI*.8:-Math.PI/2
          c.beginPath();c.arc(0,0,r+6,start,start+arc*pilot.lock)
          stroke(c,pilot.locked?'#ffac45':'#ebfff9',1.6,1.5)
        }
      }
    }
    c.restore()
  }
  c.textAlign='center';c.textBaseline='middle'
  for(const p of marks){
    const {i,x,y,d,tint,selected}=p
    const name=unit14(s,i),model=!s.network&&i===0?'':fleet[s.p[i].jet].name
    const prefix=selected&&pilot?.locked?'锁定':selected?model:!small&&!pilot?model:''
    let text=name+(prefix?' '+prefix:'')+(selected||!small&&p.hostile?'  '+distance(d):'')
    const height=selected?23:18
    c.font=(selected?'700 '+(small?'12':'14'):'500 '+(small?'11':'12'))+'px "Microsoft YaHei",system-ui'
    const tryFit=()=>place14(p,Math.ceil(c.measureText(text).width)+(selected?18:11),height,occupied,w,h,selected)
    let box=tryFit()
    if(!box){
      text=name+(selected?' '+distance(d):'')
      box=tryFit()
    }
    // An edge contact may be behind the radar, status tapes or touch
    // controls. Retain its identity/range in the gap above the commands
    // instead of drawing a long leader across the aiming line.
    const docked=!box&&selected&&!!pilot
    if(docked){
      text=(pilot.locked?'锁定 ':'目标 ')+name+'  '+distance(d)
      box={x:m,y:h-(pilot.layout.touch?56:cam.mode==='track'?87:70),w:Math.ceil(c.measureText(text).width)+18,h:height}
      occupied.push(box)
    }
    if(!box)continue
    const dx=box.x-x,dy=box.y-y,dist=Math.hypot(dx,dy)
    if(!docked&&(Math.abs(dx)>3||Math.abs(dy)>p.r+30)){
      c.globalAlpha=selected?.85:.58
      c.beginPath();c.moveTo(x+dx*(p.r+3)/dist,y+dy*(p.r+3)/dist)
      c.lineTo(box.x,box.y);stroke(c,tint,1,1)
      c.globalAlpha=1
    }
    c.fillStyle=selected?'#101c2ce8':'#051424b3'
    const left=box.x-box.w/2,top=box.y-height/2
    c.fillRect(left,top,box.w,height)
    c.fillStyle=tint
    if(selected)c.fillRect(left,top,3,height)
    c.fillText(text,box.x,box.y)
  }
  c.restore()
}
