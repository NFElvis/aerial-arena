import {clamp,type Match} from '../core.ts'
import {chartRange} from '../contours.ts'
import {fleet} from '../fleet.ts'
import {arc,hudLayout,label,polygon,stroke,tau,type Context,type Layout} from '../hudCanvas.ts'
import {contact,Radar} from '../radar.ts'
import {tag,wingSlot} from './formation.ts'
import type {Raid,RaidCamera} from './types.ts'

const blue='#92e4ff',red='#ff9c83',paper='#f7faff',gold='#ffda88'
const tint=(s:Raid,id:number)=>s.sides![id]?blue:red
const angles={chase:'追尾',track:'跟拍',wide:'全景',portrait:'特写',missile:'跟拍'}
type Box={x:number,y:number,w:number,h:number}
type Edge={left:number,top:number}
type Frame={tick:number,p:{x:number,z:number}[]}

// RaidView resolves dead seats and may substitute a different missile.
// Use the rendered round, never a pending request or the first available ID.
export function subject15(s:Raid,cam:RaidCamera&{renderedProjectile?:number}){
  const q=cam.mode==='missile'&&cam.renderedProjectile!==undefined?
    s.projectiles.find(r=>r.kind==='chaser'&&r.id===cam.renderedProjectile):undefined
  const round=q&&s.p[q.owner]?q:undefined
  const id=round?.owner??cam.focus
  const aircraft=s.p[id],side=s.sides![id],slot=wingSlot(s.config,id)
  const roster=side?s.config.roster:s.config.redRoster
  const pilot=roster?.[slot-1]?.name?.trim()
  const unit=tag(s,id),{code,name:jet}=fleet[aircraft.jet],dead=!aircraft.life
  const view=round?'随弹'+(s.p[round.target]?' → '+tag(s,round.target):''):
    cam.mode==='chase'&&cam.cockpitView==='cockpit'?'座舱':angles[cam.mode]
  const title=pilot||code+' '+jet
  const subtitle=(pilot?jet+'  ·  '+view:round?view:view+'视角')+(dead?'  ·  出局':'')
  return {id,unit,title,subtitle,round,dead,color:side?blue:red}
}
type Subject=ReturnType<typeof subject15>

// The replay transport changes height with captions, highlights and width.
// Keep a free side lane on desktop. Otherwise dock above its actual top edge.
export function layout15(w:number,h:number,deck:Edge,radar:boolean,labels:boolean,lineup=0){
  const original=hudLayout(w,h,true),tiny=w<620||h<470
  const left=tiny?9:Math.round(clamp(w*.016,14,34))
  const cardW=Math.min(tiny?154:original.compact?184:210,w-2*left)
  const cardH=tiny?36:original.compact?41:48
  const side=deck.left>left+Math.max(cardW,original.radius*2+34)+9
  const bottom=Math.floor(side?h-Math.max(15,h*.028):Math.min(h-12,deck.top-9))
  const top=Math.max(w<910||h<530?82:114,lineup)
  const room=bottom-top
  const beside=labels&&radar&&room<original.radius*2+cardH+49
  const available=room-(!beside&&labels?cardH+8:0)
  const radius=radar?Math.max(0,Math.min(original.radius,Math.floor((available-32)/2))):0
  const visible=radius>=27
  const cx=left+radius+13
  const cy=bottom-(!beside&&labels?cardH+8:0)-radius-15
  const cardX=beside&&visible?cx+radius+20:left
  const card={left:cardX,top:bottom-cardH,width:Math.min(cardW,w-cardX-6),height:cardH}
  const scope:Layout={...original,rx:cx,ry:cy,radius,dense:original.dense||radius<60,compact:original.compact||radius<77}
  const boxes:Box[]=[]
  if(visible)boxes.push({x:cx,y:cy,w:radius*2+32,h:radius*2+34})
  if(labels)boxes.push({x:card.left+card.width/2,y:card.top+card.height/2,w:card.width,h:card.height})
  return {scope,card,visible,boxes,deckTop:deck.top}
}
type Positions=ReturnType<typeof layout15>

function identification(c:Context,who:Subject,b:Positions['card']){
  const {width:w,height:h}=b,small=h<42,chip=small?44:57
  c.save();c.translate(b.left,b.top)
  const field=c.createLinearGradient(0,0,w,0)
  field.addColorStop(0,'#04121ff5');field.addColorStop(1,'#07182bd2')
  c.fillStyle=field;c.fillRect(0,0,w,h)
  c.fillStyle=who.color;c.fillRect(0,0,3,h)
  c.fillStyle=who.color+'19';c.fillRect(3,0,chip-3,h)
  label(c,who.unit,chip/2+2,h/2,small?14:18,who.color,'center',false,false)
  const x=chip+9,space=w-x-6
  const sz=small?12:15
  c.font='600 '+sz+'px "Microsoft YaHei UI",system-ui'
  let text=who.title
  if(c.measureText(text).width>space){
    const letters=Array.from(text)
    while(letters.length>1&&c.measureText(letters.join('')+'…').width>space)letters.pop()
    text=letters.join('')+'…'
  }
  label(c,text,x,h*.3,sz,paper,'left',false,false,space)
  label(c,who.subtitle,x,h*.735,small?10.5:12,who.dead||who.round?gold:'#c4d6e1','left',false,false,space)
  c.restore()
}

// Separate crowded symbols, not the contact coordinates. Occupied positions
// include the centre arrow. Out-of-range aircraft stay on the outer ring.
type Mark={x:number,y:number,edge:boolean}
export function spread15<T extends Mark>(marks:T[],r:number,dot:number){
  const filled=[{x:0,y:0}]
  const free=(x:number,y:number)=>filled.every((b,i)=>
    (x-b.x)**2+(y-b.y)**2>=(dot*(i?1.83:2.58))**2)
  return marks.map(m=>{
    let {x,y}=m
    if(!free(x,y)){
      const bearing=Math.atan2(y,x),range=Math.hypot(x,y)
      let best=Infinity
      for(let k=0;k<=6;k++){
        const d=m.edge?r-7:Math.min(r-6,Math.max(dot*2.6,range+k*dot*.8))
        const steps=Math.max(8,Math.round(tau*d/dot))
        for(let j=0;j<steps;j++){
          const a=bearing+j*tau/steps,px=d*Math.cos(a),py=d*Math.sin(a)
          const gap=(px-m.x)**2+(py-m.y)**2
          if(gap<best&&free(px,py)){x=px;y=py;best=gap}
        }
        if(m.edge||d>=r-6||best<(d-range+dot*.8)**2)break
      }
    }
    filled.push({x,y})
    return {...m,x,y,origin:m}
  })
}

export class Spectator15{
  private radar=new Radar()
  private history:Frame[]=[]
  private deck?:HTMLElement
  private lineup?:HTMLElement
  private key=''
  private edge:Edge={left:0,top:0}
  private rosterBottom=0
  private observer?:ResizeObserver
  private notice=''
  private until=0
  reset(){
    this.history=[]
    this.notice='';this.until=0
  }
  sample(s:Raid){
    if(!s.network)return
    if(s.tick%12===0){
      if(s.tick<=(this.history.at(-1)?.tick??-1))this.history=[]
      this.history.push({tick:s.tick,p:s.p.map(a=>({x:a.x,z:a.z}))})
      if(this.history.length>21)this.history.shift()
    }
    const lost=s.events.filter(e=>e.type==='kill'||e.type==='crash')
    if(lost.length){
      this.notice=lost.map(e=>e.type==='crash'?tag(s,e.target)+' '+(e.detail??'坠毁'):
        tag(s,e.actor)+(s.sides![e.actor]===s.sides![e.target]?' 误击 ':' 击落 ')+tag(s,e.target)).join('　·　')
      this.until=s.tick+142
    }
  }
  loss(tick:number){return tick<this.until?this.notice:''}
  layout(canvas:HTMLCanvasElement,radar:boolean,labels:boolean,replay:boolean){
    if(!this.deck){
      const root=canvas.getRootNode() as Document|ShadowRoot
      this.deck=root.getElementById('deck')??undefined
      this.lineup=root.getElementById('show13Lineup')??undefined
      if(this.deck&&typeof ResizeObserver!=='undefined'){
        this.observer=new ResizeObserver(()=>{this.key=''})
        this.observer.observe(this.deck)
        if(this.lineup)this.observer.observe(this.lineup)
      }
    }
    const d=this.deck,lineup=this.lineup&&!this.lineup.hidden?this.lineup:undefined
    const key=[innerWidth,innerHeight,d?.className,d?.hidden,!!lineup,replay].join('/')
    if(key!==this.key){
      this.key=key
      this.edge=d&&!d.hidden?d.getBoundingClientRect():{left:innerWidth,top:innerHeight}
      this.rosterBottom=lineup?lineup.getBoundingClientRect().bottom+6:0
    }
    return layout15(innerWidth,innerHeight,this.edge,radar,labels,this.rosterBottom)
  }
  draw(c:Context,s:Raid,who:Subject,pos:Positions,labels:boolean,relief?:Float32Array){
    if(labels)identification(c,who,pos.card)
    if(!pos.visible)return
    const {id,round:q}=who,{scope}=pos,{rx,ry,radius:r}=scope
    const a=s.p[id]
    const origin=q?{...a,x:q.x,y:q.y,z:q.z,yaw:Math.atan2(-q.dx,-q.dz),vx:q.dx*q.pace*60,vz:q.dz*q.pace*60}:a
    // The cup radar's solo projection supplies its original relief,
    // boundary, compass, range and centre arrow. Add formation contacts
    // below without reusing the two-seat radar's implicit 1-id opponent.
    const local={tick:s.tick,p:[origin,origin],free:true,sight:null} as Match
    this.radar.draw(c,local,0,[],scope,false,relief)
    const scale=r/chartRange(a.map)
    c.save();c.translate(rx,ry)
    c.save();c.beginPath();c.arc(0,0,r-1,0,tau);c.clip();c.rotate(origin.yaw)
    for(const [i,b] of s.p.entries()){
      if(!b.life)continue
      let x=b.x,z=b.z
      for(let n=this.history.length-1;n>=0;n--){
        const frame=this.history[n],p=frame.p[i],age=s.tick-frame.tick
        if(age<=0)continue
        if(!p||age>240||Math.hypot(p.x-x,p.z-z)>180)break
        c.globalAlpha=.74*(1-age/240)
        c.beginPath();c.moveTo((x-origin.x)*scale,(z-origin.z)*scale)
        c.lineTo((p.x-origin.x)*scale,(p.z-origin.z)*scale)
        stroke(c,tint(s,i),1.8)
        x=p.x;z=p.z
      }
    }
    c.restore()
    const dot=scope.compact?Math.min(5.3,r*.109):7*scope.unit
    const marks=spread15(s.p.flatMap((b,i)=>!b.life||!q&&i===id?[]:
      [{...contact(origin,b,r),i,angle:origin.yaw-b.yaw}]),r,dot)
    const used=[{x:0,y:0},...marks]
    for(const m of marks){
      if(Math.hypot(m.x-m.origin.x,m.y-m.origin.y)<dot)continue
      c.beginPath();c.moveTo(m.x,m.y);c.lineTo(m.origin.x,m.origin.y)
      stroke(c,tint(s,m.i)+'aa',1)
    }
    for(const m of marks){
      const {x,y,i,angle}=m,color=tint(s,i)
      c.save();c.translate(x,y);c.rotate(angle)
      polygon(c,[[0,-dot*1.17],[dot*.8,dot*.86],[0,dot*.47],[-dot*.8,dot*.86]])
      c.lineJoin='round';c.fillStyle=color;c.fill();stroke(c,'#f3f7ff',.9,1.85)
      c.restore()
      if(m.edge){
        const turn=Math.atan2(y,x)
        arc(c,0,0,r,turn-.071,turn+.071,color,3)
      }
      if(r<46||s.p.length===2)continue
      for(const [dx,dy] of [[1,0],[-1,0],[0,-1],[0,1],[1,-1],[-1,1],[-1,-1],[1,1]]){
        const px=x+dx*(dot+6),py=y+dy*(dot+5)
        if(Math.hypot(px,py)>r-4||used.some(p=>Math.hypot(px-p.x,py-p.y)<dot+4))continue
        label(c,String(wingSlot(s.config,i)),px,py,11,color,'center',true)
        used.push({x:px,y:py});break
      }
    }
    if(who.dead&&!q){
      arc(c,0,0,9,0,tau,gold,1.5,'#281512')
      c.beginPath();c.moveTo(-4,-4);c.lineTo(4,4);c.moveTo(-4,4);c.lineTo(4,-4);stroke(c,gold,1.9)
    }else arc(c,0,0,dot*1.67,0,tau,q?gold:who.color,1.55)
    c.restore()
  }
}
