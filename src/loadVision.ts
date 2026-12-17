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
  // An exposure change from the top, not a second copy of the impact flash.
  if(red>dark){
    const film=g.createLinearGradient(0,0,0,h)
    film.addColorStop(0,'rgba(98,19,30,'+.49*red+')')
    film.addColorStop(.58,'rgba(133,41,42,'+.18*red+')')
    film.addColorStop(1,'rgba(99,20,41,'+.09*red+')')
    g.save();g.fillStyle=film;g.fillRect(0,0,w,h);g.restore()
    return
  }
  // Dim the middle distance progressively. The central sight remains clear
  // even under a sustained pull, with the same onset and recovery as before.
  const shade='2,5,10',alpha=.8*dark
  g.save()
  g.translate(w/2,h/2);g.scale(w/2,h/2)
  const edge=g.createRadialGradient(0,0,.48-.18*dark,0,0,1.14)
  edge.addColorStop(0,'rgba('+shade+',0)')
  edge.addColorStop(.36,'rgba('+shade+','+alpha*.23+')')
  edge.addColorStop(.72,'rgba('+shade+','+alpha*.69+')')
  edge.addColorStop(1,'rgba('+shade+','+alpha+')')
  g.fillStyle=edge;g.fillRect(-1,-1,2,2)
  g.restore()
}
