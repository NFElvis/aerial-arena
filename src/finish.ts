import * as T from 'three'
import {type Airframe,fleet} from './fleet.ts'
import {noses,ends,sectionAt,wings,tails,ravenForeplane} from './planform.ts'
import {hinge,finPatch} from './surfaces.ts'

// Pigment never embosses markings. Each aircraft shares a second linear
// texture between team liveries: height, surface roughness, exposed metal.
const surfaces=new Map<Airframe,T.CanvasTexture>()
const cache=new Map<string,ReturnType<typeof enamel>>()
export function finish(team:number,id:Airframe){
  const key=id+team
  if(!cache.has(key))cache.set(key,enamel(team,id))
  return cache.get(key)!
}
function enamel(team:number,id:Airframe){
  const canvas=()=>{
    const c=document.createElement('canvas')
    c.width=1024;c.height=1280
    return c.getContext('2d')!
  }
  const g=canvas(),relief=canvas()
  const half=wings[id].at(-1)![0],width=2*half+.72,start=noses[id]-.32,length=ends[id]-start+.4
  const sx=1024/width,sy=1280/length,X=(x:number)=>512+x*sx,Z=(z:number)=>(z-start)*sy
  let seed=id.charCodeAt(0)*8197+id.length*333
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296
  const colors={
    falcon:['#77848d','#867e7d'],wisp:['#939fa1','#a09a91'],volt:['#485763','#5c5558'],
    orca:['#6c7773','#77736a'],raven:['#667382','#77757d']
  }
  const bright=team?'#92453d':id==='falcon'?'#bc7449':fleet[id].color
  g.fillStyle=colors[id][team];g.fillRect(0,0,1024,1280)
  relief.fillStyle='rgb(134,144,51)';relief.fillRect(0,0,1024,1280)
  // Long, softly oversprayed patches and sun bleaching around the spine.
  for(let i=0;i<64;i++){
    const x=rnd()*1024,y=rnd()*1280,r=60+rnd()*280
    const spot=g.createRadialGradient(x,y,0,x,y,r)
    spot.addColorStop(0,i%3?'#26364123':'#e7ede926')
    spot.addColorStop(.68,i%3?'#182a3713':'#f1fffd12')
    spot.addColorStop(1,'#30424c00')
    g.fillStyle=spot;g.fillRect(x-r,y-r,r*2,r*2)
  }
  type PT=[number,number]
  // Softly contrasting, swept fields of paint across the shoulders. Do this
  // before laying down the access seams so a panel is never a flat sticker.
  const field=(pts:PT[],ink:string,rough:number)=>{
    for(const ctx of [g,relief]){
      ctx.beginPath()
      pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
      ctx.closePath();ctx.fillStyle=ctx===g?ink:'rgb(134,'+rough+',49)';ctx.fill()
    }
  }
  function seam(points:PT[],fasten=true){
    const path=new Path2D()
    for(const [i,p] of points.entries()){
      if(i===0)path.moveTo(...p)
      else path.lineTo(...p)
    }
    g.save();g.translate(.3,1.3);g.strokeStyle='#e9f4ef41';g.lineWidth=1;g.stroke(path);g.restore()
    g.strokeStyle='#13222d8a';g.lineWidth=1.12;g.stroke(path)
    relief.lineWidth=1.55;relief.strokeStyle='#42ad69';relief.stroke(path)
    if(!fasten)return
    for(let i=1;i<points.length;i++){
      const [x,y]=points[i-1],dx=points[i][0]-x,dy=points[i][1]-y,d=Math.hypot(dx,dy)
      for(let j=4;j<d-2;j+=7){
        const u=x+(j*dx-3*dy)/d,v=y+(j*dy+3*dx)/d
        g.fillStyle='#18292d99';g.fillRect(u,v,1.35,1.4)
        g.fillStyle='#f5f8f48a';g.fillRect(u+.22,v+1.35,1.3,.69)
        relief.fillStyle='#4a839b';relief.fillRect(u,v,1.35,1.4)
      }
    }
  }
  function hatch(x:number,y:number,w:number,h:number,cut=4){
    const points:PT[]=[[x+cut,y],[x+w-cut,y],[x+w,y+cut],[x+w,y+h-cut],[x+w-cut,y+h],[x+cut,y+h],[x,y+h-cut],[x,y+cut],[x+cut,y]]
    g.fillStyle=rnd()<.62?'#26324227':'#eaefe51b';g.fillRect(x,y,w,h)
    relief.fillStyle='rgb(134,'+Math.floor(133+51*rnd())+',65)';relief.fillRect(x,y,w,h)
    seam(points,w>24)
  }
  for(const s of [-1,1]){
    const U=(t:number)=>X(s*t)
    const W=(f:number,t:number):PT=>{
      const x=f*half,[,a,b]=sectionAt(id,x)
      return [U(x),Z(a+(b-a)*t)]
    }
    const stations=[.23,.37,.47,.615,.79,.93,1]
    const sweep=stations.map(p=>W(p,.064))
    field([...stations.map(p=>W(p,0)),...sweep.slice().reverse()],'#232d3845',133)
    field([W(.25,.12),W(.52,.13),W(.57,.34),W(.86,.24),W(.81,.57),W(.62,.56),W(.49,.74),W(.256,.721)],
      id==='volt'?'#afc2cc28':'#15273836',177)
    field([W(.34,.73),W(.59,.74),W(.71,.98),W(.46,1)],'#e8eee916',149)
    field([W(.45,.14),W(.73,.05),W(.895,.317),W(.742,.216),W(.57,.348)],'#bbc8cc25',163)
    for(const f of [.064,.186,.568,hinge,.954])seam(stations.map(p=>W(p,f)),f!==.064)
    // Fine stencils and discoloured hinge lips. All artwork follows the sweep.
    const path=stations.map(p=>W(p,hinge))
    for(const c of [g,relief]){
      c.beginPath()
      path.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y))
      c.lineWidth=2.3;c.strokeStyle=c===g?'#1119219a':'#2c8599';c.stroke()
    }
    for(const [i,x] of stations.entries()){
      const p=W(x,.17),q=W(x-.034,.47),r=W(x-.034,hinge)
      seam([p,q,r]);seam([W(x-.011,.767),W(x-.01,1)])
      if(i>1&&x<.92){
        const [cx,cy]=W(x-.077,.615)
        hatch(cx-15,cy-10,30,20)
      }
    }
    const [cx,cy]=W(.71,.4)
    g.save();g.translate(cx,cy);g.rotate(s*(id==='raven'?.34:-.1))
    g.globalAlpha=.76;g.strokeStyle='#33414a';g.lineWidth=3
    g.beginPath();g.arc(0,0,19,0,Math.PI*2);g.stroke()
    g.fillStyle='#36454f';g.beginPath();g.moveTo(-32,-4);g.lineTo(0,0);g.lineTo(32,-4)
    g.lineTo(12,7);g.lineTo(0,11);g.lineTo(-12,7);g.fill()
    g.fillStyle=bright;g.fillRect(-3,-12,6,6);g.restore()
    const boom=id==='wisp'?.62:id==='orca'?1.21:id==='raven'?1.31:id==='volt'?1.22:1.35
    // Narrow walkway, installation marks and a pair of reinforced panels.
    const walk=id==='wisp'?1.12:id==='orca'?2.08:1.73
    const panel:PT[]=[[U(walk-.21),Z(-1.7)],[U(walk+.11),Z(-1.23)],[U(walk+.15),Z(1.17)],
      [U(walk-.11),Z(1.23)],[U(walk-.21),Z(.91)]]
    field(panel,'#1928344a',207)
    seam([...panel,panel[0]],false)
    for(let j=0;j<21;j++){
      g.fillStyle='#c1c7ba86'
      g.fillRect(U(walk-.13),Z(-1.31+j*.114),1.25,3.3)
    }
    for(let j=0;j<3;j++){
      const px=U(boom)-9,py=Z(-1.97+1.66*j)
      g.fillStyle='#202930c2';g.fillRect(px,py,18,8)
      g.fillStyle='#afa576';g.fillRect(px+1,py+1,9,1.75)
      g.fillStyle='#cad0cb';g.fillRect(px+1,py+4,15,.9);g.fillRect(px+1,py+6,11,.8)
    }
    for(const [u,z] of [[.42,-4.87],[.51,.41],[.58,2.09],[boom,3.52]]){
      for(const ctx of [g,relief]){
        ctx.beginPath();ctx.arc(U(u),Z(z),9,0,Math.PI*2)
        ctx.fillStyle=ctx===g?'#323d4772':'#839475';ctx.fill()
        ctx.lineWidth=1.4;ctx.strokeStyle=ctx===g?'#1b27338c':'#469b70';ctx.stroke()
      }
      g.fillStyle='#c4ccbf94';g.fillRect(U(u)-2,Z(z)-6,4,1.32)
    }
    for(const u of [.32,.64,.91,1.19,1.72,2.08]){
      const x=U(u),y=Z(u<1?-6.4:-2.8)
      seam([[x,y],[x,Z(-.5)],[x+s*9,Z(.12)],[x+s*9,Z(4.68)]],u!==.91)
    }
    for(const z of [-6.4,-5,-3.3,-2.5,-.7,.61,1.68,3.84,4.62,5.42,6.04]){
      seam([[512,Z(z)],[U(.56),Z(z)],[U(1.3),Z(z+.35)],[U(2.61),Z(z+.41)]])
    }
    for(let i=0;i<9;i++){
      const x=U(i%2===0?.81:1.62),y=Z(-2.55+.77*i)
      hatch(x-14,y,28,25+Math.round(13*rnd()))
      if(i%2)continue
      g.fillStyle='#30393e';g.fillRect(x-7,y+6,14,2)
      g.fillStyle='#d1bd88';g.fillRect(x-7,y+9,8,2)
    }
    const x=U(boom),y=Z(2.32)
    hatch(x-18,y,36,47)
    for(let j=0;j<7;j++){
      g.fillStyle='#232e33cc';g.fillRect(x-13,y+6+j*5,26,2.2)
      g.fillStyle='#d4dcca88';g.fillRect(x-13,y+8+j*5,26,.9)
    }
    const shade=g.createLinearGradient(512,0,U(3.5),0)
    for(const [p,a] of [[0,.03],[.21,.09],[.29,.21],[.36,.06],[.57,.04],[.64,.28],[.8,.05],[1,0]])
      shade.addColorStop(p,'rgba(9,22,31,'+a+')')
    const first=Z(-3.15),fade=Z(-1.8)-first
    g.fillStyle=shade
    for(let i=0;i<24;i++){
      g.globalAlpha=(i+.5)/24
      g.fillRect(512,first+fade*i/24,s*sx*3.5,fade/24)
    }
    g.globalAlpha=1;g.fillRect(512,first+fade,s*sx*3.5,1280)
    for(let i=0;i<132;i++){
      const x=U(.23+rnd()*half*.93),y=Z(-.85+rnd()*6),h=11+rnd()*110
      const wash=g.createLinearGradient(0,y,0,y+h)
      wash.addColorStop(0,'rgba(51,35,24,'+(.018+rnd()*.126)+')');wash.addColorStop(1,'#241e1400')
      g.fillStyle=wash;g.fillRect(x,y,1+rnd()*3,h)
    }
    const lip=id==='wisp'?5.07:id==='volt'?7.04:5.99
    const burn=g.createRadialGradient(x,Z(lip),12,x,Z(lip),138)
    burn.addColorStop(0,'#30201b98');burn.addColorStop(.55,'#30241e41');burn.addColorStop(1,'#21191400')
    g.fillStyle=burn;g.fillRect(x-140,Z(lip)-140,280,280)
    for(let j=0;j<24;j++){
      const u=x+(rnd()-.5)*sx*1.75,a=Z(lip-.24-rnd()*1.09)
      g.fillStyle=j%3?'#2c242222':'#d4c1a81a';g.fillRect(u,a,.65+rnd()*2.4,Z(lip)-a)
      relief.fillStyle='#839b93';relief.fillRect(u,a,.8,Z(lip)-a)
    }
    const [px,py]=W(.46,.36)
    g.save();g.translate(px,py);g.rotate(s*(id==='raven'?-.37:.35))
    g.font='bold 9px monospace';g.fillStyle='#253944cb';g.textAlign='center'
    g.fillText('NO STEP',0,0);g.fillRect(-24,3,48,1);g.restore()
  }
  // The dorsal spine and tailplanes sit outside the main wing's panel grid.
  for(const z of [-.28,1.17,2.65,3.26]){
    const w=z>2?.26:.37
    seam([[X(-w),Z(z+.044)],[X(-w*.72),Z(z)],[X(w*.72),Z(z)],[X(w),Z(z+.044)]])
  }
  hatch(497,Z(.59),30,28,6);hatch(500,Z(1.51),24,38,6)
  for(const s of [-1,1]){
    function tailPanel(corners:number[][],fore:boolean){
      const [a,c,d,e]=corners
      const pt=(f:number,u:number):PT=>{
        const k=(i:number)=>(a[i]*(1-u)+u*e[i])*(1-f)+(c[i]*(1-u)+u*d[i])*f
        return [X(k(0)*s),Z(k(1))]
      }
      const start=fore?.257:id==='falcon'?.39:.21
      const mid=id==='falcon'?.66:.57
      field([pt(start,0),pt(1,0),pt(1,.135),pt(start,.079)],'#17273569',137)
      field([pt(mid,.12),pt(.93,.14),pt(.93,.71),pt(mid,.74)],'#26333f32',181)
      field([pt(.935,0),pt(1,0),pt(1,1),pt(.935,1)],'#25364187',144)
      for(const u of [.087,.743,.938])seam([pt(start,u),pt(mid,u),pt(1,u)],u!==.938)
      for(const f of [mid,.936])seam([pt(f,.099),pt(f,.56),pt(f+.032,.74),pt(f+.032,.94)])
      const [x,y]=pt(mid-.069,.42)
      hatch(x-6,y-6,12,12,3)
      g.fillStyle='#313738cf';g.fillRect(x-4,y-1,8,2)
    }
    if(id!=='volt')tailPanel(tails[id],id==='wisp')
    if(id==='raven')tailPanel(ravenForeplane,true)
  }
  // Raised fasteners, a service hatch, rain streaks and the metal leading
  // strip on the fin. The movable part of the rudder uses the same artwork.
  const {left,top,width:fw,height:fh}=finPatch
  g.fillStyle=colors[id][team];g.fillRect(0,0,fw+32,fh+32)
  relief.fillStyle='#869831';relief.fillRect(0,0,fw+32,fh+32)
  const fin=(u:number,h:number):PT=>[left+u*fw,top+(1-h)*fh]
  const foot=g.createLinearGradient(0,top,0,top+fh)
  foot.addColorStop(0,'#cad5d91f');foot.addColorStop(.51,'#6d757700');foot.addColorStop(1,'#1729348c')
  g.fillStyle=foot;g.fillRect(0,0,fw+32,fh+32)
  for(const u of [.09,.59,.735,.954])seam([fin(u,.06),fin(u,.91)],u!==.735)
  for(const v of [.12,.311,.661,.85])seam([fin(.03,v),fin(.574,v-.023),fin(.628,v),fin(.99,v)],v<.4)
  field([fin(.731,.094),fin(.976,.09),fin(.976,.87),fin(.731,.87)],'#15233337',177)
  field([fin(.124,.095),fin(.495,.102),fin(.54,.294),fin(.157,.272)],'#202c3b2c',183)
  hatch(left+58,top+fh-57,31,20,5)
  for(let j=0;j<89;j++){
    const x=left+rnd()*fw,y=top+rnd()*fh
    g.fillStyle=j%2?'#15242f17':'#bdcacc15';g.fillRect(x,y,2+rnd()*19,.5+rnd())
  }
  for(let i=0;i<13800;i++){
    const x=rnd()*1024,y=rnd()*1280,d=rnd()
    g.fillStyle=d>.5?'#edf2e914':'#181a1b14';g.fillRect(x,y,1+d,1+rnd()*4)
    relief.fillStyle=d>.5?'#8cb83e':'#78865d';relief.fillRect(x,y,1.6,3)
  }
  // Subtle directional wear follows airflow. Keep cloudy areas on paint
  // diffuse, while maintenance strips and exposed lips catch a narrow glint.
  for(let j=0;j<1650;j++){
    const x=1024*rnd(),y=1280*rnd(),wide=rnd()
    relief.fillStyle=j%4?'#86735e30':'#86bd3628'
    relief.fillRect(x,y,.55+wide*2,3+rnd()*24)
    g.fillStyle=j%4?'#d5e1db0b':'#161e2211'
    g.fillRect(x,y,.65+wide*2,4+rnd()*18)
  }
  for(const side of [-1,1]){
    const stations=wings[id]
    for(let i=1;i<stations.length;i++){
      const from=stations[i-1],to=stations[i]
      for(const ctx of [g,relief]){
        ctx.beginPath();ctx.moveTo(X(side*from[0]),Z(from[1]+.047))
        ctx.lineTo(X(side*to[0]),Z(to[1]+.047))
        ctx.lineWidth=4;ctx.strokeStyle=ctx===g?'#bac4c650':'#8657d8';ctx.stroke()
      }
    }
  }
  const texture=(ctx:CanvasRenderingContext2D)=>{
    const tex=new T.CanvasTexture(ctx.canvas);tex.anisotropy=4
    return tex
  }
  if(!surfaces.has(id))surfaces.set(id,texture(relief))
  const map=texture(g),surface=surfaces.get(id)!
  map.colorSpace=T.SRGBColorSpace
  return {map,surface,start,width,length,base:colors[id][team]}
}
