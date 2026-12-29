import * as T from 'three'
import {type Airframe} from './fleet.ts'
import {sectionAt,tails,ravenForeplane} from './planform.ts'
import {exterior,leadingSetback,skinRows,paintExtent} from './outerShape.ts'
import {inletPatch} from './sculpt.ts'
import {panels,ridge,keelSheets,shoulders} from './hulls.ts'
import {nozzles} from './nozzles.ts'
import {hinge,finPatch,boundaries} from './surfaces.ts'
import {coolers} from './servicePanels.ts'
import {ownerOf,recognition} from './acePaint.ts'
import {camouflage,imagePaint} from './paint.ts'
import {livery,insignia,wingFlash} from './livery.ts'

// Pigment never embosses markings. Ordinary team liveries share a linear
// texture for height, surface roughness and exposed metal.
const surfaces=new Map<string,T.CanvasTexture>()
const cache=new Map<string,ReturnType<typeof enamel>>()
export function finish(team:number,id:Airframe){
  const key=id+':'+team
  let item=cache.get(key)
  if(item)cache.delete(key)
  else item=enamel(team,id)
  cache.set(key,item)
  // Each local image has a unique id. Don't keep a full paint atlas for
  // every removed/reimported file for the entire lifetime of the page.
  if(cache.size>10){
    const [old,atlas]=cache.entries().next().value!
    cache.delete(old)
    atlas.map.dispose()
  }
  return item
}
// Each cached parked model owns (and releases) its high-resolution pair.
export function enamel(team:number,id:Airframe,scale=1){
  const canvas=()=>{
    const c=document.createElement('canvas')
    c.width=1024*scale;c.height=1280*scale
    const ctx=c.getContext('2d')!
    ctx.scale(scale,scale)
    return ctx
  }
  // Team colour changes the paint only. Do not draw, allocate or upload
  // another full-size physical surface for the second livery.
  // The ceramic finish has its own panel relief. Its loading order must not
  // change the metal or wear on a regular V-28 sharing the same airframe.
  const owner=ownerOf(id,team),clean=owner==='voyager'
  const surfaceId=clean?'ceramic-'+id:id
  const g=canvas(),relief=scale===1&&surfaces.has(surfaceId)?undefined:canvas()
  const channels=relief?[g,relief]:[g]
  const {half,width,start,length}=paintExtent(id)
  const sx=1024/width,sy=1280/length,X=(x:number)=>512+x*sx,Z=(z:number)=>(z-start)*sy
  let seed=id.charCodeAt(0)*8197+id.length*333
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296
  const paint=livery(id,team)
  const {base,shadow,primer,band,signal,ice}=paint
  const mark=owner?(owner==='gull'||owner==='post'||clean?band:ice):id==='volt'||id==='raven'?'#c7c9c1':'#253038'
  g.fillStyle=base;g.fillRect(0,0,1024,1280)
  if(relief){relief.fillStyle='rgb(134,151,67)';relief.fillRect(0,0,1024,1280)}
  camouflage(g,team)
  const image=imagePaint(team)
  // Long, softly oversprayed patches and sun bleaching around the spine.
  for(let i=0;i<64;i++){
    const x=rnd()*1024,y=rnd()*1280,r=60+rnd()*280
    if(clean)continue
    const spot=g.createRadialGradient(x,y,0,x,y,r)
    spot.addColorStop(0,i%3?'#2636411a':'#e7ede91c')
    spot.addColorStop(.68,i%3?'#182a370d':'#f1fffd0b')
    spot.addColorStop(1,'#30424c00')
    g.fillStyle=spot;g.fillRect(x-r,y-r,r*2,r*2)
  }
  type PT=[number,number]
  // Softly contrasting, swept fields of paint across the shoulders. Do this
  // before laying down the access seams so a panel is never a flat sticker.
  const field=(pts:PT[],ink:string,rough:number,metal=42)=>{
    for(const ctx of channels){
      ctx.beginPath()
      pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
      ctx.closePath();ctx.fillStyle=ctx===g?ink:'rgb(134,'+rough+','+metal+')';ctx.fill()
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
  let keel=false
  function seam(points:PT[],fasten=true){
    const path=new Path2D()
    for(const [i,p] of points.entries()){
      if(i===0)path.moveTo(...p)
      else path.lineTo(...p)
    }
    if(clean){
      g.strokeStyle=keel?'#3349628a':'#7b8b9c28';g.lineWidth=keel?.85:.66;g.stroke(path)
      if(relief){relief.lineWidth=1.1;relief.strokeStyle='#6ea378';relief.stroke(path)}
      return
    }
    g.lineWidth=5.3;g.strokeStyle='#17232d17';g.stroke(path)
    g.save();g.translate(.53,1.16);g.strokeStyle='#e8e9da56';g.lineWidth=1.15;g.stroke(path);g.restore()
    g.strokeStyle='#131c2181';g.lineWidth=1.08;g.stroke(path)
    if(relief){
      relief.save();relief.translate(.48,1.06)
      relief.lineWidth=1.33;relief.strokeStyle='#a07977';relief.stroke(path);relief.restore()
      relief.lineWidth=1.44;relief.strokeStyle='#45b142';relief.stroke(path)
    }
    if(!fasten)return
    for(let i=1;i<points.length;i++){
      const [x,y]=points[i-1],dx=points[i][0]-x,dy=points[i][1]-y,d=Math.hypot(dx,dy)
      for(let j=4;j<d-2;j+=7){
        const u=x+(j*dx-3*dy)/d,v=y+(j*dy+3*dx)/d
        g.fillStyle='#18212487';g.fillRect(u,v,1.3,1.32)
        g.fillStyle='#f5f8f46a';g.fillRect(u+.22,v+1.27,1.25,.66)
        if(relief){relief.fillStyle='#5276ae';relief.fillRect(u,v,1.35,1.4)}
      }
    }
  }
  function hatch(x:number,y:number,w:number,h:number,cut=4){
    const points:PT[]=[[x+cut,y],[x+w-cut,y],[x+w,y+cut],[x+w,y+h-cut],[x+w-cut,y+h],[x+cut,y+h],[x,y+h-cut],[x,y+cut],[x+cut,y]]
    const pick=rnd(),rough=Math.floor(133+51*rnd())
    if(clean){
      if(!keel)return
      field(points,'#45546211',rough)
      seam(points,false)
      for(const [sx,sy] of [[x+6,y+4],[x+w-6,y+h-4]]){
        g.fillStyle='#3b4e5b9c';g.fillRect(sx-1,sy-1,2,2)
      }
      return
    }
    field(points,pick<.62?'#26324220':'#eaefe51a',rough)
    seam(points,w>24)
    if(w>22&&h>17){
      // Recessed quarter-turn catches, on the free edge opposite the hinge.
      for(const v of [.29,.71]){
        g.fillStyle='#11191ec4';g.fillRect(x+w-5.1,y+v*h-1.45,2.9,3.3)
        g.fillStyle='#ccd4ccb4';g.fillRect(x+w-4.1,y+v*h-.8,.96,2.2)
        if(relief){relief.fillStyle='#447fb9';relief.fillRect(x+w-5,y+v*h-1.4,2.8,3.2)}
      }
    }
  }
  // Low contrast repairs are deliberately irregular, not a tiled grid.
  for(let i=0;i<192;i++){
    const x=117+rnd()*756,y=83+rnd()*1127,w=12+rnd()*69,h=14+rnd()*58,r=138+Math.round(rnd()*34)
    if(clean)continue
    field([[x,y],[x+w*.91,y],[x+w,y+5],[x+w,y+h],[x+5,y+h],[x,y+h-5]],
      i%4?shadow+'0d':primer+'18',r)
  }
  const ribs=ridge(id)
  const lip={falcon:6.05,wisp:5.09,volt:7.095,orca:6.09,raven:5.89}[id]
  const nose=exterior[id].cap
  const snout:PT[]=[[X(-1.38),Z(nose+.07)],[X(-.713),Z(nose-.024)],[X(-.358),Z(nose+.037)],
    [X(-.263),Z(nose-.056)],[X(.263),Z(nose-.056)],[X(.358),Z(nose+.037)],
    [X(.713),Z(nose-.024)],[X(1.38),Z(nose+.07)]]
  const ceramic=owner==='voyager'?band+'eb':id==='volt'?'#686c70c4':id==='wisp'?'#4c6168bc':
    id==='raven'?'#303746c8':id==='orca'?'#44504ae6':'#495462ba'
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
    if(!clean)wash(line(masks[id]),shadow,id==='falcon'?.73:id==='raven'?.65:.58,id==='volt'?7:17)
    // A graphite brow follows the lower edge of the glazing and forks
    // into the shoulder panels. Let the rear deck catch the light.
    const [cz,cw,cl]=exterior[id].glass
    field(line([[0,cz-3.04*cl],[cw*.84,cz-1.49*cl],[cw*1.23,cz-.21*cl],
      [cw*1.45,cz+2.71*cl],[cw*1.96,cz+3.46*cl],[cw*1.06,cz+2.98*cl],
      [cw*.48,cz+2.4*cl],[0,cz+2.35*cl]]),clean?band+'dc':band+'bd',180)
    field(line([[cw*1.22,cz],[cw*1.32,cz+.52*cl],[cw*1.43,cz+2.2*cl]]),signal+(clean?'e8':'da'),125)
    if(id==='falcon'||id==='raven'){
      field(line([[.18,-2.98],[.636,-1.97],[.91,.57],[.752,2.44],[.403,3.71],[.47,.853]]),band+'92',145)
      field(line([[.57,-1.75],[.77,.651],[.498,2.71],[.653,.359]]),ice+'70',164)
    }
    if(id==='orca')wash(line([[2.847,-2.442],[3.36,-1.63],[3.32,1.42],[3.413,2.87],[3.09,7.51],[2.68,7.26],[2.448,1.9]]),primer,.451,13)
    if(id==='volt'&&!clean)wash(line([[1.351,-3.36],[1.782,-2.792],[2.263,-.74],[2.533,1.75],[2.497,3.91],
      [2.352,5.479],[2.092,5.46],[2.118,2.687],[2.054,1.271],[1.693,-1.448]]),primer,.325,7)
    if(id==='raven')wash(line([[.654,-7.813],[1.164,-5.581],[1.073,-3.771],[1.928,-1.452],[2.405,-.307],[1.99,-.661],[.981,-2.796],[.765,-4.823]]),primer,.6,6)
    const W=(f:number,t:number):PT=>{
      const x=f*half,[,a,b]=sectionAt(id,x)
      return [U(x),Z(a+(b-a)*t+leadingSetback(id,x,t))]
    }
    const stations=[.23,.37,.47,.615,.79,.93,1]
    // Distinct fixed spars, replaceable leading-edge strips and separate
    // actuator doors. Follow the real control split on the forward-swept
    // model as well. These layers sit under the pilot's own wing art.
    if(!clean){
      const [inner,split,outer]=boundaries[id].map(x=>x/half)
      const foil=(p:PT[])=>p.map(([x,t])=>W(x,t))
      const service=(p:PT[],ink:string,rough:number,metal=55)=>{
        const path=foil(p)
        field(path,ink,rough,metal)
        seam([...path,path[0]],false)
      }
      const leading=[inner,split,(split+outer)/2,outer]
      for(let j=1;j<leading.length;j++){
        const a=leading[j-1],c=leading[j]
        service([[a,.041],[c,.041],[c,.126],[a,.126]],j%2?'#24313d52':'#ebeee646',j%2?139:119,116)
      }
      const sweepSign=id==='raven'?-1:1
      service([[inner,.2],[split,.2],[split-.012,.267],[split-.027,.54],
        [inner+.03,.54],[inner,.43]],'#35405038',179)
      service([[split,.205],[outer-.043,.205],[outer-.016,.354],
        [outer-.015,.53],[split+.013,.53]],'#c7d0d330',131)
      for(const [a,c] of [[inner,split],[split,outer]]){
        const shade=a===inner?'#1a243761':'#27364b4a'
        service([[a,.758],[c,.758],[c,.949],[a,.949]],shade,a===inner?187:157)
        field([W(a,.934),W(c,.934),W(c,.967),W(a,.967)],'#c1c5bd68',108,168)
        for(const fraction of [.2,.79]){
          const u=a+(c-a)*fraction,r=.137/half
          const path:PT[]=[[u-r,.72],[u-r,.6],[u-.5*r,.546],[u+r,.546],[u+r,.72]]
          service(path,'#212c3c68',146,129)
          const [px,py]=W(u,.765)
          g.fillStyle='#252d37';g.fillRect(px-4,py,8,3.6)
          g.fillStyle='#bac0be';g.fillRect(px-3,py+2,6,1.25)
        }
        const i=a+.355*(c-a),j=a+.62*(c-a)
        service([[i,.599],[j,.599],[j+.006*sweepSign,.687],[i+.006*sweepSign,.687]],'#15212e41',117,114)
      }
    }
    const sweep=stations.map(p=>W(p,.064))
    const edgeStations=stations.slice(id==='falcon'||id==='raven'?2:1)
    field([...edgeStations.map(p=>W(p,0)),...sweep.slice(stations.length-edgeStations.length).reverse()],primer+'88',169)
    wingFlash(id,paint,W,field)
    if(owner)recognition(g,owner,s,W)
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
    const [cx,cy]=W(id==='volt'?.567:id==='raven'?.62:.66,id==='volt'?.55:.41)
    if(image?.mode==='badge'){
      const [x,y]=W(id==='volt'?.553:id==='raven'?.623:.655,id==='volt'?.5:.4)
      const w=id==='wisp'?105:126
      g.drawImage(image.image,x-w*.5,y-w*.5,w,w)
    }else{
    g.save();g.translate(cx,cy);g.rotate(s*(id==='raven'?.34:-.1))
    g.globalAlpha=.88;g.strokeStyle=mark;g.lineWidth=1.72
    for(const t of [0,Math.PI]){
      g.beginPath();g.arc(0,0,20,t+.26,t+2.82);g.stroke()
    }
    insignia(g,id,mark,signal,team);g.restore()
    }
    const engine=nozzles[id],boom=id==='wisp'?.56:engine.x
    // Narrow walkway, installation marks and a pair of reinforced panels.
    const walk=id==='wisp'?1.12:id==='orca'?2.08:1.73
    const panel:PT[]=[[U(walk-.21),Z(-1.7)],[U(walk+.11),Z(-1.23)],[U(walk+.15),Z(1.17)],
      [U(walk-.11),Z(1.23)],[U(walk-.21),Z(.91)]]
    if(!clean){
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
    }else{
      // Minimalist orbital fuselage spine seams only — crisp and uncluttered.
      for(const u of [.64,1.72]){
        const x=U(u),y=Z(u<1?-6.0:-2.4)
        seam([[x,y],[x,Z(-.5)],[x+s*9,Z(.12)],[x+s*9,Z(4.4)]],false)
      }
      for(const z of [-3.3,.61,4.62]){
        seam([[512,Z(z)],[U(.56),Z(z)],[U(1.3),Z(z+.35)],[U(2.4),Z(z+.4)]],false)
      }
    }
    for(let i=0;i<9;i++){
      const x=U(i%2===0?.81:1.62),y=Z(-2.55+.77*i)
      hatch(x-14,y,28,25+Math.round(13*rnd()))
      if(i%2||clean)continue
      g.fillStyle='#30393e';g.fillRect(x-7,y+6,14,2)
      g.fillStyle='#d1bd88';g.fillRect(x-7,y+9,8,2)
    }
    const x=U(boom)
    // Raked shoulder covers, individually matched to the model relief.
    const cheek=shoulders[id].map(([z,c,w]):PT=>[U(c-.74*w),Z(z-.049)])
    const flank=shoulders[id].map(([z,c,w]):PT=>[U(c+.79*w),Z(z-.046)])
    if(!clean){
      field([...cheek,...flank.slice().reverse()],shadow+'4c',137)
      seam(cheek,false);seam(flank,false)
      field([cheek[1],cheek[2],flank[3],flank[2]],band+'84',154)
      // Keep high-visibility trim off the integral gun's blast panel.
      if(s>0)field([cheek[1],flank[2],flank[3]],signal+'a3',138)
    }
    // Narrow sloped vent surrounds coincide with the actual raised slats.
    const [vx,vz,vw,n,slope]=panels[id].vent
    const slot=(u:number,d:number):PT=>[U(vx+u),Z(vz+slope*u+d-.074)]
    const outline=[slot(-vw-.07,-.051),slot(vw+.07,-.051),slot(vw+.07,n*.115),
      slot(vw-.023,n*.115+.057),slot(-vw-.07,n*.115+.057)]
    field(outline,shadow+'8a',171);seam([...outline,outline[0]],true)
    const rim=ribs.map(([z,w]):PT=>[U(w*.95),Z(z-.069)])
    const ridgeEdge=ribs.map(([z,w]):PT=>[U(w*1.19),Z(z-.074)])
    field([...rim,...ridgeEdge.reverse()],'#141f2839',178)
    seam(rim,false)
    if(!clean){
      // Continuous service plate around the real deck louvres. The small
      // soot tails start at their aft edges and run with the airflow.
      const [cx,cz,w,l,angle,n]=coolers[id]
      const tab=(u:number,v:number):PT=>[U(cx+w*u),Z(cz+angle*w*u+l*v-.086)]
      const surround=[tab(-.58,-.11),tab(.48,-.11),tab(.61,-.043),tab(.61,1.04),
        tab(.43,1.14),tab(-.43,1.14),tab(-.61,1.06),tab(-.61,-.06)]
      field(surround,'#1a242e9a',131,119)
      seam([...surround,surround[0]])
      for(let j=0;j<n;j++){
        const t=j/n
        field([tab(-.49,t),tab(.49,t),tab(.49,t+.97/n),tab(-.49,t+.97/n)],'#111c21be',188)
      }
      const [px,py]=tab(-.45,1)
      const streak=g.createLinearGradient(px,py,px,py+sy*1.65)
      streak.addColorStop(0,'#221b1990');streak.addColorStop(.37,'#34231634');streak.addColorStop(1,'#271d1400')
      g.fillStyle=streak
      for(let k=0;k<7;k++)g.fillRect(px+s*k*sx*w*.13,py,s*sx*w*(k%3?.117:.048),sy*1.65)
    }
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
    const soot=U(engine.x)
    const burn=g.createRadialGradient(soot,Z(lip),12,soot,Z(lip),128)
    burn.addColorStop(0,'#30201b98');burn.addColorStop(.55,'#30241e41');burn.addColorStop(1,'#21191400')
    g.fillStyle=burn;g.fillRect(soot-133,Z(lip)-133,266,266)
    const outer=engine.x+engine.width,inner=Math.max(0,engine.x-engine.width*.88)
    const cover:PT[]=[[inner,lip],[inner,lip-.635],[inner+.185,lip-.749],[inner+.268,lip-.992],
      [outer-.36,lip-.991],[outer-.22,lip-.776],[outer,lip-.774],[outer,lip+.2],[inner,lip+.2]]
    const trim=line(cover)
    field(trim,clean?'#73635551':'#534f4edb',118,168)
    seam(trim.slice(0,-2))
    for(let i=0;i<9;i++){
      const u=inner+(outer-inner)*i/9
      const v=inner+(outer-inner)*(i+1)/9
      const t=lip-.62-.1*(i%3)
      field(line([[u,t],[v,t],[v,lip+.07],[u,lip+.07]]),
        i%2===0?'#272a32ac':i%3?'#b4a89186':'#8695a685',103+12*(i%4),182+16*(i%3))
      seam(line([[u,t],[u,lip+.05]]),false)
      g.fillStyle='#080e18b2';g.fillRect(U(u),Z(lip-.25),s*sx*(outer-inner)/9,1.8)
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
      field([pt(.65,.103),pt(1,.057),pt(1,1),pt(.829,1),pt(.89,.349)],band+'b6',145)
      field([pt(.867,.105),pt(.932,.079),pt(.968,.97),pt(.935,.97)],signal+'ec',126)
      field([pt(.971,0),pt(1,0),pt(1,1),pt(.98,1)],ice+'cc',147)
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
  g.fillStyle=base;g.fillRect(0,0,fw+32,fh+32)
  if(relief){relief.fillStyle='#869831';relief.fillRect(0,0,fw+32,fh+32)}
  const fin=(u:number,h:number):PT=>[left+u*fw,top+(1-h)*fh]
  const foot=g.createLinearGradient(0,top,0,top+fh)
  foot.addColorStop(0,'#cad5d91f');foot.addColorStop(.51,'#6d757700');foot.addColorStop(1,'#1729348c')
  g.fillStyle=foot;g.fillRect(0,0,fw+32,fh+32)
  field([fin(0,.098),fin(0,.926),fin(1,.926),fin(1,.19),fin(.675,.129),fin(.421,.23)],band+'ed',148)
  field([fin(0,.135),fin(.241,.265),fin(.752,.175),fin(1,.273),fin(1,.107),fin(0,.08)],shadow+'d1',169)
  field([fin(.022,0),fin(.064,0),fin(.085,.906),fin(.021,.905)],primer+'b0',158)
  field([fin(.71,.86),fin(.864,.9),fin(.964,.9),fin(.852,.368)],signal,126)
  field([fin(.811,.375),fin(.917,.78),fin(.918,.669),fin(.846,.329)],ice+'e1',144)
  field([fin(.043,.214),fin(.381,.327),fin(.254,.253)],signal+'e4',133)
  for(const u of [.09,.59,.735,.954])seam([fin(u,.06),fin(u,.91)],u!==.735)
  for(const v of [.12,.311,.661,.85])seam([fin(.03,v),fin(.574,v-.023),fin(.628,v),fin(.99,v)],v<.4)
  field([fin(.731,.094),fin(.976,.09),fin(.976,.87),fin(.731,.87)],'#15233337',177)
  field([fin(.124,.095),fin(.495,.102),fin(.54,.294),fin(.157,.272)],'#202c3b2c',183)
  field([fin(.028,.022),fin(.17,.027),fin(.173,.881),fin(.082,.899)],'#0c1a2b5a',162,121)
  for(const h of [.158,.43,.785]){
    field([fin(.672,h-.016),fin(.874,h-.016),fin(.874,h+.048),fin(.686,h+.048)],'#0b1423a1',116,155)
    field([fin(.748,h),fin(.867,h),fin(.847,h+.027),fin(.748,h+.027)],'#a4a398cb',108,196)
  }
  hatch(left+58,top+fh-57,31,20,5)
  for(let j=0;j<89;j++){
    const x=left+rnd()*fw,y=top+rnd()*fh
    g.fillStyle=j%2?'#15242f17':'#bdcacc15';g.fillRect(x,y,2+rnd()*19,.5+rnd())
  }
  // The two side cowls get a developed strip rather than a stretched
  // projection of wing panels. Use only the atlas corner ahead of the tips.
  const ip=inletPatch
  g.fillStyle=base;g.fillRect(ip.left-7,ip.top-7,ip.width+14,ip.height+14)
  if(relief){relief.fillStyle='#86963e';relief.fillRect(ip.left-7,ip.top-7,ip.width+14,ip.height+14)}
  const lipUV=(u:number,v:number):PT=>[ip.left+ip.width*u,ip.top+ip.height*v]
  field([lipUV(0,0),lipUV(.066,0),lipUV(.066,1),lipUV(0,1)],primer+'92',165)
  field([lipUV(.32,0),lipUV(.54,0),lipUV(.69,.48),lipUV(.63,1),lipUV(.39,1)],shadow+'72',141)
  field([lipUV(.062,.15),lipUV(.456,.11),lipUV(.201,.25),lipUV(.079,.339)],band+'ce',153)
  field([lipUV(.079,.29),lipUV(.33,.167),lipUV(.098,.344)],signal,124)
  for(const u of [.081,.31,.61,.862])seam([lipUV(u,.018),lipUV(u+.066,.48),lipUV(u+.066,.99)])
  for(const v of [.26,.82])seam([lipUV(.071,v),lipUV(.32,v),lipUV(.418,v-.036),lipUV(.96,v-.031)],false)
  hatch(ip.left+104,ip.top+101,31,38,4)
  g.fillStyle=mark;g.fillRect(ip.left+34,ip.top+93,24,5)
  g.fillStyle='#caad6e';g.fillRect(ip.left+34,ip.top+93,13,2)
  // Two developed keel panels: access covers, recessed catches and a pale
  // lip under the chin. No mirrored cockpit, spine or dorsal vent markings.
  keel=true
  for(const [page,q] of keelSheets(id).entries()){
    for(const c of channels){
      c.fillStyle=c===g?base:'#86963e';c.fillRect(q.left-8,q.top-8,q.width+16,q.height+16)
    }
    const pos=(u:number,v:number):PT=>[q.left+q.width*(.5+u*.5),q.top+q.height*v]
    const edge=g.createLinearGradient(q.left,0,q.left+q.width,0)
    for(const t of [0,.18,.48,.52,.82,1])
      edge.addColorStop(t,t===0||t===1?shadow+'34':t<.2||t>.8?primer+'46':primer+'11')
    g.fillStyle=edge;g.fillRect(q.left-6,q.top-6,q.width+12,q.height+12)
    if(!page){
      const chin=(nose-q.from)/(q.to-q.from)
      field([pos(-1,-.02),pos(1,-.02),pos(1,chin),pos(-1,chin)],ceramic,182)
      seam([pos(-1,chin),pos(1,chin)],false)
      hatch(q.left+81,q.top+128,60,82,9)
      seam([pos(0,.52),pos(0,.852)],false)
    }else{
      const w=id==='wisp'?36:id==='orca'?52:42
      hatch(q.left+111-w*.5,q.top+29,w,113,6)
      hatch(q.left+99,q.top+151,24,36)
      seam([pos(0,.13),pos(0,.563)],false)
    }
    for(const s of [-1,1]){
      const at=(x:number,y:number)=>pos(x*s,y)
      if(!page){
        seam([at(.76,.36),at(.72,.58),at(.66,.62),at(.66,.86),at(.47,.96),at(.47,1)])
        seam([at(0,.951),at(.34,.951),at(.44,.876),at(1,.876)])
        for(const v of [.549,.701,.78]){
          const [x,y]=at(.216,v)
          g.fillStyle=band+'b9';g.fillRect(x-2,y,5,2)
          g.fillStyle=ice+'c1';g.fillRect(x-2,y+2,5,1)
        }
      }else{
        const inset=id==='wisp'?.29:id==='orca'?.33:.235
        const door=[at(inset,.133),at(.491,.074),at(.648,.197),at(.624,.361),
          at(.544,.492),at(inset+.071,.56),at(inset,.501),at(inset,.133)]
        field(door,clean?'#8a9eae25':primer+'37',150);seam(door)
        if(clean){
          const marker=[at(.674,.352),at(.717,.335),at(.717,.387)]
          field(marker,signal+'da',120)
          const trail=[at(.725,.39),at(.762,.366),at(.762,.44)]
          field(trail,band+'94',140)
          const zone=[at(.182,.874),at(.271,.816),at(.642,.803),at(.836,.766),at(.945,.83),at(.921,.997),at(.13,.997)]
          field(zone,'#5e626635',145);seam(zone.slice(0,5),false)
          seam([at(.078,.643),at(.29,.631),at(.408,.559),at(.401,.371)],false)
        }
        seam([at(.462,.089),at(.472,.32),at(.357,.423),at(.357,.538)],false)
        seam([at(.086,.817),at(.316,.782),at(.46,.804),at(.63,.749),at(.84,.759),at(1,.729)])
        seam([at(.721,.017),at(.721,.436),at(.625,.602),at(.635,.747)])
        field([at(.63,.67),at(.731,.506),at(.861,.438),at(.786,.619)],shadow+'73',171)
        for(let j=0;j<5;j++){
          const [x,y]=at(.453+.008*j,.62+.017*j)
          g.fillStyle='#1d2b35b3';g.fillRect(x,y,s*14,2)
          g.fillStyle='#ddd4bbad';g.fillRect(x,y+2,s*13,1)
        }
        const oxide=g.createLinearGradient(0,q.top+q.height*.74,0,q.top+q.height)
        oxide.addColorStop(0,'#3e301e00');oxide.addColorStop(1,'#382d2399')
        g.fillStyle=oxide;g.fillRect(q.left+111,q.top+q.height*.74,s*112,q.height*.28)
      }
    }
  }

  keel=false
  for(let i=0;i<13800;i++){
    const x=rnd()*1024,y=rnd()*1280,d=rnd(),h=1+rnd()*4
    if(!clean){g.fillStyle=d>.5?'#edf2e914':'#181a1b14';g.fillRect(x,y,1+d,h)}
    if(relief){relief.fillStyle=d>.5?'#8cb83e':'#78865d';relief.fillRect(x,y,1.6,3)}
  }
  // Subtle directional wear follows airflow. Keep cloudy areas on paint
  // diffuse, while maintenance strips and exposed lips catch a narrow glint.
  for(let j=0;j<1650;j++){
    const x=1024*rnd(),y=1280*rnd(),wide=rnd()
    const streak=3+rnd()*24,st2=4+rnd()*18 // keep seed progression independent of livery order
    if(relief){
      relief.fillStyle=j%4?'#86735e30':'#86bd3628'
      relief.fillRect(x,y,.55+wide*2,streak)
    }
    if(!clean){g.fillStyle=j%4?'#d5e1db0b':'#161e2211';g.fillRect(x,y,.65+wide*2,st2)}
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
  if(!clean)weather(g,relief,rnd)
  // A transparent sheet is a decal layer. A fully opaque exported
  // template replaces the albedo exactly, leaving physical channels intact.
  if(image?.mode==='sheet')g.drawImage(image.image,0,0,1024,1280)
  const texture=(ctx:CanvasRenderingContext2D)=>{
    const tex=new T.CanvasTexture(ctx.canvas);tex.anisotropy=scale*4
    return tex
  }
  const map=texture(g),surface=relief?texture(relief):surfaces.get(surfaceId)!
  if(scale===1&&relief)surfaces.set(surfaceId,surface)
  map.colorSpace=T.SRGBColorSpace
  return {map,surface,start,width,length,base}
}


function weather(g:CanvasRenderingContext2D,relief:CanvasRenderingContext2D|undefined,rnd:()=>number){
  const temp=document.createElement('canvas'),brush=temp.getContext('2d')!
  for(const [width,height,opacity] of [[23,28,.094],[64,61,.093],[153,218,.065],[451,550,.097]]){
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
