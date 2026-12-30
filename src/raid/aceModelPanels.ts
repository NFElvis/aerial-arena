import * as T from 'three'
import {XF_Wing,XF_Tail,type XFSection} from './aceModelLayout.ts'

// Same skin coordinates for lofted fairings, swept wing panels and hinges.
// Manufacture the pigment and height maps separately: painted stripes have
// no thickness. Local coordinates are metres from the aircraft's origin.
export const xfUV=(x:number,z:number)=>[(x+10.24)/20.48,1-(z+14.75)/25.6]
export function atStation(list:XFSection[],x:number):XFSection{
  let i=1
  while(i<list.length-1&&x>list[i][0])i++
  const a=list[i-1],b=list[i],f=(x-a[0])/(b[0]-a[0])
  return [x,...b.slice(1).map((v,k)=>T.MathUtils.lerp(a[k+1],v,f))] as XFSection
}

const coal='#151d26',lead='#303c48',dark='#0a1017',ivory='#f3efe3',red='#e53120',gold='#ffb23d'
type Pt=[number,number]
export function panels(){
  function surface(){
    const c=document.createElement('canvas')
    c.width=2048;c.height=2560
    const ctx=c.getContext('2d')!
    ctx.setTransform(100,0,0,100,1024,1475)
    ctx.lineJoin='miter'
    return ctx
  }
  const ctx=surface(),height=surface()
  let n=58391
  const rand=()=>((n=Math.imul(n,1664525)+1013904223)>>>0)/4294967296
  function path(g:CanvasRenderingContext2D,points:Pt[]){
    g.beginPath()
    for(const [x,z] of points)g.lineTo(x,z)
  }
  function field(color:string,...pts:Pt[]){
    path(ctx,pts);ctx.closePath();ctx.fillStyle=color;ctx.fill()
  }
  function line(c:CanvasRenderingContext2D,color:string,size:number,points:Pt[]){
    path(c,points);c.strokeStyle=color;c.lineWidth=size;c.stroke()
  }
  function seam(pts:Pt[],rivets=false,bold=false){
    const w=bold?.023:.012
    line(ctx,'#0a151d39',w*2.9,pts)
    line(ctx,'#091016b8',w,pts)
    line(height,'#353535',w*1.39,pts)
    line(ctx,'#f9ffff60',w*.66,pts.map(([x,z])=>[x+.012,z+.011]))
    if(!rivets)return
    for(let i=1;i<pts.length;i++){
      const [x,y]=pts[i-1],[xx,yy]=pts[i],d=Math.hypot(xx-x,yy-y)
      for(let k=.08;k<d-.03;k+=.132){
        const u=x+((xx-x)*k-(yy-y)*.042)/d,v=y+((yy-y)*k+(xx-x)*.042)/d
        for(const g of [ctx,height]){
          g.beginPath();g.arc(u,v,.012,0,Math.PI*2)
          g.fillStyle=g===ctx?'#080e18a9':'#5b5b5b';g.fill()
        }
      }
    }
  }
  const text=(s:string,x:number,y:number,size:number,color:string,angle=0)=>{
    ctx.save();ctx.translate(x,y);ctx.rotate(angle)
    ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.font='900 '+size+'px "Arial Black",Arial,sans-serif'
    ctx.fillText(s,0,0)
    ctx.restore()
  }
  ctx.fillStyle=lead;ctx.fillRect(-11,-15,22,27)
  height.fillStyle='#898989';height.fillRect(-11,-15,22,27)
  // Dissimilar wing fields allow the outside of a bank to be read even
  // against cloud. Ivory is broken by a vermilion leading-edge blade.
  field(ivory,[.12,-11.35],[1.6,-10.6],[10.55,.45],[10.65,10.7],[5.4,10.22],[.39,1.8])
  field(coal,[-.05,-11],[-10.5,-3],[-10.5,10.8],[-4.1,10.8],[-1.03,6.8])
  field(ivory,[-.6,-10.35],[-3.45,-5.98],[-8.98,3.06],[-4.08,-.27],[-1.21,-3.83])
  field(coal,[1.23,-6.65],[3.06,-4.3],[8.33,2.57],[4.43,.05],[6.73,3.43],[2.18,.2])
  field(red,[1.4,-7.6],[3.46,-5],[9.49,3.36],[7.46,2.55],[4.2,-1.46],[5.41,.62],[2.64,-1.91])
  field(red,[-.89,-7.51],[-4.22,-3.84],[-9.68,3.6],[-7.16,2.4],[-4.36,-.27],[-5.72,2.05],[-2.11,-1.37])
  field('#ff653a',[-1.46,-6.1],[-7.5,2.65],[-4.09,-.68])
  field(lead,[-2.38,-3.8],[-.59,-8.3],[.37,-8.8],[2.52,-2.4],[3.5,7],[3.4,10],[-3.2,10])
  field(coal,[-.72,-11.4],[.78,-11.4],[1.16,-4.14],[.26,-1.1],[.2,7.6],[-.62,6.96],[-1.27,-4.64])
  field('#293340',[-1.08,-14.8],[1.08,-14.8],[.89,-11.81],[.58,-11.22],[-.79,-11.43])
  for(const side of [-1,1]){
    for(const g of [ctx,height]){g.save();g.scale(side,1)}
    const inner=side===1?lead:ivory
    field(inner,[2.7,3.48],[4.75,5.27],[4.15,7.47],[2.74,5.84])
    field(red,[2.78,6.53],[5.82,8.54],[4.59,9.18],[2.72,8.23])
    field(inner,[8.76,2.53],[10.1,3.09],[10.09,5.1],[8.14,5.2])
    field(red,[9.16,2.2],[10.4,2.74],[10.3,4.93],[8.79,4.83])
    field(inner,[8.65,2.6],[8.78,2.7],[8.21,4.6],[8.12,4.64])
    field('#c5ced1',[.28,-10.97],[1.91,-8.5],[3.8,-3.35],[1.05,-7.35])
    field(red,[.44,-10.72],[1.71,-8.55],[3.47,-4.01],[1.05,-7.66])
    field('#1d2531',[.85,-2.8],[1.56,-2.3],[2.94,4.34],[2.06,8.11],[.78,7.11])
    field(lead,[.25,-1.6],[1.87,.7],[2.55,6.42],[.59,4.91])
    field(red,[.21,-4.22],[1.56,-1.26],[2.02,.87],[.61,-.62],[1.86,3.21],[.06,-.65],[1.24,-.39])
    field(gold,[.12,-1.55],[1.34,2.41],[.31,.03])
    for(const shape of [XF_Wing,XF_Tail]){
      const first=shape[0][0],last=shape.at(-1)![0]
      const xy=(x:number,t:number):Pt=>{
        const [,a,b]=atStation(shape,x)
        return [x,a+(b-a)*t]
      }
      for(const chord of [.04,.115,.425,.698,.79,.972]){
        const pts=shape.map(([x])=>xy(x,chord))
        seam(pts,chord===.115||chord===.79,chord===.79)
      }
      for(let i=0;i<shape.length-1;i++){
        const left=shape[i][0],right=shape[i+1][0]
        for(let j=0;j<2;j++){
          const x=left+(right-left)*j*.5
          seam([xy(x,.045),xy(x,.69),xy(x+.05,.786)],!j)
          seam([xy(x,.81),xy(x,.973)])
          const points=[xy(x+.06,.14),xy(x+.41,.14),xy(x+.41,.40),xy(x+.06,.4)]
          path(ctx,points);ctx.closePath();ctx.fillStyle=rand()>.5?'#f9fff60e':'#07142112';ctx.fill()
        }
      }
      const hinge=[xy(first+.44,.69),xy(last-.4,.69),xy(last-.22,.746),xy(first+.44,.746)]
      field('#0b131f42',...hinge)
    }
    // Service joins, bleed vents, fuel hatches and heat-treated exhaust skin.
    for(const x of [.11,.55,.84,1.05,1.74,2.13,2.58]){
      seam([[x*.7,-8.26+x],[x,-5.4],[x,-2.4],[x+.16,-1.8],[x+.16,4.57],[x-.02,8.48]],x===.84||x===2.58)
    }
    for(const z of [-12.83,-11.34,-10.26,-9.42,-8.53,-7.84,-6.41,-5.08,-3.51,-2.12,-.57,.81,2.4,4.02,5.6,6.9,7.8]){
      seam([[0,z],[.52,z],[.8,z+.23],[2.28,z+.2],[2.85,z+.67]],z>1||z< -9)
    }
    for(let i=0;i<13;i++){
      const x=1.52+i*.024,z=.19+i*.173
      const cuts:Pt[]=[[x,z],[x+.76,z+.29],[x+.76,z+.393],[x,z+.103]]
      field('#070f1b',...cuts);path(height,cuts);height.fillStyle='#303030';height.fill()
      line(ctx,'#838b8d',.018,cuts.slice(0,2))
    }
    for(const [x,z,w,h] of [[1.28,-4.92,.31,.81],[.74,2.69,.62,1.14],[1.7,3.38,.64,1.49],[3.42,1.06,.6,1.9],[5.2,.49,.54,1.36],[7.6,2.34,.43,.62]]){
      const m:Pt[]=[[x,z],[x+w-.1,z],[x+w,z+.17],[x+w,z+h],[x+.13,z+h],[x,z+h-.1],[x,z]]
      field('#cbcccc1a',...m);seam(m,true)
      ctx.fillStyle='#040a15b0';ctx.fillRect(x+.05,z+.13,.06,.2)
    }
    for(let i=0;i<13;i++){
      const x=.71+i*.143
      field(i%2?'#383c40dc':'#4f5051ed',[x,6.15],[x+.146,6.15],[x+.146,8.91],[x,8.91])
      for(let j=0;j<5;j++){
        ctx.fillStyle='#1517233d';ctx.fillRect(x+.03+rand()*.1,6.15,.008+rand()*.024,.72+rand()*2)
      }
    }
    for(let i=0;i<4;i++){
      ctx.fillStyle=i===0?'#d6381c':gold
      ctx.fillRect(2.03,5.13+i*.158,.43,.087)
    }
    for(const g of [ctx,height])g.restore()
  }
  text('27',-6.18,3.03,1.9,ivory,.43)
  text('XF   //   27',5.14,3.62,.51,coal,-.16)
  // Broken double spear. Clean diagonal cuts remain legible at speed.
  field(coal,[5.8,2],[7.77,3.36],[5.92,2.72],[6.3,2.62])
  field(red,[5.54,2.82],[7.54,3.65],[6.08,3.46],[6.53,3.35])
  for(const x of [-1,1]){
    text('CAUTION',x*1.25,-5.26,.095,ivory,x*1.57)
    text('NO STEP',x*4.8,4.31,.14,x>0?coal:ivory)
    text('XF-27',x*2.91,8.52,.23,ivory,Math.PI/2)
    text('27',x*1.38,4.58,.43,ivory)
  }
  // Small independent pigment flecks and narrow wear marks. All noise uses
  // a local seed so the same machine has the same markings after a seek.
  for(let i=0;i<16500;i++){
    const x=rand()*20-10,z=rand()*25-14.5
    ctx.fillStyle=rand()>.5?'#07121d20':'#dde1d915';ctx.fillRect(x,z,.004+rand()*.017,.012+rand()**5*.31)
    height.fillStyle=rand()>.5?'#a4a4a4':'#757575';height.fillRect(x,z,.013,.023)
  }
  const ink=new T.CanvasTexture(ctx.canvas),relief=new T.CanvasTexture(height.canvas)
  ink.colorSpace=T.SRGBColorSpace
  for(const map of [ink,relief])map.anisotropy=4
  // A different stencil jig is used under the wing. Lettering on the deck
  // never bleeds through in reverse when a tracking pass goes inverted.
  const underside=document.createElement('canvas')
  underside.width=1024;underside.height=1280
  const low=underside.getContext('2d')!
  low.setTransform(50,0,0,50,512,737.5)
  low.fillStyle='#3a434d';low.fillRect(-11,-15,22,27)
  for(const side of [-1,1]){
    low.save();low.scale(side,1)
    for(const [tone,x] of [[coal,1.18],[lead,2.54],['#adb3b2',3.42],[red,8.3]] as const){
      low.fillStyle=tone;low.fillRect(x,-7,10,17)
    }
    const outline:Pt[]=[[1.52,-9.8],[2.93,-5.26],[3.66,-3.72],[6.1,-.46],[9.84,3.12]]
    line(low,red,.55,outline)
    for(const k of [.09,.27,.76,.81,.965])line(low,coal,.021,XF_Wing.map(([x,z,u])=>[x,z+k*(u-z)]))
    for(const x of [1.35,1.82,2.82,3.14,4.35,5.68,6.45,7.84,8.55])line(low,coal,.025,[[x,-6],[x,7]])
    for(const z of [-7.6,-6,-4.4,-1,.92,3.46,4.94,6.4,8.22])line(low,'#121920',.025,[[0,z],[2.14,z],[3.95,z+.75]])
    for(const z of [-3.7,-.64,.4])for(let j=0;j<5;j++){
      low.fillStyle=j===0?red:gold;low.fillRect(1.13,z+.054*j,.13,.042)
    }
    low.restore()
  }
  low.save()
  low.scale(-1,1)
  low.translate(-6.11,3.06);low.rotate(-.28);low.scale(.02,.02)
  low.fillStyle=coal;low.font='bold 31px Arial';low.textAlign='center'
  low.fillText('XF-27',0,0)
  low.restore()
  const belly=new T.CanvasTexture(underside);belly.colorSpace=T.SRGBColorSpace;belly.anisotropy=4
  return {ink,relief,belly}
}

export function finSkin(side:number){
  const c=document.createElement('canvas')
  c.width=c.height=768
  const g=c.getContext('2d')!
  g.scale(768,768)
  g.fillStyle=side<0?coal:ivory;g.fillRect(0,0,1,1)
  const poly=(fill:string,p:Pt[])=>{
    g.fillStyle=fill;g.beginPath()
    for(const [u,v] of p)g.lineTo(side<0?u:1-u,v)
    g.closePath();g.fill()
  }
  poly(red,[[0,0],[1,0],[1,.19],[.12,.85]])
  poly('#ff7144',[[0,.91],[1,.18],[1,.206]])
  poly(lead,[[0,.98],[.9,.58],[.31,.91]])
  g.fillStyle=side<0?ivory:coal
  g.textAlign='center'
  // Use dimensions in texels for browsers that round font sizes near zero.
  g.setTransform(1,0,0,1,0,0)
  g.font='900 119px Arial';g.fillText('27',side<0?510:264,510)
  g.font='bold 29px Arial';g.fillText('XF    /    027',side<0?510:264,550)
  g.fillRect(side<0?418:176,569,181,7)
  for(const x of [50,97,331,565,701]){
    g.fillStyle='#2025349e';g.fillRect(x,0,3,768)
    for(let j=8;j<768;j+=21)g.fillRect(x+9,j,3,3)
  }
  for(const y of [66,422,632,711])g.fillRect(0,y,768,2)
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4
  return texture
}
