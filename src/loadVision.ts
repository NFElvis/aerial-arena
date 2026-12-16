import {HZ,clamp,type Match,type Slot} from './core.ts'

// Read fixed simulation samples. A brief jolt alone cannot tint the screen.
// Keeping this out of Plane avoids changing what a program or a replay sees.
export function loadVision(history:Match[],tick:number,id:Slot){
  let dark=0,red=0
  for(let age=0;age<HZ;age+=3){
    const p=history[Math.floor(tick)-age]?.p[id]
    if(!p||p.respawned)break
    const weight=1-age/HZ
    dark+=weight*clamp((p.normalG-4.9)/3.6,0,1)
    red+=weight*clamp((-p.normalG-1.25)/2.55,0,1)
  }
  // A 1 s triangular window sampled at 20 Hz sums to 10.5.
  const intensity=(v:number)=>clamp((v-1.8)/8.7,0,1)
  return {dark:intensity(dark),red:intensity(red)}
}

export function drawLoadVision(g:CanvasRenderingContext2D,w:number,h:number,effect:ReturnType<typeof loadVision>){
  const {dark,red}=effect
  if(!dark&&!red)return
  const shade=red>dark?'121,12,17':'2,7,14'
  const alpha=Math.max(.52*red,.67*dark)
  g.save()
  g.translate(w/2,h/2);g.scale(w/2,h/2)
  const edge=g.createRadialGradient(0,0,.54,0,0,1.27)
  edge.addColorStop(0,'rgba('+shade+',0)')
  edge.addColorStop(.46,'rgba('+shade+','+alpha*.32+')')
  edge.addColorStop(1,'rgba('+shade+','+alpha+')')
  g.fillStyle=edge;g.fillRect(-1,-1,2,2)
  g.restore()
}
