// Rebuild only the combat scenery data. Input: src/ from the project's Z4
// source.zip at a0b8f55 (Git blob 0a04ccf73dac4ac82325e22f727f8f05a05b5361).
// Normal builds do not need the ZIP, this utility, network or any media.
import {build} from 'esbuild'
import {readFile,writeFile,readdir,mkdir} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {Vector3} from 'three'

if(!process.argv[2])throw Error('请指定原型的 src 目录')
const folder=resolve(process.argv[2]),header=createHash('sha256')
const names=(await readdir(folder)).filter(f=>/^(district|victoria).*\.ts$/.test(f)).sort()
const texts=await Promise.all(names.map(f=>readFile(join(folder,f))))
for(const [i,f] of names.entries())header.update(f).update(texts[i])
if(header.digest('hex')!=='f9ff750be7ebc3373203e0c2cc23bebb01239182d9d675785439ea7864da161f')
  throw Error('维港源码校验失败，请核对 Z4 版本。')
await mkdir('.cache',{recursive:true})
const outfile=resolve('.cache/victoria-authoring.mjs')
await build({stdin:{contents:[
  'export {makeLand} from "./victoriaLand.ts"',
  'export {shore,ground} from "./victoriaShore.ts"',
  'export {landHeightSampler} from "./victoriaLandSampler.ts"',
  'export {makeFabric} from "./victoriaFabric.ts"',
  'export {makeVictoriaMidlevels} from "./victoriaMidlevels.ts"',
  'export {parks} from "./districtPlans.ts"',
  'export {crowns,makeCrowns} from "./victoriaCrowns.ts"'
].join('\n'),resolveDir:folder},outfile,platform:'node',format:'esm',target:'node24',bundle:true,external:['three']})
const {shore,ground,landHeightSampler,makeFabric,makeLand,makeCrowns,crowns,makeVictoriaMidlevels,parks}=await import(pathToFileURL(outfile))
const night=.74,at=landHeightSampler(makeLand(night,ground,shore),ground)
const {lots,streets}=makeFabric(night,at,shore,crowns,{paintRoads:false}).userData
const terraces=makeVictoriaMidlevels({night,ground:at,shore,park:parks,lots,streets,crowns})
const families=['cbd','mix','old','estate','hill','shed']
for(const p of [...terraces.plots,...terraces.podiums]){
  let a=p.a
  while(a>Math.PI/2)a-=Math.PI
  while(a< -Math.PI/2)a+=Math.PI
  lots.push({...p,a,kind:'hill',deck:p.roof,rise:0})
}
// Bake the curved roads as short segments without the prototype's
// separate mesh, preserving intersections and authored gaps.
for(let j=0;j<terraces.links.length;){
  const a=terraces.links[j++]
  let b=a
  while(j<terraces.links.length&&terraces.links[j].route===a.route&&
    b.X===terraces.links[j].x&&b.Z===terraces.links[j].z&&Math.hypot(b.X-a.x,b.Z-a.z)<22)b=terraces.links[j++]
  streets.push({ax:a.x,az:a.z,bx:b.X,bz:b.Z,width:8})
}
console.log('Mid-Levels',terraces.plots.length,terraces.podiums.length,terraces.stats.roadMetres)
const sky=makeCrowns(night,at)
sky.updateMatrixWorld(true)
const landmarks=[],offset=140

// Signed row deltas, with a zero followed by the length of a constant run.
// Integer decimetres let both rendering and the headless judge use the
// same triangle plane. There is no async decompression or float physics bake.
function encode(w,h,read){
  const chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  let str='',run=0
  function write(value){
    while(value>=32){str+=chars[(value&31)|32];value>>>=5}
    str+=chars[value]
  }
  function flush(){if(run){write(0);write(run);run=0}}
  for(let y=0;y<h;y++){
    let last=0
    for(let x=0;x<w;x++){
      const v=Math.round(read(x,y)*10)
      if(!Number.isFinite(v)||Math.abs(v)>32000)throw Error('地形数据越界')
      const delta=v-last
      if(!delta)run++
      else{flush();write((delta<<1)^(delta>>31))}
      last=v
    }
  }
  flush()
  return str
}
// Rotate the scene into the established +Z to -Z flight axis. Tsim Sha
// Tsui stays on the pilot's left. The origin sits on open water.
function surface(x,z){
  const d=shore(-z,x-offset)
  return d>=0?Math.max(3.8,ground(-z,x-offset)):-Math.min(25,Math.max(3.8,-d*.32))
}
function grid(radius,pitch){
  const side=2*radius/pitch+1
  return encode(side,side,(i,j)=>{
    const x=i*pitch-radius,z=j*pitch-radius
    if(radius>9000&&Math.max(Math.abs(x),Math.abs(z))<9000)return 0
    if(radius===9000&&Math.max(Math.abs(x),Math.abs(z))===radius){
      // Match the outer mesh exactly at the shared perimeter.
      const x0=Math.floor(x/125)*125,z0=Math.floor(z/125)*125
      const a=surface(x0,z0)
      return a+(surface(x0+125,z0)-a)*(x-x0)/125+(surface(x0,z0+125)-a)*(z-z0)/125
    }
    return surface(x,z)
  })
}
const inside=grid(9000,25),outside=grid(18000,125)
const parcels=Buffer.alloc(lots.length*10)
for(const [i,l] of lots.entries()){
  const j=i*10
  parcels.writeInt16LE(Math.round((l.z+offset)*4),j)
  parcels.writeInt16LE(Math.round(-l.x*4),j+2)
  parcels.writeUInt8(Math.round(l.d*1.83),j+4)
  parcels.writeUInt8(Math.round(l.w*1.83),j+5)
  parcels.writeInt8(Math.round(l.a*64),j+6)
  parcels.writeUInt8(families.indexOf(l.kind),j+7)
  parcels.writeUInt16LE(Math.round((l.deck+l.rise)*4),j+8)
}
const streetsData=Buffer.alloc(streets.length*9)
for(const [i,f] of streets.entries()){
  for(const [j,v] of [f.az+offset,-f.ax,f.bz+offset,-f.bx].entries())streetsData.writeInt16LE(Math.round(v*4),9*i+2*j)
  streetsData.writeUInt8(Math.round(f.width*4),9*i+8)
}

// Project the actual glass, atria, stepped roofs and thin aerials, not
// the much wider scenery reservation envelopes. Keep their exact bases.
for(const [i,group] of sky.children.entries()){
  const {name,rx,rz}=crowns[i]
  const x=offset+group.position.z,z=-group.position.x,base=group.position.y
  const w=rz*2,d=rx*2,values=new Float32Array(w*d)
  const sample=({x,y,z})=>{
    const u=Math.floor(x),v=Math.floor(z)
    if(u<0||u>=w||v<0||v>=d)throw Error('地标超出预留范围 '+name)
    values[u+v*w]=Math.max(values[u+v*w],y)
  }
  for(const m of group.children){
    const p=m.geometry.attributes.position
    function point(i){
      const v=new Vector3().fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld)
      return new Vector3(v.z+offset-x+rz,v.y,-v.x-z+rx)
    }
    for(let n=0;n<p.count;n+=3){
      const a=point(n),b=point(n+1),c=point(n+2)
      sample(a);sample(b);sample(c)
      for(const [s,t] of [[a,b],[b,c],[c,a]]){
        const steps=Math.ceil(2*Math.hypot(t.x-s.x,t.z-s.z))
        for(let k=1;k<steps;k++)sample(s.clone().lerp(t,k/steps))
      }
      const area=(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x)
      if(Math.abs(area)<.001)continue
      for(let j=Math.floor(Math.min(a.z,b.z,c.z));j<Math.max(a.z,b.z,c.z);j++){
        for(let k=Math.floor(Math.min(a.x,b.x,c.x));k<Math.max(a.x,b.x,c.x);k++){
          const u=((k+.5-a.x)*(c.z-a.z)-(j+.5-a.z)*(c.x-a.x))/area
          const v=((j+.5-a.z)*(b.x-a.x)-(k+.5-a.x)*(b.z-a.z))/area
          if(u>=0&&v>=0&&u+v<=1)sample({x:k,y:a.y+u*(b.y-a.y)+v*(c.y-a.y),z:j})
        }
      }
    }
  }
  const h=values.reduce((a,b)=>Math.max(a,b),0)
  landmarks.push({name,x,z,w,d,base,h:Math.round(h*10)/10,profile:encode(w,d,(u,v)=>values[u+w*v])})
}
const lines=(name,data)=>'export const '+name+'=[\n'+data.match(/.{1,132}/g).map(line=>"'"+line+"'").join(',\n')+"\n].join('')\n"
const notice='// Generated by tools/victoria-bake.mjs from 飞越维港 Z4. See docs/reports/harbour-v340.md.\n'+
  '// 地形资料来源：香港特别行政区政府地政总署测绘处，经 DATA.GOV.HK 发布；原资料知识产权归香港特别行政区政府及地政总署所有。\n'+
  '// Terrain derived from the Lands Department open DTM, via DATA.GOV.HK. Data IP remains with the Government of the HKSAR and Lands Department.\n'
const output=notice+lines('inside',inside)+lines('outside',outside)+lines('parcels',parcels.toString('base64'))+
  landmarks.map((l,i)=>lines('shape'+i,l.profile)).join('')+'export const sites=[\n'+
  landmarks.map(({profile,...l},i)=>JSON.stringify(l).slice(0,-1)+',profile:shape'+i+'}').join(',\n')+'\n]\n'
await mkdir('src/victoria',{recursive:true})
await Promise.all([
  writeFile('src/victoria/data.ts',output),
  writeFile('src/victoria/streets.ts',notice+lines('lanes',streetsData.toString('base64'))),
  writeFile('src/victoria/crowns.ts','// Original landmark geometry from 飞越维港 Z4, dot/archive-2026-12-18 @ a0b8f55.\n'+
    texts[names.indexOf('victoriaCrowns.ts')].toString().replaceAll('\r\n','\n').replace(/[ \t]+$/gm,'').trimEnd()+'\n')
])
console.log({lots:lots.length,roads:streets.length,inside:inside.length,outside:outside.length,sites:landmarks.map(l=>[l.name,l.base,l.h,l.profile.length])})
