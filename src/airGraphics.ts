import {HZ,type Match} from './core.ts'
import {sides} from './contestRules.ts'
import {mapTrail,type Overhead} from './overhead.ts'

const team=['#7adfff','#ff9375']
function surface(canvas:HTMLCanvasElement,width:number,height:number){
  const g=canvas.getContext('2d')!
  const d=Math.min(window.devicePixelRatio||1,2)
  if(canvas.width!==Math.round(width*d)||canvas.height!==Math.round(height*d)){
    canvas.width=Math.round(width*d);canvas.height=Math.round(height*d)
  }
  g.setTransform(d,0,0,d,0,0)
  g.clearRect(0,0,width,height)
  return g
}

// Only the recorded trail behind the current aircraft is drawn. Use the
// existing top camera's projection so the line and the 3D jet always meet.
export function routes(canvas:HTMLCanvasElement,s:Match,frames:Match[],layout:Overhead,names:string[]){
  const {width:w,height:h,labels,compact}=layout
  const g=surface(canvas,w,h),unit=Math.max(.8,Math.min(1.65,w/1250,h/740))
  g.save()
  g.fillStyle='rgba(5,22,37,.22)';g.fillRect(0,0,w,h)
  const grid=Math.max(44,layout.ruler/layout.mpp)
  g.strokeStyle='rgba(168,227,255,.095)';g.lineWidth=1;g.beginPath()
  for(let x=(w*.5-layout.cx/layout.mpp)%grid;x<w;x+=grid){g.moveTo(x,0);g.lineTo(x,h)}
  for(let y=(h*.5-layout.cz/layout.mpp)%grid;y<h;y+=grid){g.moveTo(0,y);g.lineTo(w,y)}
  g.stroke()
  // Soft contrast below the paths keeps the two colours legible over snow.
  g.lineCap='round';g.lineJoin='round'
  for(const id of sides){
    const path=mapTrail(s,frames,id,layout,9)
    for(let k=path.length-1;k>0;k-=4){
      g.globalAlpha=1-.88*k/path.length
      g.beginPath();g.moveTo(path[k].x,path[k].y)
      for(let j=k-1;j>=Math.max(k-4,0);j--)g.lineTo(path[j].x,path[j].y)
      g.lineWidth=5.4*unit;g.strokeStyle='#011121a3';g.stroke()
      g.lineWidth=2.6*unit;g.strokeStyle=team[id];g.stroke()
    }
    g.globalAlpha=1
    const {x,y}=layout.points[id]
    g.beginPath();g.arc(x,y,layout.length*.64,0,2*Math.PI)
    g.lineWidth=1.7*unit;g.strokeStyle=team[id];g.stroke()
  }
  for(const id of sides){
    const {x,y,w:width,h:height}=labels[id],p=s.p[id],pad=compact?6:10
    g.fillStyle='#041325e8';g.fillRect(x,y,width,height)
    g.fillStyle=team[id];g.fillRect(x,y,3,height)
    g.font='bold '+(compact?12:15)+'px "Microsoft YaHei",sans-serif'
    g.fillText(names[id],x+pad,y+height*.45,width-2*pad)
    g.fillStyle='#f3faff';g.font=(compact?10:12)+'px Consolas,monospace'
    g.fillText(Math.round(p.y)+' m  /  '+Math.round(p.speed*3.6)+' km/h',x+pad,y+height*.83,width-2*pad)
  }
  g.restore()
}

export function healthTrace(canvas:HTMLCanvasElement,frames:Match[],from:number,pivot?:number){
  const w=540,h=68,g=surface(canvas,w,h),end=frames.length-1
  const x=(i:number)=>5+(w-10)*(i-from)/Math.max(1,end-from)
  const y=(v:number)=>h-5-v*(h-10)/100
  g.lineWidth=1;g.strokeStyle='#adccec38'
  for(const hp of [0,50,100]){
    g.beginPath();g.moveTo(0,y(hp));g.lineTo(w,y(hp));g.stroke()
  }
  g.lineCap='round';g.lineJoin='round'
  for(const id of sides){
    g.strokeStyle=team[id];g.fillStyle=team[id];g.lineWidth=2.6
    g.beginPath()
    let prev=frames[from].p[id].life
    g.moveTo(x(from),y(prev))
    for(let i=from+1;i<=end;i++){
      const cur=frames[i].p[id].life
      if(cur===prev)continue
      g.lineTo(x(i),y(prev));g.lineTo(x(i),y(cur));prev=cur
    }
    g.lineTo(x(end),y(prev));g.stroke()
    g.beginPath();g.arc(x(end),y(prev),4,0,Math.PI*2);g.fill()
  }
  if(pivot!==undefined&&pivot<end-HZ*.5){
    g.strokeStyle='#ffce8c';g.lineWidth=2;g.setLineDash([4,3])
    g.beginPath();g.moveTo(x(pivot),0);g.lineTo(x(pivot),h);g.stroke()
    g.setLineDash([])
  }
}
