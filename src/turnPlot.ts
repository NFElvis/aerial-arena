import {arc,label,polygon,segment,stroke,tau,type Context,type Layout} from './hudCanvas.ts'
import type {TurnTrace} from './energyTour.ts'

// A north-up plan view for the two half-turns, in the normal radar slot.
// Fixed metre scale across the fleet. Draw only flown history up to the
// cursor, even when scrubbing back after both runs have reached the finish.
export function drawTurnPlot(g:Context,layout:Layout,tracks:TurnTrace,tick:number){
  const {rx,ry,radius:r}=layout
  const {trial,cup}=tracks
  const k=r/1200,u=r/95
  const cx=(cup[0].x+Math.max(trial.at(-1)!.x,cup.at(-1)!.x))*.5
  const cz=cup[0].z-390
  const now=Math.max(0,Math.floor(tick))
  g.save()
  g.translate(rx,ry)
  arc(g,0,0,r+2,0,tau,'#b6d3deae',1,'#0a1626d9')
  g.save()
  g.beginPath();g.arc(0,0,r,0,tau);g.clip()
  g.beginPath()
  for(let m=-1000;m<=1000;m+=500){
    segment(g,m*k,-r,m*k,r);segment(g,-r,m*k,r,m*k)
  }
  stroke(g,'#a6c7d32c',1)
  function path(track:TurnTrace['trial'],color:string,old:boolean){
    const end=Math.min(now,track.length-1),p=track[end]
    const x=(p.x-cx)*k,z=(p.z-cz)*k
    g.save()
    g.beginPath()
    for(let i=0;i<end;i+=4)g.lineTo((track[i].x-cx)*k,(track[i].z-cz)*k)
    g.lineTo(x,z)
    if(old)g.setLineDash([Math.max(3,u*5),Math.max(2,u*3)])
    stroke(g,color,Math.max(1.6,u*2.6))
    g.setLineDash([])
    if(end===track.length-1)arc(g,x,z,Math.max(2.6,4*u),0,tau,color,1.7,'#08111c')
    else {
      g.translate(x,z);g.rotate(p.course)
      const size=Math.max(.53,u)
      g.scale(size,size)
      polygon(g,[[0,-9],[6,6],[0,3],[-6,6]])
      g.fillStyle=color;g.fill()
      stroke(g,'#08111c',1)
    }
    g.restore()
  }
  path(cup,'#ffbb76',true)
  path(trial,'#88ecff',false)
  g.restore()
  if(r>=58){
    const y=.67*r
    label(g,'半圈航迹',0,-.79*r,Math.max(11,13*u),'#e2ecfa')
    g.beginPath()
    segment(g,-250*k,y,250*k,y)
    for(const x of [-250*k,250*k])segment(g,x,y-3*u,x,y+3*u)
    stroke(g,'#e2ecfa',1.3)
    label(g,'500 m',0,.82*r,Math.max(10,12*u),'#e2ecfa','center',true)
  }
  g.restore()
}
