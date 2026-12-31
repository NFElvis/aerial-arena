import * as T from 'three'
import type {RaidPlane} from './types.ts'
import type {XFPoint as Pt,XFSection} from './aceModelLayout.ts'
import {foil,skin,meshOf,finEnd,workshop,type Station,type Materials} from './aceModelGeometry.ts'
import {relicUV,callsignTag} from './aceModel01Panels.ts'
import {radiatorTravel} from './aceModel01Heat.ts'
import {X01_Pivot,X01_Wing,X01_Glove,X01_Body,X01_Engine,X01_Tail,X01_Fin,X01_Nozzle,X01_Salvo,
  X01_Muzzle,X01_Special,X01_Racks,X01_Fence,x01Point,x01Split,x01Sweep} from './aceModel01Layout.ts'

type Shop=ReturnType<typeof workshop>
const pi=Math.PI,sides=[-1,1],V=T.Vector3,smooth=T.MathUtils.smoothstep
function local(g:T.BufferGeometry,p:T.Group){
  return g.translate(-p.position.x,-p.position.y,-p.position.z)
}
// Variable-radius sections for the independent engine trunks and radome.
// Uneven spacing reserves more facets for the shoulder of each highlight.
function barrel(rows:Station[],facets=32,squareIntake=false){
  const section=rows.map(([z,x,y,w,hi,lo],j)=>Array.from({length:facets+1},(_,i):Pt=>{
    const a=2*pi*i/facets,roundness=squareIntake?Math.min(1,.317+.298*j):1
    const s=Math.sign(Math.sin(a))*Math.pow(Math.abs(Math.sin(a)),roundness)
    const h=Math.sign(Math.cos(a))*Math.pow(Math.abs(Math.cos(a)),roundness)
    return [x-w*s,y+h*(h>0?hi:lo),z]
  }))
  return meshOf(section,undefined,j=>j>facets*.25&&j<facets*.75)
}

function pressureShell(w:Shop,m:Materials){
  const {add,box,rod,detail}=w
  const deck=[-.095,.08,.44,.78,1.097,1.112,1.163,1.224,1.302,1.345,1.375]
  const hull:Station[]=X01_Body.map(([z,r,bot,top],i)=>{
    const y=i===0?-.12:i===1?-.115:i===2?-.069:.028
    return [z,0,y,r,(deck[i]??top)-y,y-bot]
  })
  add(skin(hull),m.skin)
  // Lay the callsign on the same shoulder facet as the pressure shell.
  // It lives in a free corner of the main atlas and drops out at distance.
  for(const side of sides){
    const rows=hull.slice(6,8).map(([z,,y,w,h])=>[[.479,.816],[.627,.59]].map(
      ([f,r]):Pt=>[side*(w*f+.012),y+r*h+.013,z]))
    add(meshOf(rows,(i,j)=>callsignTag(side<0?i:1-i,j),()=>false),m.skin,detail)
  }
  rod(m.metal,[0,-.12,-22.13],[0,-.12,-21.881],.012,.095)
  // Single pilot up front, avionics filling the aft space.
  const canopy:Station[]=[
    [-15.412,0,1.018,.155,.023,.141],[-15.092,0,1.031,.418,.171,.229],[-14.366,0,1.084,.66,.55,.289],
    [-13.489,0,1.111,.765,.822,.295],[-12.693,0,1.117,.842,.97,.29],[-11.896,0,1.132,.89,1.025,.31],
    [-10.077,0,1.173,.937,1.105,.365],[-8.877,0,1.216,.922,1.062,.324],[-7.864,0,1.257,.848,.839,.304],
    [-6.949,0,1.303,.75,.634,.305],[-6.157,0,1.331,.637,.32,.312],[-5.407,0,1.351,.516,.097,.14]
  ]
  const arch=([z,,y,r,h]:Station,scale=1,offset=0)=>Array.from({length:31},(_,i):Pt=>{
    const a=pi*i/30
    return [Math.cos(a)*r*scale,y+Math.sin(a)*h*scale,z+offset]
  })
  add(meshOf(canopy.map(c=>arch(c))),m.glass)
  add(skin(canopy.map(([z,x,y,r])=>[z,x,y,r*1.097,.039,.293])),m.edge)
  for(const row of [canopy[3],canopy[6],canopy[9]]){
    add(meshOf([arch(row,1.016,-.051),arch(row,1.016,.051)]),m.charcoal)
    add(meshOf([arch(row,1.019,-.03),arch(row,1.019,-.008)]),m.chrome,detail)
  }
  add(skin([[-7.81,0,1.291,.75,.583,.226],[-6.882,0,1.322,.837,.631,.282],
    [-5.312,0,1.371,.617,.293,.204],[-3.971,0,1.289,.41,.092,.312]]),m.skin)
  for(const side of sides){
    for(let i=1;i<canopy.length;i++){
      const point=([z,,y,r]:Station):Pt=>[side*r*1.018,y+.044,z]
      rod(m.metal,point(canopy[i-1]),point(canopy[i]),.036)
    }
    rod(m.metal,[side*.72,.479,-17.34],[side*.906,.439,-17.879],.026,.013)
    for(let j=0;j<4;j++)box(m.chrome,[side*(.743+j*.022),.673+j*.034,-16.956+j*.255],[.109,.052,.169],[.077,side*.121,-side*.62],detail)
    // Forward chined shoulders taper into the fixed centre wing.
    const fairing:Station[]=[
      [-11.391,side*1.343,.159,.098,.132,.19],[-10.136,side*1.55,.16,.216,.27,.315],
      [-8.61,side*1.893,.27,.43,.515,.574],[-6.21,side*2.291,.281,.615,.751,.597],
      [-3.63,side*2.386,.334,.833,1.002,.766],[.892,side*2.382,.218,.691,1.115,.644]
    ]
    add(skin(fairing),m.skin)
    for(let i=0;i<6;i++){
      const u=i*.182
      box(m.pad,[side*(1.957+.195*u),.791+.088*u,-8.102+u],[.464,.071,.123],[-.128,side*.352,-.061*side],detail)
      box(m.metal,[side*(1.957+.195*u),.836+.088*u,-8.075+u],[.457,.023,.031],[-.128,side*.352,-.061*side],detail)
    }
  }
  cockpit(w,m)
}

function cockpit(w:Shop,m:Materials){
  const {add,box,rod,detail}=w
  const orb=(mat:T.Material,p:Pt,scale:Pt,n=12,s=8)=>{
    add(new T.SphereGeometry(1,n,s).scale(...scale).translate(...p),mat,detail)
  }
  const visor=new T.MeshStandardMaterial({color:0x35211b,roughness:.13,metalness:.83,envMapIntensity:1.45})
  const panelLight=new T.MeshStandardMaterial({color:0x0b303d,emissive:0x61b9bf,emissiveIntensity:.38})
  const backing:Station[]=[[-13.352,0,1.224,.568,.302,.142],[-12.72,0,1.244,.673,.284,.134],
    [-12.331,0,1.26,.633,.193,.108],[-12.101,0,1.254,.516,.098,.107]]
  add(skin(backing,true),m.pad,detail)
  box(m.dark,[0,1.254,-11.555],[1.089,.276,1.346],[0,0,0],detail)
  box(m.edge,[0,1.627,-11.068],[.831,.889,.382],[-.162,0,0],detail)
  box(m.pad,[0,1.878,-11.164],[.541,.431,.307],[-.13,0,0],detail)
  orb(m.charcoal,[0,1.484,-11.539],[.372,.341,.321])
  // A single muted grey helmet, brow seal, amber face shield and breather.
  orb(m.metal,[0,1.891,-11.637],[.229,.222,.251],20,12)
  orb(m.dark,[0,1.886,-11.744],[.223,.139,.19])
  orb(visor,[0,1.888,-11.789],[.214,.119,.163],20,10)
  orb(m.charcoal,[0,1.791,-11.849],[.125,.112,.119])
  rod(m.pad,[0,1.772,-11.924],[.122,1.579,-11.99],.047,.057)
  rod(m.edge,[.122,1.579,-11.99],[.341,1.417,-11.884],.061,.054)
  box(m.dark,[0,1.264,-12.37],[1.054,.401,.166],[-.252,0,0],detail)
  box(panelLight,[0,1.606,-12.684],[.335,.014,.214],[.107,0,0],detail)
  box(m.bronze,[0,1.751,-12.745],[.38,.27,.017],[.367,0,0],detail)
  for(const side of sides){
    rod(m.pad,[side*.197,1.845,-11.615],[side*.237,1.845,-11.615],.086,.08)
    rod(m.chrome,[side*.23,1.88,-11.68],[side*.242,1.88,-11.68],.014,.017)
    box(m.red,[side*.187,1.988,-11.644],[.022,.056,.125],[0,0,-side*.415],detail)
    rod(m.bronze,[side*.292,1.661,-11.439],[side*.12,1.366,-11.851],.058,.046)
    orb(m.charcoal,[side*.325,1.513,-11.616],[.139,.171,.201])
    rod(m.charcoal,[side*.334,1.526,-11.698],[side*.292,1.412,-12.178],.093,.079)
    rod(m.edge,[side*.423,1.341,-11.163],[side*.423,2.071,-10.978],.042,.043)
    box(m.metal,[side*.388,1.916,-11.075],[.124,.209,.24],[-.14,0,0],detail)
    rod(m.pad,[side*.191,1.61,-12.709],[side*.191,1.878,-12.635],.013)
    box(m.dark,[side*.543,1.274,-11.831],[.234,.208,1.887],[0,0,0],detail)
    box(m.metal,[side*.549,1.391,-11.841],[.167,.028,1.689],[0,0,0],detail)
    for(let j=0;j<7;j++){
      box(m.pad,[side*.542,1.417,-12.489+j*.151],[.142,.043,.1],[0,0,0],detail)
      box(j===4?m.red:panelLight,[side*.539,1.443,-12.511+j*.151],[.078,.018,.029],[0,0,0],detail)
    }
    // Aft equipment case, clamp bar and two conduits under the canopy.
    box(m.charcoal,[side*.341,1.53,-9.13],[.632,.618,1.667],[-.072,0,0],detail)
    for(let j=0;j<8;j++){
      const z=-9.78+j*.161
      box(m.edge,[side*.327,1.821+.009*j,z],[.521,.073,.103],[-.083,0,0],detail)
      box(m.metal,[side*.338,1.86+.009*j,z-.031],[.502,.024,.017],[0,0,0],detail)
    }
    rod(m.edge,[side*.543,1.52,-10.747],[side*.633,1.771,-9.78],.034,.04)
    rod(m.red,[side*.612,1.388,-10.294],[side*.618,1.677,-9.783],.034,.033)
    rod(m.chrome,[side*.573,1.886,-9.957],[side*.545,1.921,-8.385],.024)
    for(const z of [-9.672,-8.737]){
      box(m.pad,[side*.346,1.918,z],[.636,.042,.082],[0,0,0],detail)
      box(m.metal,[side*.586,1.67,z],[.186,.468,.101],[0,0,0],detail)
    }
    box(m.red,[side*.622,1.501,-9.177],[.117,.127,.445],[0,0,0],detail)
  }
}

function engines(root:T.Group,w:Shop,m:Materials){
  const {add,box,rod,group,detail}=w
  const nozzles:T.Group[]=[]
  for(const s of sides){
    const nacelle:Station[]=X01_Engine.map(([z,x,y,r,h,b])=>[z,s*x,y,r,h,b])
    const intake=barrel(nacelle.slice(0,-1),32,true)
    const pos=intake.attributes.position
    for(let j=0;j<pos.count;j++)if(pos.getZ(j)<-7)
      pos.setZ(j,pos.getZ(j)+.45*(Math.abs(pos.getX(j))-2.59)-.245*(pos.getY(j)+.605))
    intake.computeVertexNormals()
    add(intake,m.skin)
    // Oblique splitter lips, buried compressor vanes and a dark S-duct.
    const x=s*2.59
    box(m.dark,[x,-.619,-7.379],[1.711,1.283,.136],[.227,-s*.419,.011])
    box(m.metal,[x,.026,-7.614],[1.877,.087,.531],[.134,-s*.414,0])
    box(m.edge,[x,-1.251,-7.41],[1.887,.117,.51],[.19,-s*.414,0])
    for(const p of sides)box(m.edge,[x+s*p*.798,-.613,-7.381+p*.354],[.112,1.416,.61],[.232,-s*.42,-s*.077])
    for(let i=0;i<8;i++){
      const dx=.184*(i-3.5)
      box(m.pad,[x+s*dx,-.628,-7.454+.444*dx],[.043,.987,.136],[.223,-s*.405,-s*.11],detail)
    }
    // Twin dorsal bleed grilles and removable service panels.
    for(let j=0;j<11;j++){
      const z=8.376+j*.208,y=1.412-.015*j
      box(m.dark,[s*2.525,y,z],[1.046,.052,.148],[.251,0,0],detail)
      box(m.metal,[s*2.525,y+.052,z+.043],[1.007,.044,.083],[.314,0,0],detail)
    }
    for(const p of sides){
      rod(m.edge,[s*(2.563+.562*p),1.347,8.365],[s*(2.533+.562*p),1.186,10.671],.058,.069)
      rod(m.chrome,[s*(2.563+.562*p),1.406,8.376],[s*(2.543+.562*p),1.232,10.663],.016,.022)
    }
    const [nx,ny,nz]=X01_Nozzle,pivot=13.324,end=nz-pivot
    const nozzle=group([nx*s,ny,pivot])
    nozzles.push(nozzle)
    const band=(mat:T.Material,z:number,r:number,thick:number,p=nozzle)=>{
      const o:Pt=p===root?[nx*s,ny,pivot+z]:[0,0,z]
      add(new T.TorusGeometry(r,thick,6,36).translate(...o),mat,p)
    }
    for(const [d,r] of [[-1.09,1.243],[-.928,1.234],[-.412,1.222],[-.244,1.218]])band(m.metal,d,r,.048,root)
    add(new T.SphereGeometry(1.211,32,14).scale(1,1,.873).translate(s*nx,ny,pivot-.15),m.edge,root)
    function tube(mat:T.Material,z:number,len:number,r:number,r2=r){
      add(new T.CylinderGeometry(r2,r,len,36,1,true).rotateX(pi/2).translate(0,0,z+len*.5),mat,nozzle)
    }
    tube(m.pad,-.415,1.033,1.142,1.212)
    tube(m.dark,.606,1.729,1.188,.891)
    band(m.metal,.14,1.18,.058);band(m.chrome,.306,1.188,.034);band(m.metal,.539,1.217,.052)
    const delta=pi/9
    for(let i=0;i<18;i++){
      const a=i*delta
      const pt=(n:number,r:number,z:number):Pt=>[Math.cos(a+n*delta)*r,Math.sin(a+n*delta)*r,z]
      const petal=(mat:T.Material,...rows:[number,number,number][])=>{
        add(meshOf(rows.map(([z,r,b])=>[pt(-b,r,z),pt(0,r+.022,z),pt(b,r,z)])),mat,nozzle)
      }
      petal(i%2?m.metal:m.edge,[.326,1.168,.478],[.674,1.229,.48],[1.209,1.147,.48],[2.264,.96,.47],[end,.949,.298])
      petal(m.bronze,[1.353,1.139,.377],[1.576,1.109,.407],[1.768,1.094,.402])
      petal(m.pad,[1.768,1.094,.402],[2.227,.99,.387],[end,.961,.284])
      petal(m.metal,[1.803,1.095,.036],[2.211,1.005,.051])
      petal(m.metal,[end-.06,.973,.334],[end,.961,.301],[end,.88,.289],[1.73,.852,.446])
      petal(m.chrome,[.51,1.235,.164],[.848,1.244,.172],[1.281,1.174,.064])
      rod(m.pad,pt(0,1.202,.029),pt(0,1.264,.892),.061,.064,nozzle)
      rod(m.chrome,pt(0,1.255,.928),pt(0,1.153,1.499),.036,.028,nozzle)
    }
    add(new T.CircleGeometry(.91,36).translate(0,0,1.388),m.lit,nozzle)
    band(m.edge,1.546,.836,.033)
  }
  return nozzles
}


// Telescoping drive with a trunnion behind the pivot and an eccentric
// anchor on the rotary carriage. Neither endpoint crosses the wing slot.
function link(w:Shop,m:Materials,s:number){
  const {group,rod,sphere}=w
  const at:Pt=[s*4.586,.868,5.596],base=new V(...at)
  const outer=group(at),middle=group(at),inner=group(at)
  const up=new V(0,1,0),v=new V()
  rod(m.edge,[0,0,0],[0,1,0],.116,.116,outer)
  rod(m.chrome,[0,.902,0],[0,.987,0],.129,.129,outer)
  rod(m.metal,[0,.038,0],[0,.183,0],.14,.148,outer)
  rod(m.metal,[0,0,0],[0,1,0],.093,.093,middle)
  rod(m.edge,[0,.874,0],[0,1,0],.104,.104,middle)
  rod(m.chrome,[0,0,0],[0,1,0],.079,.078,inner)
  sphere(m.pad,at,[.236,.143,.262])
  return (u:number)=>{
    const end=x01Point(u,s,6.531,.84,3.236)
    v.set(...end).sub(base)
    const len=v.length()
    v.normalize()
    outer.quaternion.setFromUnitVectors(up,v)
    inner.quaternion.copy(outer.quaternion)
    // Three rigid, overlapping sections. Each section retains its measured
    // length while its neighbours slide into the bushing at either end.
    middle.quaternion.copy(outer.quaternion)
    const length=1.58,stroke=Math.max(0,len-length)
    outer.scale.y=middle.scale.y=inner.scale.y=length
    middle.position.copy(base).addScaledVector(v,stroke*.5)
    inner.position.copy(base).addScaledVector(v,stroke)
  }
}

function controls(w:Shop,m:Materials,heat:T.Material,mats:T.Material[]){
  const {add,box,rod,group,sphere,detail}=w
  const flaps:T.Group[]=[],brakes:T.Group[]=[],hinges:T.Group[]=[],fins:T.Group[]=[],jacks:ReturnType<typeof link>[]=[]
  const axes:T.Vector3[]=[]
  for(const s of sides){
    const [X,Y,Z]=X01_Pivot
    const joint=group([X*s,Y,Z]);hinges.push(joint)
    // Root glove is fixed. The core spar passes beneath a bearing cap.
    add(foil(X01_Glove,s,0,1),m.skin)
    add(finEnd(X01_Glove.at(-1)!,s,0,1),m.edge)
    add(local(foil(X01_Wing,s,0,.765),joint),m.skin,joint)
    add(local(foil(X01_Wing.slice(0,2),s,.767,1),joint),m.skin,joint)
    add(local(foil(X01_Wing.slice(5),s,.767,1),joint),m.skin,joint)
    add(local(finEnd(X01_Wing.at(-1)!,s,0,1),joint),m.metal,joint)
    const pin=([x,l,t,h]:XFSection):Pt=>[s*x,h,l+.768*(t-l)]
    const hinge=pin(X01_Wing[1])
    axes.push(new V(...pin(X01_Wing[5])).sub(new V(...hinge)).normalize().multiplyScalar(s))
    const rudder=group(hinge);flaps.push(rudder)
    add(local(foil(X01_Wing.slice(1,6),s,.771,1),rudder),m.skin,rudder)
    rudder.position.sub(joint.position)
    joint.add(rudder)
    // Pivot cylinder moves with the wing. Recessed race, pin, retaining
    // plates and static shroud remain on the fixed portion of the glove.
    const disk=(mat:T.Material,y:number,r:number,h:number,p=detail)=>{
      const co:Pt=p===joint?[0,y-Y,0]:[X*s,y,Z]
      add(new T.CylinderGeometry(r,r*1.02,h,36).translate(...co),mat,p)
    }
    disk(m.edge,.581,1.279,.202,joint)
    disk(m.pad,.671,1.223,.136)
    disk(m.metal,.74,.936,.077,joint)
    disk(m.edge,.764,.711,.086,joint)
    disk(m.charcoal,.839,.499,.133)
    disk(m.metal,.918,.244,.042)
    for(let i=0;i<24;i++){
      const a=i*pi/12,c=Math.cos(a),sn=Math.sin(a)
      box(i%3===0?m.chrome:m.metal,[s*X+1.103*c,.757,Z+1.103*sn],[.171,.042,.049],[0,-a,0],detail)
      if(i%2===0)rod(m.chrome,[s*X+.62*c,.789,Z+.62*sn],[s*X+.62*c,.842,Z+.62*sn],.04)
    }
    const cover:Station[]=[
      [-2.921,4.325*s,.355,.142,.052,.109],[-1.16,s*4.747,.433,.814,.276,.734],
      [.67,s*5.043,.511,1.177,.397,.478],[1.874,s*5.055,.673,.929,.238,.354],[2.449,s*4.818,.634,.227,.121,.313]
    ]
    add(skin(cover),m.skin)
    sphere(m.metal,[1.351*s,.706,.806],[.205,.149,.222],joint)
    rod(m.edge,[1.351*s,.733,.806],[1.351*s,.086,.806],.139,.21,joint)
    jacks.push(link(w,m,s))
    // Blunt V-fin carrier and the separate lower stabilator never occupy
    // the same sweep plane as the main wing, even in the parked state.
    const fin=group([X01_Fin[0][0]*s,X01_Fin[0][3],0]);fins.push(fin)
    add(local(foil(X01_Fin,s,0,1,true),fin),s<0?mats[0]:mats[1],fin)
    add(local(finEnd(X01_Fin.at(-1)!,s,0,1,true),fin),m.metal,fin)
    const support:Station[]=[
      [4.91,3.514*s,.311,.14,.274,.412],[6.845,3.596*s,.291,.523,.517,.689],
      [9.66,3.65*s,.253,.482,.598,.871],[11.612,3.776*s,.232,.411,.543,.883],
      [13.554,3.931*s,.101,.284,.309,.635],[14.679,3.948*s,.073,.139,.148,.292]]
    add(skin(support,true),m.skin)
    for(const k of [7.241,10.454,12.578]){
      rod(m.metal,[3.729*s,.714,k],[3.729*s,.714,k+.451],.196,.185)
      rod(heat,[3.729*s,.714,k+.12],[3.729*s,.714,k+.271],.201,.201)
    }
    box(m.dark,[s*4.065,-.341,10.713],[.142,.546,.847],[0,.109*s,-.083*s],detail)
    for(let j=0;j<4;j++)for(let n=0;n<2;n++)box(m.metal,[s*4.145,-.464+.226*n,10.44+.18*j],[.071,.112,.128],[0,.109*s,-.083*s],detail)
    const stab=group([3.87*s,-.332,12.311]);flaps.push(stab)
    add(local(foil(X01_Tail,s,0,1),stab),m.skin,stab)
    add(local(finEnd(X01_Tail.at(-1)!,s,0,1),stab),m.metal,stab)
    // Continuous hinge pins along the articulated radiator leaves.
    const brake=group([.51*s,1.101,4.961]);brakes.push(brake)
    const plate:XFSection[]=[[.092,4.963,9.778,1.154,.068],[.636,5.308,9.183,1.148,.067],[1.278,6.428,8.313,1.008,.051]]
    const blade=local(foil(plate,s,0,1),brake)
    add(blade,m.edge,brake);add(blade.clone().translate(0,.047,0),m.skin,brake)
    for(let j=0;j<11;j++){
      const z=6.273+.241*j
      box(m.edge,[s*.517,1.052-(z-6)*.046,z],[.808,.092,.146],[.257,0,-.161*s],detail)
      box(heat,[s*.528,1.08-(z-6)*.046,z-.063],[.711,.046,.087],[.191,0,-.132*s],detail)
    }
  }
  function articulate(a:RaidPlane,u:number){
    const angle=x01Sweep(u),split=x01Split(u)
    for(let i=0;i<2;i++){
      const s=sides[i]
      hinges[i].rotation.y=-s*angle
      const elevon=flaps[i*2]
      elevon.quaternion.setFromAxisAngle(axes[i],elevon.rotation.x)
      fins[i].rotation.z=-s*split*.747
      jacks[i](u)
      const charging=a.arsenal?.kind==='lance'?a.arsenal:null
      const cooling=smooth(a.vent??0,0,28)*(charging?smooth(charging.age-charging.charge,0,13):1)
      brakes[i].rotation.x=-(.147*split+.084*smooth(u,.19,.55)+.261*(a.vectorBurn??0)+.126*Math.max(0,-a.throttle)+.396*cooling)
    }
  }
  return {flaps,brakes,articulate}
}

// Weapons stay on the non-rotating shoulder and ventral spine. The
// shutters swing away from the shot axis before the charge completes.
function magazines(root:T.Group,w:Shop,m:Materials,heat:T.Material){
  const {add,box,rod,group,detail}=w
  const rails:T.Group[]=[],doors:T.Group[]=[],covers:T.Group[]=[]
  const charge=new T.MeshStandardMaterial({color:0x363136,metalness:.73,roughness:.51,emissive:0xc62d0b})
  const [x,y,z]=X01_Muzzle
  for(const s of sides){
    const blister:Station[]=[
      [z+.101,s*x,y,.294,.294,.294],[z+.637,s*x,y,.379,.388,.347],
      [-7.639,2.229*s,-.274,.439,.402,.532],[-5.376,2.477*s,-.14,.528,.544,.632]
    ]
    add(barrel(blister,20),m.skin)
    rod(m.metal,[s*x,y,z+.203],[s*x,y,z+.303],.351,.353,root)
    rod(m.pad,[s*x,y,z+.007],[s*x,y,z+.307],.278,.352,root)
    if(s<0){
      // Port cheek houses a smaller optical ranging window.
      rod(m.metal,[s*x,y,z-.031],[s*x,y,z+.209],.232,.314,root)
      rod(m.dark,[s*x,y,z-.037],[s*x,y,z+.127],.191,.191,root)
      box(m.chrome,[s*x+.08,y+.046,z-.042],[.088,.037,.012],[0,0,.534],detail)
    }
    const door=group([1.56*s,-1.671,X01_Special[0][2]]);doors.push(door)
    box(m.charcoal,[-.776*s,0,0],[1.527,.091,5.068],[0,0,0],door)
    box(m.edge,[-.756*s,.071,0],[1.468,.063,4.922],[0,0,0],door)
    for(let j=-2;j<=2;j++)box(m.metal,[-.729*s,.128,j*.984],[1.378,.087,.132],[0,0,0],door)
    const rail=group(X01_Special[s<0?0:1]);rails.push(rail)
    box(m.edge,[0,.402,0],[.196,.481,3.363],[0,0,0],rail)
    box(m.metal,[0,.163,0],[.276,.086,2.953],[0,0,0],rail)
    // A pair of ceramic cheek covers peel apart about the rail axis.
    const cover=group([x+s*.26,y,z+.119]);covers.push(cover)
    box(m.edge,[-s*.097,.014,-.141],[.159,.413,.073],[0,.139*s,0],cover)
    box(m.metal,[s*.071,.058,.256],[.084,.333,.646],[.144,.172*s,0],cover)
  }
  rod(m.dark,X01_Muzzle,[x,y,z+.029],.231,.231,root)
  for(const s of sides){
    rod(charge,[x+s*.116,y,z-.026],[x+s*.116,y,z+.047],.047,.061,root)
    rod(m.metal,[x,y+s*.105,z-.038],[x,y+s*.105,z+.093],.048,.071,root)
    for(let j=0;j<8;j++)box(heat,[x+s*.353,y+.027,z+.467+j*.162],[.07,.232,.087],[.32,0,0],detail)
  }
  const pods=X01_Salvo.map(([x,y,z],i)=>{
    const s=Math.sign(x)
    const shell:Station[]=[
      [z+.073,x,y,.222,.234,.366],[z+.772,x,y+.035,.249,.264,.406],
      [z+2.267,x,y+.106,.254,.237,.431],[z+3.873,x,.524,.202,.113,.266]
    ]
    add(skin(shell,true),m.edge)
    rod(m.metal,[x,y,z+.033],[x,y,z+.289],.223,.231,root)
    rod(m.dark,[x,y,z+.002],[x,y,z+.065],.199,.207,root)
    const lid=group([x,y+.23,z-.042])
    box(m.charcoal,[0,-.221,0],[.466,.461,.065],[0,0,0],lid)
    box(m.metal,[0,-.369,-.036],[.386,.027,.016],[0,0,0],lid)
    const nose=group([x,y,z])
    rod(m.white,[0,0,-.121],[0,0,.058],.016,.154,nose)
    rod(m.edge,[0,0,-.132],[0,0,-.051],.011,.089,nose)
    for(let j=0;j<5;j++)box(m.metal,[x,y+.302,z+.691+j*.248],[.418,.045,.059],[-.096,0,0],detail)
    box(m.red,[x+s*.141,y+.349,z+1.944],[.067,.041,.318],[-.041,0,0],detail)
    return {nose,lid,i}
  })
  for(const [x,y,z] of X01_Racks.slice(4)){
    box(m.edge,[x,(y+.319)/2,z],[.131,Math.abs(y)+.093,2.064],[.03,0,0])
    box(m.metal,[x,y+.207,z],[.174,.117,2.31])
  }
  // A cassette rides on four short parallelogram links. The fifth tube
  // shares the centre station instead of using an occupied missile pylon.
  const tray=group([0,0,0])
  box(m.edge,[0,-1.932,-3.278],[2.369,.163,2.421],[0,0,0],tray)
  for(const [x,y,z] of X01_Fence){
    rod(m.metal,[x,y,z+.032],[x,y,z+.437],.204,.21,tray)
    rod(m.edge,[x,y,z+.431],[x,y,z+2.379],.207,.226,tray)
    rod(m.dark,[x,y,z],[x,y,z+.043],.164,.186,tray)
    for(const dz of [.55,1.723])rod(m.metal,[x,y,z+dz],[x,y,z+dz+.124],.227,.227,tray)
  }
  for(const s of sides)for(const z of [-3.986,-2.464])
    rod(m.chrome,[s*.931,-1.936,z],[s*.931,-1.15,z+.19],.059,.059,tray)
  function operate(a:RaidPlane,split:number){
    const atk=a.arsenal
    const k=atk?smooth(atk.age,0,atk.charge)*smooth(atk.duration+atk.charge-atk.age,0,7):0
    const rail=atk?.kind==='lance'?k:0,launch=atk?.kind==='salvo'?k:0
    const fence=atk?.kind==='fence'?k:0
    const deployment=smooth(fence,.29,.742)
    tray.position.y=(1-deployment)*.931
    tray.visible=deployment>.01
    if(fence>0)for(let j=0;j<2;j++){
      doors[j].rotation.z=sides[j]*1.41*smooth(fence,0,.294)
      rails[j].visible=false
    }
    charge.emissiveIntensity=.015+rail*2.7
    covers.forEach((cover,i)=>{cover.rotation.y=-sides[i]*(.607*split+.689*rail)})
    for(const {nose,lid,i} of pods){
      const open=Math.max(.43*split,smooth(launch,.031+i*.034,.548+i*.05))
      lid.rotation.x=1.79*open
      nose.visible=open>.78&&i>=(atk?.fired??0)
    }
  }
  return {doors,rails,operate}
}

// Side-hinged titanium relief doors. The upper edge of the static vane
// bank is sloped, so the hinge and its two stops follow the nacelle taper.
// Each door moves as one rigid part, including its ribs and retaining lip.
function heatDoors(w:Shop,m:Materials){
  const {box,group,rod,detail}=w
  const core=new T.MeshStandardMaterial({color:0x292121,roughness:.49,metalness:.63,emissive:0xf45013})
  const doors=sides.map(s=>{
    const hinge=group([s*3.096,1.509,8.305])
    const panel=group([0,0,0])
    hinge.rotation.x=.073
    hinge.add(panel)
    // Overlapping reinforcing strips are batched with the corresponding
    // ribs, including in the wreck cut at the moment of breakup.
    box(m.edge,[-s*.581,.065,1.185],[1.157,.072,2.379],[0,0,0],panel)
    box(m.metal,[-s*.569,.109,.058],[1.031,.026,.09],[0,0,0],panel)
    box(m.metal,[-s*1.144,.042,1.187],[.033,.09,2.368],[0,0,0],panel)
    for(let i=0;i<11;i++){
      const z=.089+i*.209
      box(core,[s*2.531,1.456-.015*i,8.345+z],[.929,.058,.103],[.169,0,0])
      box(m.metal,[-s*.594,.104,z+.103],[.867,.029,.063],[-.184,0,0],panel)
      box(m.metal,[-s*.56,.023,z],[1.049,.029,.031],[.116,0,0],panel)
    }
    for(let i=0;i<5;i++){
      const z=8.364+.47*i,h=1.509-.034*i
      rod(m.chrome,[s*3.096,h,z],[s*3.096,h-.023,z+.323],.047,.047,detail)
      rod(m.pad,[s*3.096,h+.003,z-.048],[s*3.096,h,z],.073,.073,detail)
    }
    return panel
  })
  return (open:number)=>{
    for(let i=0;i<2;i++)doors[i].rotation.z=-sides[i]*1.217*open
    core.emissiveIntensity=4.17*open
  }
}

export function buildRelic(root:T.Group,m:Materials,fins:T.Material[],r7=false){
  const w=workshop(root,m,relicUV)
  const heat=new T.MeshStandardMaterial({color:0x3f3c43,roughness:.487,metalness:.683,emissive:0xb5250a})
  pressureShell(w,m)
  const nozzles=engines(root,w,m)
  const radiators=r7?heatDoors(w,m):undefined
  const {brakes,flaps,articulate}=controls(w,m,heat,fins)
  const {doors,rails,operate}=magazines(root,w,m,heat)
  function animate(a:RaidPlane,_t:number){
    const u=a.sweep??0,split=x01Split(u)
    articulate(a,u)
    operate(a,split)
    radiators?.(radiatorTravel(a))
    heat.emissiveIntensity=.018+split*(.617+.517*(a.vectorBurn??0)+.277*a.surge)+Math.min(1,(a.vent??0)/49)*1.67
  }
  return {detail:w.detail,meshes:w.build(),animate,brakes,nozzles,rails,doors,flaps}
}
