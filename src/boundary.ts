import {EDGE,clamp,type Plane} from './core.ts'

export const noticeSeconds=10,turnSeconds=4
type Track=Pick<Plane,'x'|'z'|'vx'|'vz'>

// The shortest clearance is useful for the map, but is not the flight
// distance. Intersect the horizontal velocity ray with the actual circle.
// The result depends only on this frame, including during a replay seek.
export function boundaryState(a:Track){
  const r=Math.hypot(a.x,a.z),clearance=EDGE-r
  const speed=Math.hypot(a.vx,a.vz),dot=a.x*a.vx+a.z*a.vz
  const outside=clearance<0
  let distance=Infinity,seconds=Infinity
  // Keep shallow passes that initially drift inwards but will cross the
  // curve again in seconds. A sign check here flickers around a tangent.
  if(!outside&&speed>1){
    const along=dot/speed
    distance=Math.sqrt(clearance*(EDGE+r)+along*along)-along
    seconds=distance/speed
  }
  const approaching=seconds<=noticeSeconds
  const urgent=outside||seconds<=turnSeconds
  // The component of the inward vector to the right of the current
  // ground track. Don't choose a side for a nearly head-on approach.
  const side=a.x*a.vz-a.z*a.vx
  const turn=approaching&&Math.abs(side)>.18*r*speed?Math.sign(side):0
  // Fade the physical markings around the edge even on a parallel pass.
  const opacity=Math.max(clamp((2200-Math.abs(clearance))/1300,0,1),clamp((12-seconds)/3,0,1))
  return {clearance,distance,seconds,approaching,urgent,outside,inbound:dot<0,turn,opacity}
}
export type BoundaryState=ReturnType<typeof boundaryState>

export function boundaryLabel(b:BoundaryState){
  if(b.outside)return '界外  '+Math.ceil(-b.clearance)+' 米'
  if(!b.approaching)return ''
  const meters=b.distance>=1000?(b.distance/1000).toFixed(2)+' 公里':Math.ceil(b.distance)+' 米'
  const time=b.seconds<1?'不足 1 秒':'约 '+Math.round(b.seconds)+' 秒'
  return '前方边界  '+meters+'  ·  '+time
}

// Draw the same circle on a heading-up chart or a north-up overview. Shade
// only the outside so the playable side is clear even with a tiny arc.
export function drawPerimeter(g:CanvasRenderingContext2D,cx:number,cy:number,scale:number,span:number,color:string){
  const r=EDGE*scale
  if(Math.hypot(cx,cy)+Math.SQRT2*span<r-2)return
  g.save()
  g.shadowColor='transparent'
  g.beginPath()
  g.rect(-span,-span,span*2,span*2)
  g.moveTo(cx+r,cy);g.arc(cx,cy,r,0,2*Math.PI)
  g.fillStyle='#ff652630';g.fill('evenodd')
  g.beginPath();g.arc(cx,cy,r,0,2*Math.PI)
  g.strokeStyle='#341709bf';g.lineWidth=4;g.stroke()
  g.strokeStyle=color;g.lineWidth=2;g.stroke()
  g.restore()
}

export function drawBoundaryChart(g:CanvasRenderingContext2D,a:Plane,b:BoundaryState,x:number,y:number,r:number,range:number,color:string,panel=false){
  const scale=r/range,cx=-a.x*scale,cy=-a.z*scale
  g.save();g.translate(x,y)
  if(!panel){g.beginPath();g.arc(0,0,r-1,0,Math.PI*2);g.clip()}
  g.rotate(a.yaw)
  drawPerimeter(g,cx,cy,scale,panel?r*2:r,color)
  g.shadowColor='transparent'
  if(b.approaching&&b.distance*scale>9){
    // The marker stays on the true crossing point. Clip a long course
    // at the chart rim instead of moving the boundary or the marker.
    const dx=a.vx*b.seconds*scale,dy=a.vz*b.seconds*scale
    g.strokeStyle=color;g.lineWidth=1.6;g.setLineDash([4,3])
    g.beginPath();g.moveTo(0,0);g.lineTo(dx,dy);g.stroke()
    g.setLineDash([])
    g.save();g.translate(dx,dy);g.rotate(-a.yaw+Math.PI/4)
    g.fillStyle='#172332';g.fillRect(-3,-3,6,6);g.strokeRect(-3,-3,6,6)
    g.restore()
  }
  if(b.outside||b.approaching){
    g.setLineDash([])
    g.rotate(Math.atan2(cy,cx))
    g.beginPath();g.moveTo(13,-5);g.lineTo(20,0);g.lineTo(13,5)
    g.strokeStyle='#fff4cd';g.lineWidth=2.5;g.stroke()
  }
  g.restore()
}
