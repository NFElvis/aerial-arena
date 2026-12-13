// Original sandstone valley. Each peak is one continuous height field, from
// river level through the talus apron, buttresses and wooded summit.
type Peak=number[]
export function peaks(){
  const shapes:Peak[]=[]
  let seed=7125
  const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const add=(x:number,z:number,w:number,l:number,h:number)=>shapes.push([x,z,w,l,h,10+80*rng(),4])
  // The two low passes braid around the highest massif. Some adjacent
  // columns meet at the foot but leave an open notch further up.
  for(const [x,z,w,l,h] of [
    [28,44,359,466,1810],[166,346,192,248,1240],[-104,-211,175,206,1030],
    [-752,198,324,424,1345],[-880,594,267,273,1690],[-682,489,142,210,930],
    [871,101,378,342,1570],[703,-261,180,259,1150],[1158,367,167,233,1090],
    [652,1102,359,370,1220],[368,1394,166,245,803],[-639,1384,309,378,1450],
    [-915,1561,184,213,1070],[-307,2174,207,258,935],[686,2276,253,355,1405],
    [858,2642,247,228,775],[-818,2628,328,346,1250],
    [-668,-925,351,368,1560],[-488,-1182,220,197,1060],[628,-1041,392,326,1380],
    [857,-1354,226,350,1150],[-223,-1760,252,303,1160],[798,-2100,340,381,1445],
    [-970,-2243,319,393,1275],[-721,-2558,224,287,797],[315,-2695,238,244,995],
    [-1220,-636,295,386,1070],[1210,1827,368,342,1120],
    [-1440,2356,354,350,1430],[1440,-1538,248,360,1790]
  ])add(x,z,w,l,h)
  for(const sign of [-1,1]){
    for(let j=0;j<11;j++){
      const z=-4590+870*j
      const x=sign*(1670+rng()*545)
      add(x,z,462+rng()*335,461+rng()*391,980+rng()*997)
      add(x+sign*(415+rng()*365),z+505,245+rng()*271,350+rng()*307,770+rng()*920)
      add(sign*(5650+rng()*1300),z+120,740+rng()*760,951+rng()*463,1130+rng()*893)
    }
    for(let j=0;j<7;j++){
      add(-3400+j*1130,sign*(5320+650*rng()),523+rng()*719,631+rng()*904,710+rng()*1180)
    }
  }
  for(let k=0;k<19;k++){
    const a=k*.331
    shapes.push([9910*Math.sin(a),9270*Math.cos(a),2450,2140,1760+925*rng(),k*7.1+25,2])
  }
  return shapes
}
export function peakSteps(p:Peak){
  const d=Math.max(Math.abs(p[0]),Math.abs(p[1]))
  return d<1660?80:d<3200?60:d<4800?48:36
}
function profile(x:number,z:number,h:number,seed:number){
  const ax=x+.034*Math.sin(6*z+seed),az=z+.043*Math.cos(5*x+seed*1.9)
  const a=Math.atan2(az,ax)
  const r=Math.hypot(ax,az)
  if(r>.995)return -90
  // Long faults cut down the shaft. Shorter, off-centre fins stop at
  // different elevations and leave ledges rather than parallel cylinders.
  const lip=.5+.5*Math.cos(seed*4.52)
  const section=1+.119*Math.sin(3*a+seed)+.077*Math.cos(5*a+seed*2)+.051*Math.sin(10*a-seed)
  const fissure=.023*Math.sin(19*a+seed)+.011*Math.sin(32*a+seed*.55)
  const u=r*(section+fissure*Math.min(1,r*4))+.029*Math.sin(14*x+seed)*Math.sin(12*z-seed)
  const q=Math.min(1,Math.max(0,(.645-u)*3.13))
  const cliff=q*q*(3-2*q)
  const apron=.108*Math.max(0,1.03-u)**2+.163*Math.max(0,.92-r)
  const crest=.919+.028*Math.sin(7*x+seed)*Math.sin(z*9-seed)+.019*Math.sin(16*x+z*6+seed)
  const steps=.015*Math.sin(4*Math.PI*q)+.007*Math.sin(9*Math.PI*q+seed)
  let cap=cliff*(crest-.126)+steps*Math.sin(q*Math.PI)
  const s=Math.sin(seed),c=Math.cos(seed)
  const along=x*c-z*s,cross=x*s+z*c
  for(let k=0;k<3;k++){
    const side=k===0?1:-1
    const across=k===2?along+.11:cross+(k===0?-.16:.14)
    const axis=k===2?cross-.42:along-side*(.37+.065*lip)
    const cut=axis*axis*11.5+across*across*(k===1?9:16)+.16*Math.sin(23*across+seed)+fissure*3.3
    const shelf=Math.min(1,Math.max(0,(1.16-cut)*1.59))
    const buttress=(k===0?.43+.27*lip:k===1?.19+.21*(1-lip):.25+.21*lip)
    cap=Math.max(cap,shelf*shelf*(3-2*shelf)*(buttress+.012*Math.sin(19*axis)))
  }
  const y=h*(cap+apron)-32
  return Math.max(-90,Math.min(y,3300*(.945-r)))
}
// Sample the same triangles that are drawn at flight distance. This also
// keeps hundreds of queries per frame away from the trigonometric profile.
const grids=new WeakMap<Peak,Float32Array>()
export function peakHeight(p:Peak,x:number,z:number){
  const n=peakSteps(p)
  const u=((x-p[0])/p[2]+1)*n*.5,v=((z-p[1])/p[3]+1)*n*.5
  if(u<0||u>n||v<0||v>n)return -90
  let data=grids.get(p)
  if(!data){
    data=new Float32Array((n+1)**2)
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++)
      data[j*(n+1)+i]=profile(2*i/n-1,2*j/n-1,p[4],p[5])
    grids.set(p,data)
  }
  const i=Math.min(n-1,Math.floor(u)),j=Math.min(n-1,Math.floor(v))
  const a=j*(n+1)+i,b=a+n+1,dx=u-i,dz=v-j
  return dx+dz<=1?data[a]*(1-dx-dz)+data[a+1]*dx+data[b]*dz:
    data[b+1]*(dx+dz-1)+data[b]*(1-dx)+data[a+1]*(1-dz)
}
export function spatialBins(shapes:Peak[]){
  const key=(x:number,z:number)=>x*256+z
  const cells=new Map<number,Peak[]>(),empty:Peak[]=[]
  const index=(v:number)=>Math.floor(v/400)
  for(const p of shapes){
    for(let j=index(p[1]-p[3]);j<=index(p[1]+p[3]);j++)
      for(let i=index(p[0]-p[2]);i<=index(p[0]+p[2]);i++){
        const id=key(i,j)
        if(!cells.has(id))cells.set(id,[])
        cells.get(id)!.push(p)
      }
  }
  return (x:number,z:number)=>cells.get(key(index(x),index(z)))??empty
}
