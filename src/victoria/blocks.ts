import {parcels,sites} from './data.ts'
import {decode,harbourHeight,toCity} from './ground.ts'

export type Building={
  x:number,z:number,w:number,d:number,h:number,base:number,kind:number,
  c:number,s:number,rx:number,rz:number,profile?:Int16Array,padded?:Int16Array,name?:string
}
function block(x:number,z:number,w:number,d:number,h:number,base:number,kind:number,a=0):Building{
  const c=Math.cos(a),s=Math.sin(a)
  return {x,z,w,d,h,base,kind,c,s,rx:(Math.abs(c)*w+Math.abs(s)*d)*.5,rz:(Math.abs(s)*w+Math.abs(c)*d)*.5}
}

// The spherical exhibition dome and the waterfront wheel are represented
// by the same arcs in the collision lookup and the scenery.
export const wheel={...block(867,549,6,55,67,4,29),name:'中环摩天轮'}
export const dome={...block(-289,-105,28,30,21,4,30),name:'太空馆'}
export const ferries=[
  [440,962],[449,876],[467,806],[-195,172],[404,1057],[300,1220],
  [-871,557],[-745,489],[-645,443],[-903,528]
].map(([x,z])=>({
  ...block(x,z,44,12.1,7.5,0,31),name:'靠泊渡轮'
}))

// A separable 11 x 11 maximum filter gives a constant-time clearance
// lookup even along the entire length of a convention-centre roof.
function expand(mask:Int16Array,w:number,d:number){
  const n=w+10,row=new Int16Array(n*d),out=new Int16Array(n*(d+10))
  for(let j=0;j<d;j++)for(let i=0;i<w;i++){
    const peak=mask[j*w+i]
    if(peak)for(let k=j*n+i;k<=j*n+i+10;k++)if(row[k]<peak)row[k]=peak
  }
  for(let i=0;i<row.length;i++){
    const peak=row[i]
    if(peak)for(let k=i;k<=i+10*n;k+=n)if(out[k]<peak)out[k]=peak
  }
  return out
}
const bin=48
const key=(x:number,z:number)=>x*1024+z
function buildHarbour(){
  // The axis-aligned landmark reservations are *not* collision boxes. Each
  // contains a 1 m projection of the actual occupied roofs and antennas.
  const landmarks=sites.map((k,i)=>{
    const {x,z,w,d,h,base,name}=k
    const profile=decode(k.profile,w,d)
    return {...block(x,z,w,d,h,base,10+i),name,profile,padded:expand(profile,w,d)}
  })

  // Low, fixed masses of the cultural waterfront. Dimensions match the
  // structures below the rooftop furniture. Positions are in Z4 coordinates.
  const harbourSites=[
    ['文化中心',33,-469,122,46,28],
    ['艺术馆',247,-373,73,23,17],
    ['海运大厦',-485,-530,155,32,21],
    ['客运码头',-618,-526,110,30,14],
    ['中环码头',-989,345,22,101,10],
    ['中环码头',-911,361,24,94,10],
    ['中环码头',-834,390,21,96,10],
    ['尖沙咀码头',-128,-327,34,55,11],
    ['会展长廊',330,885,139,42,18]
  ] as const
  const waterfrontSites:Building[]=harbourSites.map(([name,east,south,width,depth,rise],i)=>{
    const {x,z}=toCity(east,south)
    const base=Math.max(0,harbourHeight(x,z))
    return {...block(x,z,depth,width,base+rise,base,20+i),name}
  })
  // Join the narrow fingers in the source shoreline to real terminal
  // buildings. The harbour-side galleries also ground the large towers.
  for(const [x,z,w,d,height] of [
    [-853,402,24,199,8],[-750,376,24,158,8.6],[-644,330,24,155,8.2],
    [423,1092,153,22,8.1],[398,1179,126,23,9.1],[376,1260,132,22,8.4],
    [348,1338,121,20,9.4],[319,1421,137,20,8.3],[303,1505,115,19,7.75],
    [281,1834,162,24,8],[258,1909,156,23,7.8]
  ]){
    const base=Math.max(0,harbourHeight(x,z))
    waterfrontSites.push({...block(x,z,w,d,4+height,base,24),name:x<0?'九龙渡轮码头':'中环客运码头'})
  }
  for(const [k,w,d,rise] of [[0,124,138,11],[1,97,93,5.1],[2,128,122,9],[4,147,147,13.1],[5,16,16,1.1]]){
    const {x,z,base}=landmarks[k]
    waterfrontSites.push({...block(x,z,w,d,base+rise,base,32),name:'塔楼基座'})
  }
  waterfrontSites.push(wheel,dome,...ferries)
  const houses:Building[]=[]
  const cells=new Map<number,Building[]>()
  function register(b:Building){
    const x0=Math.floor((b.x-b.rx-10)/bin),x1=Math.floor((b.x+b.rx+10)/bin)
    const z0=Math.floor((b.z-b.rz-10)/bin),z1=Math.floor((b.z+b.rz+10)/bin)
    for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++){
      const k=key(i,j),row=cells.get(k)
      if(row)row.push(b)
      else cells.set(k,[b])
    }
  }
  for(const b of [...landmarks,...waterfrontSites])register(b)
  function neighbourhoods(){
    const raw=atob(parcels),v=(i:number)=>raw.charCodeAt(i)
    const signed=(i:number)=>((v(i)|v(i+1)<<8)<<16)>>16
    for(let j=0;j<raw.length;j+=10){
      const x=signed(j)*.25,z=signed(j+2)*.25,w=v(j+4)*.5,d=v(j+5)*.5
      const a=(v(j+6)<<24>>24)/64,kind=v(j+7),h=signed(j+8)*.25
      const base=harbourHeight(x,z)
      if(base<.5||h<base+5)continue
      const b=block(x,z,w,d,h,base,kind,a)
      if(waterfrontSites.some(s=>Math.abs(x-s.x)<s.rx+b.rx+1&&Math.abs(z-s.z)<s.rz+b.rz+1))continue
      houses.push(b);register(b)
    }
  }
  neighbourhoods()
  const buildings:Building[]=[...landmarks,...houses,...waterfrontSites]
  return {landmarks,waterfrontSites,houses,buildings,cells}
}
let cache:ReturnType<typeof buildHarbour>|undefined
export function harbour(){return cache??=buildHarbour()}
export function buildings(){return harbour().buildings}

export function profileTop(b:Building,x:number,z:number,pad:number){
  const dx=x-b.x,dz=z-b.z
  if(Math.abs(dx)>b.rx+pad*1.415||Math.abs(dz)>b.rz+pad*1.415)return 0
  if(b.profile){
    const i=dx+b.rx,j=dz+b.rz
    if(pad===5&&b.padded){
      if(i< -5||j< -5||i>=b.w+5||j>=b.d+5)return 0
      return b.padded[(Math.floor(j)+5)*(b.w+10)+Math.floor(i)+5]/10
    }
    const r=Math.min(b.w-1,Math.floor(i+pad)),hi=Math.min(b.d-1,Math.floor(j+pad))
    const l=Math.max(0,Math.floor(i-pad)),lo=Math.max(0,Math.floor(j-pad))
    let h=0
    for(let y=lo;y<=hi;y++)for(let x=l;x<=r;x++)h=Math.max(h,b.profile[y*b.w+x])
    return h/10
  }
  if(b===wheel)return Math.abs(dx)>3+pad||Math.abs(dz)>27.5+pad?0:39+Math.sqrt(Math.max(0,27.5**2-Math.max(0,Math.abs(dz)-pad)**2))
  if(b===dome){
    const r=(Math.max(0,Math.abs(dx)-pad)/14)**2+(Math.max(0,Math.abs(dz)-pad)/15)**2
    return r<1?5+16*Math.sqrt(1-r):0
  }
  return Math.abs(dx*b.c+dz*b.s)<b.w*.5+pad&&Math.abs(dz*b.c-dx*b.s)<b.d*.5+pad?b.h:0
}
export function roof(x:number,z:number,pad=0){
  if(Math.abs(x)>7100||Math.abs(z)>7100)return 0
  const row=harbour().cells.get(key(Math.floor(x/bin),Math.floor(z/bin)))
  let h=0
  if(row)for(const b of row)if(b.h>h)h=Math.max(h,profileTop(b,x,z,pad))
  return h
}
