import sharp from 'sharp'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'

// R1 and R2 only use the island arena. No cup packs, personal music, embedded
// editor assets or other regions' scanned surfaces are shipped in this build.
const path=file=>fileURLToPath(new URL('../../assets/'+file,import.meta.url))
const url=bytes=>'data:image/webp;base64,'+bytes.toString('base64')

// Specialise the island materials inside the challenge build only. All three
// receiving surfaces use world.ts's existing footprint and height falloff.
// Upload live aircraft only; no extra shadow passes, textures or world clones.
const world=fileURLToPath(new URL('../../src/world.ts',import.meta.url))
export const raidWorld={name:'raid-world',setup(build){
  const latest=build.initialOptions?.define?.R11_EDITION==='true'
  const shadowSlots=latest?6:4
  // Only update the R11 hangar copy. Historical airframe cards and the
  // ordinary game's ballistics still refer to the original E8 model.
  if(latest)build.onLoad({filter:/[\\/]e8[\\/]weapons\.ts$/},async({path})=>{
    const text=await readFile(path,'utf8')
    const old="弹速 '+heavyStride*60+' 米/秒"
    if(!text.includes(old))throw Error('请核对 R11 机库的雷鸣速度说明')
    return {loader:'ts',contents:text.replace(old,'相对炮口速度 1140 米/秒，继承自机速度')
      .replace("'E8 · '+guns[gun].note","'"+(build.initialOptions?.define?.R12_EDITION==='true'?'R12':'R11')+" · '+guns[gun].note+(['classic','stream'].includes(gun)?' 相对炮口速度 1410 米/秒，继承自机速度。':'')")}
  })
  build.onLoad({filter:/[\\/]world\.ts$/},async({path})=>{
    if(path!==world)return
    let contents=(await readFile(path,'utf8')).replaceAll('\r\n','\n')
    const at=(before,after)=>{
      const split=contents.split(before)
      if(split.length!==2)throw Error('R1 场景接入点有变化 '+before)
      contents=split.join(after)
    }
    // Ordinary five slots, followed by XF-27 and XF-39. Use the real
    // silhouette from each model's collision and render sections.
    contents="import {XF_Body,XF_Wing,XF_Tail,XF_Fin} from './raid/aceModelLayout.ts'\n"+contents
    contents="import {X39_Body,X39_Wing,X39_Tail,X39_Fin,X39_Canard} from './raid/aceModel39Layout.ts'\n"+contents
    contents="import {X01_Body,X01_Engine,X01_Glove,X01_Tail,X01_Fin,X01_Wing,X01_Tiles,x01Point,x01Fin,x01Index,x01Pose} from './raid/aceModel01Layout.ts'\n"+contents
    at('c.width=256*jetIds.length;', 'c.width=256*(jetIds.length+2+X01_Tiles);')
    at('modelCount:{value:jetIds.length}', 'modelCount:{value:jetIds.length+2+X01_Tiles}')
    at('if(max(abs(p.x),abs(p.y))>15.8)return 0.;',
      'if(jet.w>=modelCount-${X01_Tiles}.)p*=.666666667; if(max(abs(p.x),abs(p.y))>15.8)return 0.;')
    at('for(const part of Object.values(iconPaths(id)))ctx.fill(new Path2D(part))\n  }',
      `for(const part of Object.values(iconPaths(id)))ctx.fill(new Path2D(part))
  }
  for(const [id,[body,...pieces]] of [[XF_Body,XF_Wing,XF_Tail,XF_Fin],[X39_Body,X39_Wing,X39_Tail,X39_Fin,X39_Canard]].entries()){
    ctx.setTransform(8,0,0,8,128+256*(jetIds.length+id),128)
    ctx.beginPath()
    for(const [z,x] of body)ctx.lineTo(x,z)
    for(const [z,x] of [...body].reverse())ctx.lineTo(-x,z)
    ctx.fill()
    for(const piece of pieces)for(const side of [-1,1]){
      ctx.beginPath()
      for(const [x,z] of piece)ctx.lineTo(side*x,z)
      for(const [x,,z] of [...piece].reverse())ctx.lineTo(side*x,z)
      ctx.fill()
    }
  }
  // Fold, deploy and reverse sweep. Each XF-01 tile covers 48 m instead
  // of 32. The footprint shader applies the corresponding coordinate scale.
  for(let i=0;i<X01_Tiles;i++){
    const u=x01Pose(i,X01_Tiles-1)
    ctx.setTransform(256/48,0,0,256/48,128+256*(jetIds.length+2+i),128)
    const trace=(pts:number[][])=>{
      ctx.beginPath()
      for(const [x,z] of pts)ctx.lineTo(x,z)
      ctx.closePath();ctx.fill()
    }
    trace([...X01_Body.map(([z,w])=>[w,z]),...[...X01_Body].reverse().map(([z,w])=>[-w,z])])
    for(const s of [-1,1]){
      trace([...X01_Engine.map(([z,x,,w])=>[s*(x+w),z]),...[...X01_Engine].reverse().map(([z,x,,w])=>[s*(x-w),z])])
      for(const rows of [X01_Glove,X01_Tail,X01_Wing,X01_Fin]){
        const vertex=(x:number,y:number,z:number)=>{
          const a=rows===X01_Wing?x01Point(u,s,x,y,z):rows===X01_Fin?x01Fin(u,s,x,y,z):[s*x,y,z]
          return [a[0],a[2]]
        }
        trace([...rows.map(([x,z,,y])=>vertex(x,y,z)),...[...rows].reverse().map(([x,,z,y])=>vertex(x,y,z))])
      }
    }
  }`)
    at('uniform vec4 fly0,fly1;',`uniform vec4 raidJets[${shadowSlots}];\nuniform int activeJets;`)
    at('uniform vec4 axis0,axis1;',`uniform vec4 raidAxes[${shadowSlots}];`)
    at('float f=max(footprint(fly0,axis0),footprint(fly1,axis1));',`float f=0.;
 for(int j=0;j<${shadowSlots};j++){
   if(j>=activeJets)break;
   f=max(f,footprint(raidJets[j],raidAxes[j]));
 }`)
    at('const planes=[new T.Vector4(),new T.Vector4()],axes=[new T.Vector4(),new T.Vector4()]',
      `const vectors=()=>Array.from({length:${shadowSlots}},()=>new T.Vector4())
  const planes=vectors(),axes=vectors(),activeJets={value:0}`)
    at('axis0:{value:axes[0]},axis1:{value:axes[1]},','raidAxes:{value:axes},activeJets,')
    at('fly0:{value:planes[0]},fly1:{value:planes[1]},','raidJets:{value:planes},')
    at(`for(const j of [0,1]){
      const a=s.p[j]
      planes[j].set(a.x,!a.life||s.free&&j===1?-100:a.y,a.z,jetIds.indexOf(a.jet))`,
      `activeJets.value=0
    for(const a of s.p){
      if(a.life<=0)continue
      const j=activeJets.value++
      if(j>=planes.length)throw Error('R1 飞机数超过阴影容量')
      planes[j].set(a.x,a.y,a.z,a.zf&&a.aceMark===2?jetIds.length+(a.relic?2+x01Index(a.sweep??0,X01_Tiles-1):a.duel?1:0):jetIds.indexOf(a.jet))`)
    return {contents,loader:'ts',watchFiles:[path]}
  })
}}

export async function raidDefines(){
  const atlas=sharp(path('terrain-v11.png'))
  const {width,height}=await atlas.metadata()
  const w=Math.floor(width/2),h=Math.floor(height/2)
  const [sky,facies,...coast]=await Promise.all([
    sharp(path('sky.png')).webp({quality:93,effort:4}).toBuffer(),
    readFile(path('realism/water/island-facies.webp')),
    ...[0,1].map(i=>atlas.clone().extract({left:i*w+6,top:h+6,width:w-12,height:h-12})
      .resize(640,640).webp({quality:89,effort:4}).toBuffer())
  ])
  // Preserve the atlas indices used by createWorld with a 1px dry-biome fallback.
  const dry=url(await sharp({create:{width:1,height:1,channels:3,background:'#b79f80'}}).webp().toBuffer())
  return {SKY_SOURCE:JSON.stringify(url(sky)),
    REALISM_MAP_TILES:JSON.stringify({'water/island-facies':url(facies)}),
    TERRAIN_SOURCE:JSON.stringify([dry,dry,...coast.map(url)])}
}
