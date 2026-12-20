import {OrthographicCamera} from 'three'
import {clamp,HZ,type Match,type Plane,type Slot} from './core.ts'

type Point={x:number,y:number}
export type MapLabel=Point&{w:number,h:number,side:number}
export type Overhead=ReturnType<typeof overview>

// Leave the title, replay controls and a margin around both airframes clear.
// X and Z have the same scale on screen, irrespective of the two altitudes.
export function overview(s:Match,history:Match[],width:number,height:number,wide=false){
  const [a,b]=s.p,short=Math.min(width,height)
  const compact=height<510||width<600
  const top=Math.min(height*.23,compact?76:clamp(height*.19,112,164))
  const bottom=Math.min(height*.38,compact?(width<500?172:136):clamp(height*.254,178,240))
  const spanY=Math.max(1,height-top-bottom)
  const spanX=Math.max(1,width-2*Math.min(width*.2,clamp(short*.17,57,152)))
  const gapX=s.free?0:b.x-a.x,gapZ=s.free?0:b.z-a.z
  const required=Math.hypot(gapX/spanX,gapZ/spanY)
  // Smooth the contraction at a merge using only recorded poses. Rewinding
  // or changing the selected pilot cannot change the framing of a given tick.
  let recent=required,total=1
  if(!s.free){
    for(let i=1;i<=HZ*2;i+=4){
      const past=history[s.tick-i]??history[0]
      if(!past)break
      const [blue,red]=past.p
      const weight=(1-i/(HZ*2))**2
      recent+=weight*Math.hypot((blue.x-red.x)/spanX,(blue.z-red.z)/spanY)
      total+=weight
    }
  }
  const floor=(s.free?540+(a.speed-170)*1.25:655)/Math.max(short,1)
  const autoMpp=Math.hypot(floor,Math.max(required,recent/total))
  const mpp=autoMpp*(wide?1.55:1)
  const cx=a.x+gapX*.5,cz=a.z+gapZ*.5+(bottom-top)*.5*mpp
  const project=(unit:Pick<Plane,'x'|'z'>):Point=>({
    x:width*.5+(unit.x-cx)/mpp,y:height*.5+(unit.z-cz)/mpp
  })
  const points=[project(a),project(b)]
  // Keep the tactical silhouettes readable as the pilots separate. Size
  // them once at automatic framing, never in response to the zoom switch.
  const separation=Math.hypot(gapX,gapZ)/autoMpp
  const autoLength=s.free?clamp(short*.133,43,115):
    clamp(short*.076,27,74)*(.62+.38*clamp((separation-28)/86,0,1))
  const scale=Math.max(1,autoLength*autoMpp/18)
  // Labels and picking follow the projected length in the selected view.
  const length=18*scale/mpp
  // Both models get the same display-only lift, keeping their vertical order
  // while the magnified wings clear the terrain. It has no effect on X/Z.
  // Keep the map camera and enlarged aircraft above the terrain. Some
  // fjord summits exceed 4 km, including ridges outside the playable circle.
  const deck=a.map==='coast'?600:a.map==='fjord'||a.map==='pillars'?4750:2500
  const lift=Math.max(0,deck+scale*10-Math.min(a.y,s.free?a.y:b.y))
  const padding=compact?7:14
  const labelW=compact?Math.min(97,width*.32):145,labelH=compact?33:42
  const yMin=Math.min(height*.175,compact?52:84)
  const yMax=Math.max(yMin,height-Math.min(height*.36,compact?(width<500?138:103):136)-labelH)
  const radius=.62*length+8
  const offset=radius+(compact?1:5)
  // Try the two natural sides first. If the edge of a small display forces
  // the labels inward, allow a second row, clear of both heading arrows.
  function choices(id:Slot){
    const p=points[id],other=points[1-id]
    const preference=s.free?1:Math.abs(p.x-width*.5)>3?Math.sign(p.x-width*.5):id===0?-1:1
    const options:{box:MapLabel,cost:number}[]=[]
    for(const side of [preference,-preference]){
      const left=p.x+side*offset-(side<0?labelW:0)
      const x=clamp(left,padding,width-labelW-padding)
      const mid=p.y-labelH*.5
      for(const target of [mid,Math.min(p.y,other.y)-radius-labelH,Math.max(p.y,other.y)+radius]){
        const y=clamp(target,yMin,yMax)
        const cost=(side===preference?0:26)+Math.abs(left-x)*2+Math.abs(mid-y)
        const covers=(q:Point)=>Math.hypot(q.x-clamp(q.x,x,x+labelW),q.y-clamp(q.y,y,y+labelH))<radius-.01
        options.push({box:{x,y,w:labelW,h:labelH,side},cost:cost+(covers(p)||!s.free&&covers(other)?1e5:0)})
      }
    }
    return options
  }
  const blue=choices(0),red=s.free?[blue[0]]:choices(1)
  let best=Infinity,labels=[blue[0].box,red[0].box]
  for(const a of blue)for(const b of red){
    const clash=!s.free&&Math.abs(a.box.x-b.box.x)<labelW+6&&Math.abs(a.box.y-b.box.y)<labelH+6
    const cost=a.cost+b.cost+(clash?1e6:0)
    if(cost<best){best=cost;labels=[a.box,b.box]}
  }
  const meters=mpp*Math.min(width*.165,117)
  const unit=10**Math.floor(Math.log10(meters))
  const ruler=unit*(meters/unit>=5?5:meters/unit>=2?2:1)
  const crossing=s.free?null:crossingStatus(s,history)
  return {width,height,compact,cx,cz,project,mpp,points,length,scale,lift,labels,ruler,wide,crossing}
}

// Keep the closest pass visible long enough to read at normal speed, even
// when two ground tracks coincide for only a single frame. No future data.
export function crossingStatus(s:Match,history:Match[]){
  let nearest=125**2,delta=0,age=-1
  for(let i=0;i<=HZ*1.5;i++){
    const frame=i===0?s:history[s.tick-i]
    if(!frame)break
    const [a,b]=frame.p
    const d2=(a.x-b.x)**2+(a.z-b.z)**2
    if(d2<nearest){nearest=d2;delta=Math.round(a.y-b.y);age=i}
  }
  if(age<0)return null
  return {delta,alpha:clamp((125-Math.sqrt(nearest))/48,0,1)*clamp((1.5-age/HZ)*4,0,1)}
}

export function placeOverhead(cam:OrthographicCamera,frame:Overhead,s:Match){
  const {cx,cz,mpp,width,height}=frame
  cam.left=-width*mpp*.5;cam.right=-cam.left
  cam.bottom=-height*mpp*.5;cam.top=-cam.bottom
  const altitude=Math.max(s.p[0].y,s.free?0:s.p[1].y)
  cam.position.set(cx,Math.max(2250,altitude+frame.lift+220+frame.scale*11),cz)
  cam.up.set(0,0,-1)
  cam.lookAt(cx,0,cz)
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
}

// A discontinuity in a practice flight indicates respawn. Never connect a
// missing replay frame, a future branch, or a respawn to the current pose.
export function mapTrail(s:Match,history:Match[],id:Slot,layout:Overhead,seconds=6){
  const path=[{...layout.points[id],tick:s.tick}]
  let prev=s.p[id]
  for(let age=s.tick%4||4;age<=HZ*seconds;age+=4){
    const older=history[s.tick-age]?.p[id]
    if(!older||Math.abs(older.y-prev.y)>50||Math.hypot(older.x-prev.x,older.z-prev.z)>50)break
    path.push({...layout.project(older),tick:s.tick-age})
    prev=older
  }
  return path
}

// Labels remain separate when both aircraft occupy the same map point.
export function pickOverhead(map:Overhead,x:number,y:number):Slot|null{
  let nearest:Slot|null=null,limit=Math.max(17,map.length*.63)
  for(const id of [0,1] as const){
    const box=map.labels[id]
    if(x>=box.x&&x<=box.x+box.w&&y>=box.y&&y<=box.y+box.h)return id
    const p=map.points[id],distance=Math.hypot(p.x-x,p.y-y)
    if(distance<limit){nearest=id;limit=distance}
  }
  return nearest
}
