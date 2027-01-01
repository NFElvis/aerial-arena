import type {Airframe} from './fleet.ts'

// These numbers never enter a Kit, Action or Match. Seat finishes are 0/1,
// signature aircraft use small integers, presets use 32+, user images 256+.
export type PaintScope=string
export type Pattern='tide'|'ice'|'ember'|'dune'
export type Palette={base:string,shadow:string,primer:string,band:string,signal:string,ice:string,lower?:string}
type Preset={id:number,name:string,description:string,pattern:Pattern,colors:Palette}
export const paints:readonly Preset[]=[
  {id:32,name:'远洋蓝',pattern:'tide',description:'深浅海蓝交错，浅色翼尖在背光下也容易辨认。',
    colors:{base:'#648496',shadow:'#27415b',primer:'#adc2c9',band:'#112e47',signal:'#53e3de',ice:'#dce8df'}},
  {id:33,name:'极地碎冰',pattern:'ice',description:'冷白底色与灰蓝折面，搭配救援橙识别带。',
    colors:{base:'#d6dfe1',shadow:'#839bae',primer:'#e7eae6',band:'#35495c',signal:'#ff622d',ice:'#fbf5e1'}},
  {id:34,name:'夜航赤焰',pattern:'ember',description:'石墨灰机身、绛红色肩线与后掠红色翼带。',
    colors:{base:'#3f474f',shadow:'#242a34',primer:'#697486',band:'#671d2d',signal:'#ff4a37',ice:'#ddd8c9'}},
  {id:35,name:'风蚀沙丘',pattern:'dune',description:'浅砂与赤褐的低对比斑块，配深色翼边和细金线。',
    colors:{base:'#c9b494',shadow:'#8c684c',primer:'#ebd5a9',band:'#433737',signal:'#ffbc53',ice:'#f9e7bd'}}
]
export const preset=(id:number)=>paints.find(p=>p.id===id)
export const originalPaint=(scope:PaintScope,jet:Airframe)=>JSON.stringify([scope,jet])
export const playerPaint=(side:'blue'|'red')=>'hangar.'+side
export const programPaint=(p:{id:string,file:{identity:string|null}})=>p.file.identity??'id:'+p.id
export const flightKey=(jet:Airframe,paint:number,duplicate=false)=>jet+':'+paint+(duplicate?':twin':'')
export const ravenArt=[
  {id:36,name:'白翎花信',description:'双翼人像、白羽与金边缎带。两侧垂尾饰有 Codex 云徽。',base:'#afd2be',band:'#084037',signal:'#e8bc65',portraitX:766},
  {id:37,name:'星轨夜航',description:'ASTRA · 银河穿过双翼与机背，金色星座连向双垂尾。',base:'#253568',band:'#101936',signal:'#7ee8eb',portraitX:761},
  {id:38,name:'薄荷冲线',description:'左翼是戴耳机的领航员，右翼是 09 号。薄荷绿条纹贯穿机身。',base:'#49d8ad',band:'#0c2028',signal:'#dcf440',portraitX:252}
] as const
export type ImagePaint={id:number,name:string,jet:Airframe,mode:'sheet'|'badge',ink:string,image:ImageBitmap,ravenArtId?:number,underwing?:boolean}
export const ravenPrint=(id?:number)=>ravenArt.find(p=>p.id===id)
let images=new Map<number,ImagePaint>()
// The combat renderer reads the hangar's decoded bitmaps without decoding
// the cup and local paint library a second time.
export function paintImages(shared?:Map<number,ImagePaint>){
  if(shared)images=shared
  return images
}
export const installPaint=(entry:ImagePaint)=>images.set(entry.id,entry)
export const imagePaint=(id:number)=>images.get(id)
export const customPaints=(jet:Airframe)=>[...images.values()].filter(p=>p.jet===jet)
export const imageCount=()=>[...images.keys()].filter(id=>id>=256).length
export function dropImage(id:number){
  images.get(id)?.image.close()
  images.delete(id)
}
export function allowedPaint(jet:Airframe,id:number){
  return !!preset(id)||images.get(id)?.jet===jet
}
export function paintName(id:number){
  return preset(id)?.name??images.get(id)?.name??'原厂涂装'
}

// Draw only into the colour texture. No per-pixel simulation data, extra
// draw call or new shader sampler is needed. The fixed seed is separate
// from the manufacturing wear and the simulation random streams.
export function camouflage(ctx:CanvasRenderingContext2D,id:number){
  const p=preset(id)
  if(!p)return
  const {base,shadow,primer,band}=p.colors
  ctx.save()
  const slab=(color:string,alpha:number,pts:number[])=>{
    ctx.beginPath()
    for(let i=0;i<pts.length;i+=2)i?ctx.lineTo(pts[i],pts[i+1]):ctx.moveTo(pts[i],pts[i+1])
    ctx.closePath();ctx.fillStyle=color;ctx.globalAlpha=alpha;ctx.fill()
  }
  if(p.pattern==='ember'){
    for(const sign of [1,-1]){
      ctx.save();ctx.translate(512,0);ctx.scale(sign,1)
      slab(shadow,.72,[0,36,75,400,486,840,466,909,122,671,16,988,0,1010])
      slab(band,.92,[0,606,72,451,431,895,132,633,39,933,0,981])
      slab(p.colors.signal,.88,[32,835,134,601,361,827,127,637,55,811])
      ctx.restore()
    }
  }else if(p.pattern==='ice'){
    let seed=919
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
    for(let i=0;i<45;i++){
      const x=rand()*1200-150,y=rand()*1380-28,w=34+rand()*201,h=55+rand()*317,s=rand()>.5?1:-1
      slab([base,shadow,band,primer][i%4],i%4===2?.34:.74,[x,y,x+w*.5,y+h*.36,x+w,y+h*.39,x+w*s*.51,y+h,x-25,y+h*.47])
    }
  }else{
    const sand=p.pattern==='dune'
    for(let i=-1;i<7;i++){
      ctx.save();ctx.translate(i*224,sand?0:128);ctx.rotate(sand?.28:-.33)
      ctx.beginPath();ctx.moveTo(0,-280)
      ctx.bezierCurveTo(337,181,-103,340,68,581)
      ctx.bezierCurveTo(387,838,-117,822,111,1640)
      ctx.lineTo(-157,1560);ctx.bezierCurveTo(-202,1024,202,883,-11,568)
      ctx.bezierCurveTo(-194,330,218,191,-125,-180);ctx.closePath()
      ctx.fillStyle=[shadow,primer,band][(i+1)%3];ctx.globalAlpha=sand?.39:.49;ctx.fill()
      ctx.restore()
    }
  }
  ctx.restore()
}
