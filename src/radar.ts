import {boundaryState,drawBoundaryChart} from './boundary.ts'
import {HZ,type Match,type Slot,type Plane} from './core.ts'
import {lastContact,memorySeconds} from './sight.ts'
import {chartOffset,chartRange,TerrainChart} from './contours.ts'
import {arc,segment,label,polygon,stroke,tau,phosphor,white,amber,coral,skyBlue,type Context,type Layout} from './hudCanvas.ts'

type Location=Pick<Plane,'x'|'z'>
type Origin=Location&Pick<Plane,'yaw'|'map'>

// Clamp only the marker, not the underlying distance or the terrain.
export function contact(a:Origin,b:Location,radius:number){
  const range=chartRange(a.map)
  const {x,y}=chartOffset(b.x-a.x,b.z-a.z,a.yaw)
  const distance=Math.hypot(x,y),scale=Math.min(radius/range,(radius-7)/Math.max(1,distance))
  return {x:x*scale,y:y*scale,edge:distance>range,distance}
}

function trace(g:Context,s:Match,history:Match[],id:Slot,origin:Origin,k:number,col:string,since=0){
  const n=HZ*4,interval=12
  const a=s.p[id]
  let px=(a.x-origin.x)*k,py=(a.z-origin.z)*k
  // Join nearby samples in one path per fade step, keeping the old
  // trail resolution on tight turns and stopping at discontinuities.
  let pending=false
  for(let age=interval;age<=n&&s.tick-age>=since;age+=interval){
    const prev=history[s.tick-age]?.p[id]
    if(!prev||prev.map!==a.map)break
    const x=(prev.x-origin.x)*k,y=(prev.z-origin.z)*k
    if((x-px)**2+(y-py)**2>(k*180)**2)break
    if(!pending){
      g.globalAlpha=.7*(1-(age+interval)/n)
      g.beginPath();g.moveTo(px,py)
      pending=true
    }
    g.lineTo(x,y)
    if(age%(4*interval)===0){stroke(g,col,2);pending=false}
    px=x;py=y
  }
  if(pending)stroke(g,col,2)
  g.globalAlpha=1
}

function chevron(g:Context,x:number,y:number,angle:number,size:number,color:string){
  g.save();g.translate(x,y);g.rotate(angle);g.scale(size,size)
  polygon(g,[[0,-1.18],[.79,.86],[0,.5],[-.79,.86]])
  g.lineJoin='round';g.fillStyle=color;g.fill()
  stroke(g,'#f6f8ff',1/size,2.5/size)
  g.restore()
}

export class Radar{
  private terrain?:TerrainChart
  private ticks?:{r:number,steps:number,path:Path2D}
  private rim(g:Context,r:number,steps:number){
    if(this.ticks?.r===r&&this.ticks.steps===steps){
      stroke(g,'#f0f4fcdb',1,0,this.ticks.path)
      return
    }
    const path=typeof Path2D==='undefined'?undefined:new Path2D()
    if(!path)g.beginPath()
    for(let i=0;i<steps;i++){
      const ang=i*tau/steps,c=Math.cos(ang),d=Math.sin(ang)
      const len=i%(steps/4)===0?7:i%(steps/12)===0?4.7:2
      segment(path??g,r*c,r*d,(r-len)*c,(r-len)*d)
    }
    if(path)this.ticks={r,steps,path}
    stroke(g,'#f0f4fcdb',1,0,path)
  }
  draw(g:Context,s:Match,id:Slot,history:Match[],layout:Layout,masked:boolean,relief?:Float32Array,panel=false){
    const {rx:x,ry:y,radius:r,compact,dense,unit}=layout
    const a=s.p[id],b=s.p[1-id],range=chartRange(a.map),k=r/range
    const color=id===0?coral:skyBlue,unitSize=compact?1:unit
    const dot=compact?5.4:7.1*unit
    g.save()
    g.translate(x,y)
    if(!panel){
      arc(g,0,0,r+3,0,tau,'#c9d7ea64',1,'#111524b9')
      arc(g,0,0,r,0,tau,'#232a3aae',1,'#10192a94')
    }
    if(relief&&typeof document!=='undefined'){
      // The rectangular panel needs extra ground at the corners during a turn.
      this.terrain??=new TerrainChart(undefined,panel?416:256)
      this.terrain.draw(g,a,0,0,r,relief,panel)
    }
    const edge=boundaryState(a)
    if(edge.clearance<range*(panel?2:1)||edge.approaching)
      drawBoundaryChart(g,a,edge,0,0,r,range,edge.urgent?coral:amber,panel)
    g.save();g.beginPath();g.arc(0,0,r-1,0,tau);g.clip()
    g.rotate(a.yaw)
    trace(g,s,history,id,a,k,phosphor)
    // Neither the overlay nor the cockpit screen may replay a hidden path.
    if(!s.free&&!masked)trace(g,s,history,(1-id) as Slot,a,k,color,s.sight?.since??s.tick)
    g.restore()
    g.beginPath()
    for(const d of [-1,1]){
      segment(g,0,10*d,0,d*r)
      segment(g,10*d,0,r*d,0)
    }
    stroke(g,'#dce6ff6f',1)
    g.setLineDash([3,4]);arc(g,0,0,r*.5,0,tau,'#e0e9f7ae',1)
    g.setLineDash([])
    if(!panel)this.rim(g,r,dense?24:72)
    arc(g,0,0,r,0,tau,panel?'#c9d9f27f':'#f0f5ffbb',panel?.85:1.25)
    g.beginPath();segment(g,-4,-r-5,0,-r+1);g.lineTo(4,-r-5)
    stroke(g,white,1.8,1)
    const north=chartOffset(0,-(r+(panel?7:12)*unitSize),a.yaw)
    // The north index lives outside the contact area, including head-on passes.
    const crowded=Math.abs(north.x)<37*unitSize&&north.y>0&&!dense
    label(g,'N',north.x,crowded?r-15*unitSize:north.y,compact?11:13*unit,white,'center',true)
    if(!dense&&!panel){
      const boxWidth=61*unitSize
      g.fillStyle='#101827da';g.fillRect(-boxWidth*.5,r-9*unitSize,boxWidth,18*unitSize)
      label(g,(range/1000).toFixed(1)+' km',0,r+unitSize,12*unitSize,phosphor,'center',true,false)
    }
    chevron(g,0,0,0,dot*1.15,phosphor)
    if(masked){
      const last=lastContact(s,id)
      if(last){
        const p=contact(a,last,r)
        g.save()
        g.globalAlpha=1-.8*last.age/memorySeconds
        g.setLineDash([3,2])
        arc(g,p.x,p.y,6,0,tau,amber,1.8)
        g.restore()
      }
    }else if(!s.free){
      const p=contact(a,b,r)
      if(p.edge){
        g.save();g.rotate(Math.atan2(p.x,-p.y));g.beginPath()
        segment(g,-6,-r+1,0,-r-6);g.lineTo(6,-r+1)
        stroke(g,color,2.5,1.7);g.restore()
      }
      // During a close pass the locations may coincide. Keep both symbols legible.
      if(Math.hypot(p.x,p.y)<dot*1.75){
        arc(g,0,0,dot*1.72,0,tau,color,2)
      }else{
        chevron(g,p.x,p.y,a.yaw-b.yaw,dot,color)
      }
    }
    g.restore()
  }
}
