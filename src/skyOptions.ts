// The legacy game and the raid have different offline pages. file: storage
// can be separate even on the same machine. Carry just these public options
// along the built-in links, without copying archives, programs or profiles.
export type SkyOptions={enabled:boolean,protect:boolean,sensitivity:number,raw:boolean}
export function readSky(query:URLSearchParams):SkyOptions{
  function get(name:string,fallback:string){
    const value=query.get('sky_'+name)
    if(value!==null)return value
    try{return localStorage.getItem('aa1.r121.'+name)??localStorage.getItem('aa1.'+name)??fallback}
    catch{return fallback}
  }
  const v=Number(get('sens','1'))
  return {enabled:get('orbit','1')!=='0',protect:get('lowAssist','0')==='1',
    sensitivity:Number.isFinite(v)&&v>=.4&&v<=2?v:1,raw:get('rawMouse','1')!=='0'}
}
const settings=(o:SkyOptions)=>({orbit:+o.enabled,lowAssist:+o.protect,sens:o.sensitivity,rawMouse:+o.raw})
export function saveSky(o:SkyOptions){
  try{for(const [k,v] of Object.entries(settings(o)))localStorage.setItem('aa1.r121.'+k,String(v))}catch{}
}
export function switchArena(path:string,o:SkyOptions,go:Record<string,string>={}){
  const url=new URL(path,location.href)
  for(const [k,v] of Object.entries(settings(o)))url.searchParams.set('sky_'+k,String(v))
  for(const [k,v] of Object.entries(go))url.searchParams.set(k,v)
  if(new URLSearchParams(location.search).get('silent')==='1')url.searchParams.set('silent','1')
  saveSky(o)
  location.assign(url.href)
}
