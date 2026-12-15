// Pure presentation helpers. Never advance the match or the caller's RNG.
export function noiseStream(seed:number){
  return ()=>(((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/2147483648)-1
}
export const sine=Float32Array.from({length:4096},(_,i)=>Math.sin(Math.PI*2*i/4096))
export const sin=(cycles:number)=>sine[Math.floor(cycles*4096)&4095]

// Fractionally shift the two samples either side of a circular join towards
// their midpoint. Taper the shift back to zero over 2 ms per side. Unlike
// fading to silence or inserting a buffer, this keeps both energy and tempo.
export function joinLoop(channel:Float32Array,rate:number){
  const n=channel.length,edge=Math.min(Math.round(rate*.002),Math.floor(n/2))
  for(let i=edge-1;i>=0;i--){
    const j=n-1-i,u=.25+.25*Math.cos(Math.PI*i/edge)
    const v=channel[i],t=channel[j]
    channel[i]+=((i?channel[i-1]:t)-v)*u
    channel[j]+=((i?channel[j+1]:v)-t)*u
  }
}
