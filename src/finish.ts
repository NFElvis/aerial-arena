import * as T from 'three'
import {type Airframe} from './fleet.ts'
import {sectionAt,wings,tails,ravenForeplane} from './planform.ts'
import {exterior,leadingSetback,skinRows} from './outerShape.ts'
import {inletPatch} from './sculpt.ts'
import {panels,ridge} from './hulls.ts'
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
  // Team colour changes the paint only. Do not draw, allocate or upload
  // another full-size physical surface for the second livery.
  const g=canvas(),relief=surfaces.has(id)?undefined:canvas()
  const channels=relief?[g,relief]:[g]
  const half=wings[id].at(-1)![0],width=2*half+.72,start=exterior[id].nose-.32,length=exterior[id].tail-start+.4
  const sx=1024/width,sy=1280/length,X=(x:number)=>512+x*sx,Z=(z:number)=>(z-start)*sy
  let seed=id.charCodeAt(0)*8197+id.length*333
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296
  const colors={
    falcon:['#868a88','#8b8581'],wisp:['#98a4a6','#aba399'],volt:['#41464b','#514447'],
    orca:['#73786c','#7c7367'],raven:['#535c67','#655760']
  }
  const [shadow,primer,bright]={
    falcon:['#454f54','#bebeb2','#ba8752'],wisp:['#4b646e','#c1cbca','#6a9695'],
    volt:['#20262a','#77746d','#ad8d58'],orca:['#37463e','#a8a997','#879278'],
    raven:['#282e3a','#adb4b7','#877c91']
  }[id]
  const mark=id==='volt'||id==='raven'?'#c7c9c1':'#253038'
  g.fillStyle=colors[id][team];g.fillRect(0,0,1024,1280)
  if(relief){relief.fillStyle='rgb(134,151,67)';relief.fillRect(0,0,1024,1280)}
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
    for(const ctx of channels){
      ctx.beginPath()
      pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
      ctx.closePath();ctx.fillStyle=ctx===g?ink:'rgb(134,'+rough+',49)';ctx.fill()
    }
  }
  // A worn paint boundary has a soft outer layer and a sharper centre,
  // unlike the machined edges of access doors. Paint never changes height.
  function wash(pts:PT[],color:string,opacity:number,feather:number){
    for(const ctx of channels){
      ctx.save();ctx.beginPath()
      pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
      ctx.closePath();ctx.lineJoin='round'
      ctx.fillStyle=ctx.strokeStyle=ctx===g?color:color===primer?'#86ad31':'#868155'
      ctx.globalAlpha=opacity*.79;ctx.fill()
      ctx.globalAlpha=opacity*.095
      for(let i=1;i<=5;i++){ctx.lineWidth=feather*i*.2;ctx.stroke()}
      ctx.restore()
    }
  }
  function seam(points:PT[],fasten=true){
    const path=new Path2D()
    for(const [i,p] of points.entries()){
      if(i===0)path.moveTo(...p)
      else path.lineTo(...p)
    }
    g.lineWidth=5.1;g.strokeStyle='#17232d13';g.stroke(path)
    g.save();g.translate(.41,.96);g.strokeStyle='#e8e9da48';g.lineWidth=1.08;g.stroke(path);g.restore()
    g.strokeStyle='#131c217e';g.lineWidth=.94;g.stroke(path)
    if(relief){relief.lineWidth=1.29;relief.strokeStyle='#56ac62';relief.stroke(path)}
    if(!fasten)return
    for(let i=1;i<points.length;i++){
      const [x,y]=points[i-1],dx=points[i][0]-x,dy=points[i][1]-y,d=Math.hypot(dx,dy)
      for(let j=4;j<d-2;j+=7){
        const u=x+(j*dx-3*dy)/d,v=y+(j*dy+3*dx)/d
        g.fillStyle='#1821248f';g.fillRect(u,v,1.18,1.21)
        g.fillStyle='#f5f8f46a';g.fillRect(u+.22,v+1.23,1.18,.62)
        if(relief){relief.fillStyle='#4a839b';relief.fillRect(u,v,1.35,1.4)}
      }
    }
  }
  function hatch(x:number,y:number,w:number,h:number,cut=4){
    const points:PT[]=[[x+cut,y],[x+w-cut,y],[x+w,y+cut],[x+w,y+h-cut],[x+w-cut,y+h],[x+cut,y+h],[x,y+h-cut],[x,y+cut],[x+cut,y]]
    field(points,rnd()<.62?'#26324220':'#eaefe51a',Math.floor(133+51*rnd()))
    seam(points,w>24)
  }
  // Low contrast repairs are deliberately irregular, not a tiled grid.
  for(let i=0;i<246;i++){
    const x=117+rnd()*756,y=83+rnd()*1127,w=12+rnd()*69,h=14+rnd()*58
    field([[x,y],[x+w*.91,y],[x+w,y+5],[x+w,y+h],[x+5,y+h],[x,y+h-5]],
      i%4?shadow+'12':primer+'21',138+Math.round(rnd()*34))
  }
  const ribs=ridge(id)
  const lip={falcon:6.05,wisp:5.09,volt:7.095,orca:6.09,raven:5.89}[id]
  const nose=exterior[id].cap
  const snout:PT[]=[[X(-1.38),Z(nose+.07)],[X(-.713),Z(nose-.024)],[X(-.358),Z(nose+.037)],
    [X(-.263),Z(nose-.056)],[X(.263),Z(nose-.056)],[X(.358),Z(nose+.037)],
    [X(.713),Z(nose-.024)],[X(1.38),Z(nose+.07)]]
  const ceramic=id==='volt'||id==='wisp'?shadow+'91':id==='raven'?'#78808b94':primer+'66'
  field([[X(-1.4),0],...snout,[X(1.4),0]],ceramic,182)
  seam(snout,false)
  for(const s of [-1,1]){
    const U=(t:number)=>X(s*t)
    const line=(points:PT[])=>points.map(([x,z]):PT=>[U(x),Z(z)])
    // Hand-placed values keep the five finishes readable from behind,
    // where the tail and the centre of the wing dominate the frame.
    const masks:Record<Airframe,PT[]>={
      falcon:[[0,-6.76],[.53,-5.37],[.86,-2.73],[1.57,-1.65],[2.6,-.66],[2.21,.16],[2.39,1.16],[1.74,2.43],[1.61,4.21],[.73,4.94],[0,4.96]],
      wisp:[[0,-6.71],[.447,-5.21],[.688,-2.164],[1.328,-.807],[1.41,.816],[.91,2.78],[.47,4.83],[0,4.97]],
      volt:[[0,-8.23],[.723,-5.76],[.864,-3.436],[2.112,1.2],[2.051,3.89],[1.92,5.89],[.53,6.64],[0,6.31]],
      orca:[[0,-5.009],[.99,-3.694],[2.375,-1.14],[2.103,.22],[2.427,.86],[2.311,2.35],[1.59,3.49],[.83,3.7],[.65,4.39],[0,4.65]],
      raven:[[0,-7.916],[.487,-6.098],[.949,-2.524],[1.75,-.673],[2.533,.316],[2.41,1.23],[1.12,3.2],[.48,5.61],[0,5.41]]
    }
    wash(line(masks[id]),shadow,id==='falcon'?.48:id==='raven'?.63:.45,id==='volt'?7:38)
    if(id==='orca')wash(line([[2.847,-2.442],[3.36,-1.63],[3.32,1.42],[3.413,2.87],[3.09,7.51],[2.68,7.26],[2.448,1.9]]),primer,.451,13)
    if(id==='volt')wash(line([[1.351,-3.36],[1.782,-2.792],[2.263,-.74],[2.533,1.75],[2.497,3.91],
      [2.352,5.479],[2.092,5.46],[2.118,2.687],[2.054,1.271],[1.693,-1.448]]),primer,.325,7)
    if(id==='raven')wash(line([[.654,-7.813],[1.164,-5.581],[1.073,-3.771],[1.928,-1.452],[2.405,-.307],[1.99,-.661],[.981,-2.796],[.765,-4.823]]),primer,.6,6)
    const W=(f:number,t:number):PT=>{
      const x=f*half,[,a,b]=sectionAt(id,x)
      return [U(x),Z(a+(b-a)*t+leadingSetback(id,x,t))]
    }
    const stations=[.23,.37,.47,.615,.79,.93,1]
    const sweep=stations.map(p=>W(p,.064))
    const sweepPaint=(points:PT[])=>points.map(([x,z])=>W(x,z))
    const wingMasks:Record<Airframe,PT[]>={
      falcon:[[.366,.137],[.512,.176],[.584,.263],[.747,.18],[.87,.296],[.794,.67],[.581,.711],[.537,.605],[.43,.724],[.344,.57]],
      wisp:[[.227,.132],[.52,.244],[.664,.168],[.791,.313],[.917,.373],[.876,.62],[.61,.55],[.413,.657],[.297,.458]],
      volt:[[.369,.135],[.702,.069],[.89,.553],[.709,.38],[.646,.526],[.437,.28]],
      orca:[[.334,.162],[.472,.113],[.68,.318],[.736,.173],[.876,.243],[.914,.501],[.829,.794],[.667,.719],[.56,.61],[.37,.687]],
      raven:[[.346,.187],[.649,.11],[.789,.325],[.85,.587],[.621,.628],[.522,.855],[.408,.682]]
    }
    wash(sweepPaint(wingMasks[id]),id==='volt'?primer:shadow,id==='volt'?.37:.43,
      id==='volt'||id==='raven'?6:id==='wisp'?16:26)
    const edgeStations=stations.slice(id==='falcon'||id==='raven'?2:1)
    field([...edgeStations.map(p=>W(p,0)),...sweep.slice(stations.length-edgeStations.length).reverse()],primer+'88',169)
    if(id==='raven')field([W(.798,0),W(1,0),W(1,1),W(.84,1),W(.907,.65),W(.831,.303)],primer+'a9',172)
    if(id==='wisp')field([W(.282,.084),W(.93,.083),W(.84,.17),W(.421,.138)],primer+'8a',167)
    if(id==='orca')wash([W(.47,.51),W(.571,.334),W(.717,.095),W(.773,.637),W(.644,.876),W(.541,.789)],primer,.286,22)
    field([W(.34,.73),W(.59,.74),W(.71,.98),W(.46,1)],'#e8eee916',149)
    for(const f of [.064,.186,.568,hinge,.954])seam(stations.map(p=>W(p,f)),f!==.064)
    // Fine stencils and discoloured hinge lips. All artwork follows the sweep.
    const path=stations.map(p=>W(p,hinge))
    for(const c of channels){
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
    g.globalAlpha=.72;g.strokeStyle=mark;g.lineWidth=2.3;g.scale(.829,.829)
    g.beginPath();g.arc(0,0,19,0,Math.PI*2);g.stroke()
    g.fillStyle=mark;g.beginPath();g.moveTo(-32,-4);g.lineTo(0,0);g.lineTo(32,-4)
    g.lineTo(12,7);g.lineTo(0,11);g.lineTo(-12,7);g.fill()
    g.fillStyle=team?'#964c42':bright;g.fillRect(-3,-12,6,6);g.restore()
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
      for(const ctx of channels){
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
    const x=U(boom)
    // Narrow sloped vent surrounds coincide with the actual raised slats.
    const [vx,vz,vw,n,slope]=panels[id].vent
    const slot=(u:number,d:number):PT=>[U(vx+u),Z(vz+slope*u+d-.074)]
    const outline=[slot(-vw-.07,-.051),slot(vw+.07,-.051),slot(vw+.07,n*.115),
      slot(vw-.023,n*.115+.057),slot(-vw-.07,n*.115+.057)]
    field(outline,shadow+'8a',171);seam([...outline,outline[0]],true)
    const rim=ribs.map(([z,w]):PT=>[U(w*.95),Z(z-.069)])
    const base=ribs.map(([z,w]):PT=>[U(w*1.19),Z(z-.074)])
    field([...rim,...base.reverse()],'#141f2839',178)
    seam(rim,false)
    const fin=id==='orca'?2.91:id==='wisp'?0:id==='raven'?2.02:id==='volt'?1.759:1.79
    const shadeAt=(axis:number,z:number,rx:number,rz:number,tone:string)=>{
      g.save();g.translate(U(axis),Z(z));g.scale(sx*rx,sy*rz)
      const a=g.createRadialGradient(0,0,.03,0,0,1)
      a.addColorStop(0,tone);a.addColorStop(1,'#10171d00')
      g.fillStyle=a;g.fillRect(-1,-1,2,2);g.restore()
    }
    shadeAt(fin,id==='wisp'?3.67:4.63,.59,2.55,'#0c192469')
    if(id!=='wisp')shadeAt(boom*.491,3.66,.348,2.71,'#2b272647')
    const [glassZ,glassW,glassL]=exterior[id].glass
    shadeAt(glassW*.954,glassZ,.316,glassL*2.46,'#111a225c')
    if(id==='raven')shadeAt(.366,2.76,.507,3.597,'#16202e81')
    if(id==='orca')shadeAt(2.245,1.37,.38,2.721,'#171c1b76')
    if(id==='volt')shadeAt(2.073,.672,.357,3.878,'#1018216e')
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
    // Salt, heat and re-coated panels pick up a different highlight on
    // the rear deck. Keep the centre of the single-tail variant aligned.
    const soot=U(id==='wisp'?0:boom)
    const burn=g.createRadialGradient(soot,Z(lip),12,soot,Z(lip),128)
    burn.addColorStop(0,'#30201b98');burn.addColorStop(.55,'#30241e41');burn.addColorStop(1,'#21191400')
    g.fillStyle=burn;g.fillRect(soot-133,Z(lip)-133,266,266)
    const outer=id==='wisp'?1.12:1.008,inner=id==='wisp'?0:boom-.865
    const cover:PT[]=[[inner,lip],[inner,lip-.635],[inner+.185,lip-.749],[inner+.268,lip-.992],
      [outer+(id==='wisp'?-.369:boom-.38),lip-.991],[outer+(id==='wisp'?-.233:boom-.22),lip-.776],
      [id==='wisp'?outer:boom+outer,lip-.774],[id==='wisp'?outer:boom+outer,lip+.2],[inner,lip+.2]]
    const trim=line(cover)
    field(trim,'#73635551',125)
    seam(trim.slice(0,-2))
    for(let i=0;i<9;i++){
      const u=inner+(id==='wisp'?1.09:1.819)*i/9
      g.fillStyle=i%2===0?'#44383829':'#a09b8e38'
      g.fillRect(U(u),Z(lip-.633),s*sx*(id==='wisp'?.108:.191),sy*.706)
    }
    for(let j=0;j<24;j++){
      const u=x+(rnd()-.5)*sx*1.75,a=Z(lip-.24-rnd()*1.09)
      g.fillStyle=j%3?'#2c242222':'#d4c1a81a';g.fillRect(u,a,.65+rnd()*2.4,Z(lip)-a)
      if(relief){relief.fillStyle='#839b93';relief.fillRect(u,a,.8,Z(lip)-a)}
    }
    const [px,py]=W(.46,.36)
    g.save();g.translate(px,py);g.rotate(s*(id==='raven'?-.37:.35))
    g.font='bold 9px monospace';g.fillStyle=mark;g.globalAlpha=.77;g.textAlign='center'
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
      field([pt(start,0),pt(1,0),pt(1,.135),pt(start,.079)],primer+'7f',152)
      field([pt(mid,.12),pt(.93,.14),pt(.93,.71),pt(mid,.74)],'#26333f32',181)
      field([pt(.935,0),pt(1,0),pt(1,1),pt(.935,1)],primer+'94',147)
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
  if(relief){relief.fillStyle='#869831';relief.fillRect(0,0,fw+32,fh+32)}
  const fin=(u:number,h:number):PT=>[left+u*fw,top+(1-h)*fh]
  const foot=g.createLinearGradient(0,top,0,top+fh)
  foot.addColorStop(0,'#cad5d91f');foot.addColorStop(.51,'#6d757700');foot.addColorStop(1,'#1729348c')
  g.fillStyle=foot;g.fillRect(0,0,fw+32,fh+32)
  wash([fin(.13,.021),fin(.21,.58),fin(.536,.75),fin(.943,.93),fin(.996,.062)],
    shadow,.41,24)
  field([fin(0,0),fin(.091,0),fin(.103,.93),fin(0,.93)],primer+'88',158)
  for(const u of [.09,.59,.735,.954])seam([fin(u,.06),fin(u,.91)],u!==.735)
  for(const v of [.12,.311,.661,.85])seam([fin(.03,v),fin(.574,v-.023),fin(.628,v),fin(.99,v)],v<.4)
  field([fin(.731,.094),fin(.976,.09),fin(.976,.87),fin(.731,.87)],'#15233337',177)
  field([fin(.124,.095),fin(.495,.102),fin(.54,.294),fin(.157,.272)],'#202c3b2c',183)
  hatch(left+58,top+fh-57,31,20,5)
  for(let j=0;j<89;j++){
    const x=left+rnd()*fw,y=top+rnd()*fh
    g.fillStyle=j%2?'#15242f17':'#bdcacc15';g.fillRect(x,y,2+rnd()*19,.5+rnd())
  }
  // The two side cowls get a developed strip rather than a stretched
  // projection of wing panels. Use only the atlas corner ahead of the tips.
  const ip=inletPatch
  g.fillStyle=colors[id][team];g.fillRect(ip.left-7,ip.top-7,ip.width+14,ip.height+14)
  if(relief){relief.fillStyle='#86963e';relief.fillRect(ip.left-7,ip.top-7,ip.width+14,ip.height+14)}
  const lipUV=(u:number,v:number):PT=>[ip.left+ip.width*u,ip.top+ip.height*v]
  field([lipUV(0,0),lipUV(.066,0),lipUV(.066,1),lipUV(0,1)],primer+'92',165)
  field([lipUV(.32,0),lipUV(.54,0),lipUV(.69,.48),lipUV(.63,1),lipUV(.39,1)],shadow+'57',141)
  for(const u of [.081,.31,.61,.862])seam([lipUV(u,.018),lipUV(u+.066,.48),lipUV(u+.066,.99)])
  for(const v of [.26,.82])seam([lipUV(.071,v),lipUV(.32,v),lipUV(.418,v-.036),lipUV(.96,v-.031)],false)
  hatch(ip.left+104,ip.top+101,31,38,4)
  g.fillStyle=mark;g.fillRect(ip.left+34,ip.top+93,24,5)
  g.fillStyle='#caad6e';g.fillRect(ip.left+34,ip.top+93,13,2)
  for(let i=0;i<13800;i++){
    const x=rnd()*1024,y=rnd()*1280,d=rnd()
    g.fillStyle=d>.5?'#edf2e914':'#181a1b14';g.fillRect(x,y,1+d,1+rnd()*4)
    if(relief){relief.fillStyle=d>.5?'#8cb83e':'#78865d';relief.fillRect(x,y,1.6,3)}
  }
  // Subtle directional wear follows airflow. Keep cloudy areas on paint
  // diffuse, while maintenance strips and exposed lips catch a narrow glint.
  for(let j=0;j<1650;j++){
    const x=1024*rnd(),y=1280*rnd(),wide=rnd()
    const streak=3+rnd()*24 // keep seed progression independent of livery order
    if(relief){
      relief.fillStyle=j%4?'#86735e30':'#86bd3628'
      relief.fillRect(x,y,.55+wide*2,streak)
    }
    g.fillStyle=j%4?'#d5e1db0b':'#161e2211'
    g.fillRect(x,y,.65+wide*2,4+rnd()*18)
  }
  for(const side of [-1,1]){
    const stations=skinRows[id]
    for(let i=1;i<stations.length;i++){
      const from=stations[i-1],to=stations[i]
      for(const ctx of channels){
        ctx.beginPath();ctx.moveTo(X(side*from[0]),Z(from[1]+leadingSetback(id,from[0],0)+.047))
        ctx.lineTo(X(side*to[0]),Z(to[1]+leadingSetback(id,to[0],0)+.047))
        ctx.lineWidth=4;ctx.strokeStyle=ctx===g?'#bac4c650':'#8657d8';ctx.stroke()
      }
    }
  }
  // Four frequencies of seeded mottling in the albedo; the second pass
  // varies porosity, not height. Tiny generated layers, no external images,
  // additional sampler or work in the flight loop.
  weather(g,relief,rnd)
  const texture=(ctx:CanvasRenderingContext2D)=>{
    const tex=new T.CanvasTexture(ctx.canvas);tex.anisotropy=4
    return tex
  }
  if(relief)surfaces.set(id,texture(relief))
  const map=texture(g),surface=surfaces.get(id)!
  map.colorSpace=T.SRGBColorSpace
  return {map,surface,start,width,length,base:colors[id][team]}
}


function weather(g:CanvasRenderingContext2D,relief:CanvasRenderingContext2D|undefined,rnd:()=>number){
  const temp=document.createElement('canvas'),brush=temp.getContext('2d')!
  for(const [width,height,opacity] of [[23,28,.16],[64,61,.124],[153,218,.116],[451,550,.116]]){
    temp.width=width;temp.height=height
    const layer=brush.createImageData(width,height)
    if(!layer)return // geometry-only tests do not instantiate a pixel buffer
    const data=layer.data
    for(let i=0;i<data.length;i+=4){
      const v=41+rnd()*167
      data[i]=data[i+1]=data[i+2]=v;data[i+3]=255
    }
    brush.putImageData(layer,0,0)
    g.save();g.globalCompositeOperation='soft-light';g.globalAlpha=opacity
    g.drawImage(temp,0,0,1024,1280);g.restore()
    if(!relief)continue
    for(let i=0;i<data.length;i+=4){
      data[i]=134;data[i+2]=97-.25*data[i+1];data[i+1]=66+data[i+1]*.68
    }
    brush.putImageData(layer,0,0)
    relief.save();relief.globalAlpha=opacity*.63;relief.drawImage(temp,0,0,1024,1280);relief.restore()
  }
}
