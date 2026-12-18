import type {Arena} from './catalog.ts'
import {approaches} from './approaches.ts'
import {beacon,crossing,ground,obstacle} from './terrain.ts'
import {roof} from './regions.ts'

// A side elevation along the illustrated centreline. Never read the seed,
// either pilot's private offset or a live opponent. Keep the tallest sample
// in each column so a tower cannot disappear when the strip shrinks.
export function entryProfile(map:Arena,index:number){
  const [x,z,u,w,height]=approaches[map][index]
  const samples:number[]=[]
  const columns=320
  for(let j=0;j<columns;j++){
    let top=0
    for(let k=0;k<4;k++){
      const t=(j+(k+.5)/4)/columns
      const px=x+(u-x)*t,pz=z+(w-z)*t
      let h=ground(px,pz,map)
      if(map==='city'){
        const b=roof(px,pz,5)
        if(b>0)h=Math.max(h,b+5)
      }else if(map==='coast'){
        // The chart draws the upper outline. All four coast entries are
        // above bridge deck height. Actual underpasses stay open in flight.
        if(obstacle(px,crossing.deck,pz,map))h=Math.max(h,crossing.deck+7)
        if(obstacle(px,crossing.top,pz,map))h=Math.max(h,crossing.top+5)
        if(obstacle(px,beacon.y+55,pz,map)==='灯塔')h=Math.max(h,beacon.y+59)
      }
      top=Math.max(top,h)
    }
    samples.push(Math.ceil(top))
  }
  return {samples,height,blocked:samples.some(h=>h>height)}
}

export function profileStrip(profile:ReturnType<typeof entryProfile>){
  const {samples,height}=profile
  const scale=40/Math.max(500,height,...samples)
  const y=(h:number)=>(47-h*scale).toFixed(1)
  const level=y(height)
  const edge=samples.map((h,i)=>(i?'L':'M')+i+' '+y(h)).join('')
  const w=samples.length-1
  return '<svg viewBox="0 0 '+w+' 50" preserveAspectRatio="none" aria-hidden="true">'+
    '<defs><linearGradient id="ridgeFill" x1="0" y1="0" x2="0" y2="1">'+
    '<stop stop-color="#82c3cb" stop-opacity=".8"/><stop offset="1" stop-color="#5e95a9" stop-opacity=".25"/>'+
    '</linearGradient><clipPath id="aboveEntry"><rect width="'+w+'" height="'+level+'"/></clipPath></defs>'+
    '<path d="M0 17H'+w+' M0 32H'+w+' M0 47H'+w+'" fill="none" stroke="#b0d7df30" stroke-width=".7"/>'+
    '<path d="'+edge+'V49H0Z" fill="url(#ridgeFill)" stroke="#a4d3da" stroke-width=".75"/>'+
    '<path d="'+edge+'V49H0Z" clip-path="url(#aboveEntry)" fill="#ed8958" stroke="#ffc298" stroke-width="1.2"/>'+
    '<g transform="translate(0 '+level+')"><path d="M0 0H'+w+'" stroke="#ffcc9a" stroke-dasharray="4 3"/>'+
    '<path fill="#ffcc9a" d="M0 -3.5L7 0 0 3.5Z M'+w+' -3.5l-7 3.5 7 3.5Z"/></g></svg>'
}
