import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {XF_Body,XF_Wing,XF_Tail,XF_Fin,XF_Muzzle,XF_Nozzle,XF_Racks,XF_Special,type XFSection,type XFPoint} from './aceModelLayout.ts'
import {atStation,xfUV} from './aceModelPanels.ts'

type Pt=XFPoint
type Mat=T.Material
export type Station=[z:number,x:number,y:number,halfWidth:number,height:number,depth:number]
export type Materials=Record<'skin'|'metal'|'chrome'|'pad'|'charcoal'|'glass'|'bronze'|'edge'|'red'|'white'|'dark'|'lit',Mat>
const V=T.Vector3,pi=Math.PI
export function meshOf(rows:Pt[][],paint?:(r:number,i:number)=>[number,number],underside?:(j:number)=>boolean){
  const geo=new T.BufferGeometry(),pos:number[]=[],uv:number[]=[],index:number[]=[]
  const w=rows[0].length
  for(let i=0;i<rows.length;i++)for(let j=0;j<w;j++){
    const k=i*w+j,p=rows[i][j]
    pos.push(...p);uv.push(...(paint?paint(i,j):xfUV(p[0],p[2])))
    if(i&&j)index.push(k-w-1,k-w,k,k-w-1,k,k-1)
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(index)
  if(underside)geo.userData.lower=Array.from({length:pos.length/3},(_,i)=>Number(underside(i%w)))
  geo.computeVertexNormals()
  return geo
}
// Matched longitudinal stations with flattened chines and a shallow keel.
export function skin(stations:Station[],edge=false){
  const line=edge?
    [[0,1],[.7,.96],[.96,.64],[1,.24],[1,-.59],[.72,-1],[-.72,-1],[-1,-.59],[-1,.24],[-.96,.64],[-.7,.96],[0,1]]:
    [[0,1],[.25,.97],[.47,.83],[.64,.57],[.77,.28],[.98,.09],[1,0],[.99,-.08],[.74,-.32],[.54,-.75],[.29,-.97],[0,-1],[-.29,-.97],[-.54,-.75],[-.74,-.32],[-.99,-.08],[-1,0],[-.98,.09],[-.77,.28],[-.64,.57],[-.47,.83],[-.25,.97],[0,1]]
  return meshOf(stations.map(([z,x,y,w,u,l])=>line.map(([s,t])=>[x+w*s,y+t*(t>0?u:l),z])),undefined,j=>line[j][1]<0)
}
const ratio=[0,.032,.123,.31,.64,.78,.84,.975,1,.975,.84,.78,.64,.31,.123,.032,0]
export function foil(sections:XFSection[],side:number,from:number,to:number,fin=false){
  const along=ratio.map(f=>from+(to-from)*f)
  const rows=sections.map(([x,a,b,y,h])=>along.map((d,k):Pt=>{
    const f=Math.pow(Math.max(.01,Math.sin(pi*d)),.47)*(1.18-.57*d)*(k>8?-1:1)
    return [side*(x+(fin?-h*f:0)),y+(fin?0:h*f),a+(b-a)*d]
  }))
  if(!fin)return meshOf(rows,undefined,j=>j>8)
  // Separate seams at the trailing edge: the serial reads correctly from
  // both sides of each canted fin, not mirrored through a double-sided panel.
  return mergeGeometries([0,8].map(start=>meshOf(rows.map(row=>row.slice(start,start+9)),(i,j)=>{
    const x=along[start+j]
    return [(side>0)===(start===0)?x:1-x,(sections[i][3]-sections[0][3])/(sections.at(-1)![3]-sections[0][3])]
  })))
}
export function finEnd(section:XFSection,side:number,from:number,to:number,fin=false){
  const [x,a,b,y,h]=section
  const p:Pt=[side*x,y,a+(b-a)*(from+to)*.5]
  return meshOf([Array<Pt>(ratio.length).fill(p),ratio.map((n,k)=>{
    const d=from+n*(to-from),f=Math.pow(Math.max(.01,Math.sin(pi*d)),.47)*(1.18-.57*d)*(k>8?-1:1)
    return [side*(x+(fin?-h*f:0)),y+(fin?0:h*f),a+(b-a)*d]
  })])
}

// Batch by moving joint and material. Only static detailing is dropped at
// long range. The geometry of each joint is also used by the wreck slicer.
export function workshop(root:T.Group,m:Materials,map?:(u:number,v:number)=>[number,number]){
  const detail=new T.Group()
  root.add(detail)
  const batches=new Map<T.Group,Map<Mat,T.BufferGeometry[]>>()
  const add=(shape:T.BufferGeometry,material:Mat,parent=root)=>{
    if(!batches.has(parent))batches.set(parent,new Map())
    const byMat=batches.get(parent)!
    if(!byMat.has(material))byMat.set(material,[])
    if(!shape.index)shape.setIndex(Array.from({length:shape.attributes.position.count},(_,i)=>i))
    if(material===m.skin){
      shape.setAttribute('lowerSkin',new T.Float32BufferAttribute(shape.userData.lower,1))
      if(map){
        const uv=shape.attributes.uv
        for(let i=0;i<uv.count;i++)uv.setXY(i,...map(uv.getX(i),uv.getY(i)))
      }
    }
    byMat.get(material)!.push(shape)
  }
  function box(mat:Mat,at:Pt,size:Pt,rot:Pt=[0,0,0],parent=root){
    const g=new T.BoxGeometry(...size).applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rot,'YXZ'))).translate(...at)
    add(g,mat,parent)
  }
  function rod(mat:Mat,p1:Pt,p2:Pt,r:number,end=r,parent=detail){
    const a=new V(...p1),b=new V(...p2),d=b.clone().sub(a),q=new T.Quaternion().setFromUnitVectors(new V(0,1,0),d.clone().normalize())
    add(new T.CylinderGeometry(end,r,d.length(),12).applyQuaternion(q).translate(...a.lerp(b,.5).toArray()),mat,parent)
  }
  function group(p:Pt){
    const g=new T.Group();g.position.set(...p);root.add(g)
    return g
  }
  function sphere(mat:Mat,p:Pt,scale:Pt,parent=detail){
    const g=new T.SphereGeometry(1,22,14).scale(...scale).translate(...p)
    add(g,mat,parent)
  }
  function build(){
    const meshes:T.Mesh[]=[]
    for(const [parent,byMat] of batches)for(const [mat,geos] of byMat){
      const geometry=geos.length===1?geos[0]:mergeGeometries(geos)
      if(!geometry)throw Error(root.name+' 几何合并失败')
      const piece=new T.Mesh(geometry,mat)
      piece.castShadow=mat!==m.glass;piece.receiveShadow=true
      parent.add(piece);meshes.push(piece)
    }
    return meshes
  }
  return {add,group,box,rod,sphere,detail,build}
}

export function buildAirframe(root:T.Group,m:Materials,fins:Mat[]){
  const {add,box,rod,sphere,group,detail,build}=workshop(root,m)
  const crown=[-.05,.06,.42,.74,.87,.93,1.01,1.11,1.36,1.42,1.39,1.34,1.08,.75,.36,.12]
  const body:Station[]=XF_Body.map(([z,w,l],i)=>[z,0,0,z>8?1.21:w,crown[i],-l])
  body[0][2]=-.055;body[0][4]=.018;body[0][5]=.018
  add(skin(body.slice(0,4)),m.charcoal)
  add(skin(body.slice(3,-1)),m.skin)
  rod(m.metal,[0,-.055,-14.08],[0,-.055,-13.38],.011,.071)
  // Tinted pressure canopy with an embedded cockpit and two structural bows.
  const deck:[number,number,number,number][]=[
    [-9.34,.76,.12,.049],[-9.03,.79,.4,.26],[-8.37,.84,.732,.83],[-7.76,.85,.862,1.14],
    [-7.11,.88,.894,1.25],[-6.41,.96,.87,1.18],[-5.61,1.01,.796,.98],[-4.78,1.14,.62,.58],[-3.81,1.23,.24,.2],[-3.45,1.24,.04,.03]
  ]
  function arch(row:typeof deck[number],r:number,k:number):Pt{
    const [z,base,w,h]=row,angle=pi*k/24
    return [Math.cos(angle)*w*r,base+h*Math.sin(angle)*r,z]
  }
  const canopy=(f:number)=>deck.map(row=>Array.from({length:25},(_,k)=>arch(row,f,k)))
  add(meshOf(canopy(1)),m.glass)
  const glassBase:Station[]=deck.map(([z,y,w])=>[z,0,y,w*1.1,.09,.24])
  add(skin(glassBase),m.edge)
  for(const row of [deck[2],deck[6]]){
    const band=Array.from({length:2},(_,i)=>Array.from({length:25},(_,k)=>{
      const v=arch(row,1.012,k)
      v[2]+=(i-.5)*.087
      return v
    }))
    add(meshOf(band),m.charcoal,detail)
  }
  box(m.dark,[0,1.16,-6.86],[.89,.51,1.12],[-.22,0,0],detail)
  box(m.pad,[0,1.51,-6.44],[.59,.69,.53],[-.24,0,0],detail)
  sphere(m.pad,[0,1.29,-6.97],[.381,.359,.31])
  sphere(m.white,[0,1.62,-7.04],[.251,.277,.29])
  sphere(m.dark,[0,1.61,-7.216],[.26,.158,.176])
  sphere(m.edge,[0,1.473,-7.287],[.145,.109,.155])
  for(const side of [-1,1]){
    rod(m.charcoal,[side*.162,1.636,-7.077],[.266*side,1.636,-7.077],.108)
    rod(m.edge,[.242*side,1.613,-7.018],[.242*side,1.415,-7.196],.031)
    rod(m.bronze,[side*.29,1.46,-6.92],[side*.164,1.215,-7.264],.055)
    rod(m.dark,[side*.29,1.23,-7.09],[side*.284,1.157,-7.543],.091)
  }
  rod(m.dark,[.11,1.423,-7.32],[.132,1.13,-7.42],.043)
  for(let i=0;i<9;i++){
    const y=1.41-i*.03
    rod(m.edge,[.107,y,-7.325-i*.01],[.134,y-.009,-7.323-i*.01],.044)
  }
  box(m.dark,[0,1.2,-8.03],[.81,.23,.59],[.1,0,0],detail)
  box(m.bronze,[0,1.46,-7.99],[.49,.31,.035],[.35,0,0],detail)
  // Recessed shoulder cannon and shield. The port coincides exactly with
  // the simulation and the flare origin, including when the hull rolls.
  const [gx,gy,gz]=XF_Muzzle
  add(skin([[gz+.17,gx,gy,.195,.19,.19],[-6.77,1.52,.31,.446,.26,.38],[-4.42,1.6,.38,.33,.09,.18]]),m.metal)
  rod(m.pad,XF_Muzzle,[gx,gy,gz+.59],.135,.16,root)
  rod(m.dark,[gx,gy,gz-.003],[gx,gy,gz+.04],.099,.099,root)
  for(let j=0;j<8;j++){
    const u=j*pi/4
    rod(m.chrome,[gx+.101*Math.cos(u),gy+.101*Math.sin(u),gz+.012],
      [gx+.101*Math.cos(u),gy+.101*Math.sin(u),gz+.33],.012)
  }
  const flaps:T.Group[]=[],brakes:T.Group[]=[],nozzles:T.Group[]=[],doors:T.Group[]=[],rails:T.Group[]=[]
  for(const side of [-1,1]){
    // Distinct leading-edge extensions, a cranked trapezoidal wing, and
    // split tailplanes. Hinge vectors live in the unrolled body frame.
    const shoulder:XFSection[]=[[.93,-9.18,3.12,.09,.27],[1.61,-7.36,3.41,.13,.31],[2.3,-5.55,3.58,.17,.29],[3.45,-3.91,3.47,.18,.18]]
    add(foil(shoulder,side,0,1),m.skin)
    add(foil(XF_Wing,side,0,.79),m.skin)
    add(finEnd(XF_Wing.at(-1)!,side,0,.79),m.metal)
    const hinge=group([side*4.24,.25,3.82]);flaps.push(hinge)
    add(foil(XF_Wing,side,.793,1).translate(-hinge.position.x,-hinge.position.y,-hinge.position.z),m.skin,hinge)
    add(finEnd(XF_Wing.at(-1)!,side,.793,1).translate(-hinge.position.x,-hinge.position.y,-hinge.position.z),m.edge,hinge)
    const tail=group([side*2.4,.22,7.06]);flaps.push(tail)
    add(foil(XF_Tail,side,0,1).translate(-tail.position.x,-tail.position.y,-tail.position.z),m.skin,tail)
    add(finEnd(XF_Tail.at(-1)!,side,0,1).translate(-tail.position.x,-tail.position.y,-tail.position.z),m.metal,tail)
    add(foil(XF_Fin,side,0,1,true),fins[side===1?1:0])
    add(finEnd(XF_Fin.at(-1)!,side,0,1,true),m.red)
    const spar=group([side*2.4,.64,3.08])
    add(skin([[-1.45,0,-.1,.07,.03,.12],[-.12,0,0,.41,.38,.54],[1.75,.11*side,.02,.44,.5,.6],[4.39,0,-.02,.17,.11,.22]]),m.metal,spar)
    // Paired oblique intakes. Real lip, recessed throat and vane bank.
    const x=side*1.74
    const intake:Station[]=[[-5.03,x,-.55,.82,.52,.61],[-4.13,x+.16*side,-.59,.93,.68,.84],[-2.36,side*1.8,-.28,1.22,.77,1.28],
      [1,side*1.73,-.11,1.39,1.07,1.32],[3.7,side*1.73,-.06,1.31,1.14,1.27],[6.3,side*1.67,-.09,1.2,1.09,1.02],[8.18,side*1.64,-.12,1.12,.78,.78]]
    const lip=skin(intake,true)
    const attr=lip.attributes.position
    for(let j=0;j<attr.count;j++)if(attr.getZ(j)<-4.9)
      attr.setZ(j,attr.getZ(j)+.18*attr.getY(j)+.33*(Math.abs(attr.getX(j))-1.72))
    lip.computeVertexNormals();add(lip,m.skin)
    box(m.dark,[x,-.55,-5.12],[1.65,1.15,.24],[-.16,-side*.31,0])
    box(m.edge,[x,-.028,-5.3],[1.94,.091,.52],[0,-side*.31,0])
    box(m.metal,[x,-1.12,-5.3],[1.85,.122,.5],[0,-side*.31,0])
    box(m.edge,[x+side*.81,-.56,-5.02],[.123,1.16,.67],[-.19,-side*.29,-side*.14])
    for(let k=0;k<5;k++){
      const u=(k-2)*.23
      box(m.pad,[x+side*u,-.61,-5.31+.31*u],[.034,.84,.15],[-.12,0,-side*.21],detail)
    }
    for(let k=0;k<9;k++){
      box(m.pad,[side*(2.584+k*.036),.451,-2.91+k*.174],[.32,.092,.102],[.29,side*.44,.23*side],detail)
      box(m.chrome,[side*(2.584+k*.036),.466,-2.92+k*.174],[.32,.096,.018],[.29,side*.44,.23*side],detail)
    }
    // Stage-dependent dorsal split speed brakes. Visible red inner skins.
    const airbrake=group([side*.62,1.18,2.41])
    brakes.push(airbrake)
    const plate:XFSection[]=[[.13,2.42,5.38,1.34,.062],[.82,2.73,5.73,1.0,.046],[1.24,3.5,5.05,.912,.021]]
    const blade=foil(plate,side,0,1).translate(-side*.62,-1.18,-2.41)
    add(blade,m.red,airbrake)
    add(blade.clone().translate(0,.048,0),m.charcoal,airbrake)
    // Square thrust vector modules pivot about their forward hinges.
    const [u,y,z]=XF_Nozzle
    const nozzle=group([u*side,y,8.12])
    nozzles.push(nozzle)
    const rear=z-8.12
    add(skin([[-.31,0,0,1.14,.8,.8],[.4,0,0,1.19,.68,.68],[rear,0,0,1.04,.58,.58]],true),m.metal,nozzle)
    for(const top of [-1,1]){
      box(m.pad,[0,.55*top,rear-.19],[2.04,.095,.61],[.074*top,0,0],nozzle)
      for(let j=0;j<12;j++){
        const dx=(j-5.5)*.178
        box(j%3===1?m.edge:m.metal,[dx,top*.679,.82],[.166,.098,1.45],[top*.136,0,0],nozzle)
        box(m.chrome,[dx,top*.724,.63],[.038,.064,.54],[top*.125,0,0],nozzle)
        box(m.edge,[dx,top*.544,rear],[.156,.032,.112],[top*.09,0,0],nozzle)
      }
    }
    for(const s of [-1,1])box(m.edge,[s*1.05,0,rear-.14],[.101,1.07,.48],[0,s*-.08,0],nozzle)
    box(m.dark,[0,0,rear-.19],[2.03,1.04,.072],[0,0,0],nozzle)
    box(m.lit,[0,0,rear-.14],[1.88,.79,.06],[0,0,0],nozzle)
    for(let j=-6;j<=6;j++)for(const k of [-1,1])
      box(m.pad,[j*.139,.368*k,rear-.065],[.051,.082,.079],[k*-.39,0,0],nozzle)
    for(const k of [-1,1])box(m.edge,[k*.93,0,rear-.054],[.12,.84,.145],[0,.23*k,0],nozzle)
    box(m.dark,[0,0,rear-.077],[1.77,.009,.028],[0,0,0],nozzle)
    // Internal doors rotate about the outer sill. The extended launch shoe
    // and the visible store reach the exact same point as XF_Special.
    const door=group([1.25*side,-1.37,-1.95])
    doors.push(door)
    box(m.charcoal,[-.62*side,0,0],[1.21,.096,4.88],[0,0,0],door)
    box(m.red,[-.62*side,.056,0],[1.08,.045,4.48],[0,0,0],door)
    for(let j=-2;j<=2;j++)box(m.metal,[-.62*side,.11,j*.91],[1.12,.067,.084],[0,0,0],door)
    const rack=group([.66*side,XF_Special[0][1],XF_Special[0][2]])
    rails.push(rack)
    box(m.metal,[0,.37,0],[.19,.46,2.49],[0,0,0],rack)
    box(m.red,[0,.21,0],[.224,.075,1.73],[0,0,0],rack)
  }
  for(const [i,[x,y,z]] of XF_Racks.entries()){
    if(i<4)continue
    const [,f,b,h]=atStation(XF_Wing,Math.abs(x))
    const route=Math.min(1.77,(b-f)*.66)
    box(m.metal,[x,(h+y)/2+.08,z],[.136,h-y-.17,route],[.035,0,0])
    box(m.edge,[x,y+.2,z],[.18,.094,route+.19])
    box(m.white,[x,y+.16,z],[.208,.034,route*.72])
  }
  // Pilot, triangular glare shield and six service sensors.
  for(let k=0;k<5;k++)box(m.metal,[0,1.386,-3.65+k*.13],[.36,.04,.051],[-.18,0,0],detail)
  for(const d of [-1,1])rod(m.chrome,[.64*d,.39,-10.25],[.71*d,.44,-10.72],.034,.018)
  box(m.pad,[0,.01,8.29],[1.09,.61,1.16],[-.04,0,0])
  box(m.metal,[0,.18,8.16],[1.23,.17,1.88],[-.17,0,0])
  const meshes=build()
  return {detail,meshes,flaps,nozzles,doors,rails,brakes}
}
