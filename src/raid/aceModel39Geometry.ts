import * as T from 'three'
import type {RaidPlane} from './types.ts'
import type {XFPoint as Pt,XFSection} from './aceModelLayout.ts'
import {foil,skin,meshOf,finEnd,workshop,type Station,type Materials} from './aceModelGeometry.ts'
import {obsidianUV} from './aceModel39Panels.ts'
import {atStation} from './aceModelPanels.ts'
import {
  X39_Body,X39_Wing,X39_Tail,X39_Fin,X39_Canard,X39_Nozzle,X39_Laser,X39_Muzzle,X39_Salvo,X39_Special,X39_Racks
} from './aceModel39Layout.ts'

const pi=Math.PI
const amber=()=>new T.MeshStandardMaterial({color:0xff8324,roughness:.24,emissive:0xff3605,emissiveIntensity:.65})
const halves=[-1,1]
type Shop=ReturnType<typeof workshop>

// Round, overlapping variable-area petals. The entire assembly from the
// spherical bearing to the afterburner aperture is one vectoring joint.
function turbines(root:T.Group,w:Shop,m:Materials,veins:T.Material){
  const {add,group,rod,detail}=w
  const [nx,ny,nz]=X39_Nozzle
  return halves.map(side=>{
    const pivot=9.03,x=side*nx,end=nz-pivot
    const joint=group([x,ny,pivot])
    const ring=(mat:T.Material,z:number,r:number,tube:number,owner=joint)=>{
      const pos:Pt=owner===joint?[0,0,z]:[x,ny,z+pivot]
      add(new T.TorusGeometry(r,tube,6,40).translate(...pos),mat,owner)
    }
    const barrel=(mat:T.Material,z:number,len:number,r1:number,r2=r1)=>{
      add(new T.CylinderGeometry(r2,r1,len,40,1,true).rotateX(pi/2).translate(0,0,z+len/2),mat,joint)
    }
    ring(m.edge,-.29,1.275,.102,root)
    ring(m.bronze,-.21,1.247,.068,root)
    add(new T.SphereGeometry(1.309,32,16).scale(1,.995,.82).translate(x,ny,pivot-.13),m.pad,root)
    barrel(m.metal,-.33,1.19,1.338,1.28)
    ring(m.bronze,.28,1.33,.071);ring(m.chrome,.41,1.313,.042)
    barrel(m.pad,.71,1.5,1.265,1.098)
    barrel(m.dark,1.34,1.008,1.069,1.017)
    ring(veins,.58,1.31,.065);ring(m.metal,.695,1.307,.047)
    const radial=(d:number,r:number,z:number):Pt=>[Math.cos(d)*r,Math.sin(d)*r,z]
    const n=20,angle=2*pi/n
    for(let j=0;j<n;j++){
      const d=angle*j
      function vane(mat:T.Material,...profile:[number,number,number][]){
        const band=profile.map(([z,r,arc])=>[radial(d-arc*angle,r,z),radial(d,r,z),radial(d+arc*angle,r,z)])
        add(meshOf(band),mat,joint)
      }
      vane(j%2===0?m.edge:m.metal,[.66,1.337,.48],[.89,1.36,.48],[1.84,1.184,.49],[2.14,1.137,.35])
      vane(m.bronze,[.77,1.356,.39],[.928,1.36,.39],[1.56,1.257,.07])
      vane(m.pad,[1.71,1.218,.46],[2.21,1.13,.47],[end,1.094,.38])
      vane(m.chrome,[end-.083,1.123,.425],[end,1.099,.39],[end,1.018,.36])
      vane(m.edge,[end,1.018,.36],[1.78,1.005,.49],[1.32,1.01,.49])
      if(j%2===0){
        rod(m.chrome,radial(d,1.397,.68),radial(d,1.334,1.29),.041,.048,joint)
        rod(m.pad,radial(d,1.32,-.23),radial(d,1.382,.22),.059,.089,joint)
      }
      const pt:Pt=[x+Math.cos(d)*1.33,ny+Math.sin(d)*1.33,pivot-.49]
      if(pt[1]>.28)rod(m.metal,pt,[pt[0],pt[1]+.08,pivot-1.11],.036,.09,detail)
    }
    add(new T.CircleGeometry(1.029,40).translate(0,0,1.367),m.lit,joint)
    ring(veins,1.51,.958,.046);ring(veins,2.038,1.021,.023)
    return joint
  })
}

// Shuttered optical director on the spine, a right cheek cannon and three
// staggered lid pairs on each shoulder. The lit fronts are fixed in model
// space, so the simulator can project these sockets without a renderer.
function weapons(root:T.Group,w:Shop,m:Materials){
  const {add,box,rod,group,detail}=w
  const glass=amber(),coil=amber(),motor=amber()
  const [gx,gy,gz]=X39_Muzzle
  add(skin([[gz+.21,gx,gy,.31,.28,.28],[-7.27,gx+.08,gy,.46,.48,.41],
    [-5.81,2.12,.19,.49,.55,.41],[-4.26,2.39,.34,.18,.52,.11]],true),m.edge)
  rod(m.bronze,[gx,gy,gz+.14],[gx,gy,gz+.39],.314,.333,root)
  rod(m.dark,X39_Muzzle,[gx,gy,gz+.15],.267,.29,root)
  rod(coil,[gx,gy,gz-.006],X39_Muzzle,.14,.14,root)
  const rotor=group(X39_Muzzle)
  for(let i=0;i<7;i++){
    const a=2*pi*i/7,x=.194*Math.cos(a),y=.194*Math.sin(a)
    rod(m.metal,[x,y,-.03],[x,y,.41],.063,.076,rotor)
    rod(m.dark,[x,y,-.036],[x,y,-.016],.048,.048,rotor)
  }
  for(let i=0;i<6;i++)box(coil,[gx+.372+i*.022,gy+.16,gz+.57+i*.178],[.067,.33,.08],[.27,0,-.31],detail)
  const [lx,ly,lz]=X39_Laser
  add(skin([[lz-.33,0,1.45,.21,.15,.33],[lz+.3,0,1.51,.88,1.03,.42],
    [-1.32,0,1.49,1.06,1.69,.3],[-.25,0,1.54,1.09,1.47,.2],[1.06,0,1.57,.84,.97,.32],[2.54,0,1.46,.58,.17,.36]],true),m.skin)
  rod(m.edge,[lx,ly,lz+.12],[0,ly,-1.06],.61,.716,root)
  rod(m.bronze,[lx,ly,lz+.04],[0,ly,lz+.22],.64,.646,root)
  rod(m.dark,[lx,ly,lz+.016],[lx,ly,lz+.085],.573,.59,root)
  rod(glass,X39_Laser,[lx,ly,lz+.054],.449,.464,root)
  for(const [r,width,mat] of [[.518,.034,m.chrome],[.319,.018,m.bronze],[.23,.021,glass]] as const)
    add(new T.TorusGeometry(r,width,6,28).translate(lx,ly,lz-.006),mat,detail)
  const shields=halves.map(side=>{
    const hatch=group([side*.592,ly,lz-.114])
    box(m.edge,[-.28*side,0,0],[.56,1.016,.127],[0,0,0],hatch)
    box(m.bronze,[-.51*side,0,-.065],[.087,.94,.043],[0,0,0],hatch)
    for(const s of halves)box(m.metal,[-.302*side,.41*s,-.095],[.451,.079,.08],[0,0,side*s*.23],hatch)
    for(let i=0;i<8;i++){
      const z=lz+.34+i*.226
      box(m.charcoal,[side*.687,ly-.02,z],[.16,1.01,.159],[.02,0,-side*.12],detail)
      box(glass,[side*.778,ly+.16,z],[.041,.49,.059],[.02,0,-side*.12],detail)
      box(m.bronze,[side*.678,ly+.459,z],[.16,.079,.14],[.02,0,-side*.12],detail)
    }
    rod(m.chrome,[side*.563,ly+.452,lz+.22],[side*.551,ly+.452,-1.07],.045)
    return hatch
  })
  for(let j=0;j<6;j++)box(m.metal,[0,3.58,lz+.55+j*.269],[.95,.08,.177],[0,0,0],detail)
  const pods=X39_Salvo.map(([x,y,z],j)=>{
    const side=Math.sign(x)
    const layer:Station[]=[[z+.13,x,y,.307,.351,.55],[z+1.05,x,y,.329,.454,.72],
      [z+2.85,x,y-.053,.318,.38,.73],[z+3.69,x,.734,.25,.13,.267],
      [z+4.64,x,.404,.105,.05,.084]]
    add(skin(layer,true),m.charcoal)
    rod(m.bronze,[x,y,z+.03],[x,y,z+.42],.314,.313,root)
    rod(m.dark,[x,y,z-.001],[x,y,z+.061],.259,.26,root)
    const shutter=group([x,y+.305,z-.061])
    box(m.edge,[0,-.341,0],[.598,.659,.107],[0,0,0],shutter)
    box(m.bronze,[0,-.457,-.059],[.559,.079,.035],[0,0,0],shutter)
    box(m.red,[0,-.544,-.059],[.551,.072,.03],[0,0,0],shutter)
    const payload=group([x,y,z])
    rod(m.white,[0,0,0],[0,0,.144],.048,.19,payload)
    rod(motor,[0,0,.055],[0,0,.108],.126,.174,payload)
    for(let k=0;k<7;k++)box(k===0||k===6?m.bronze:m.edge,[x,y+.405,z+.6+.289*k],[.56,.117,.214],[.018,0,0],detail)
    box(motor,[x,y+.473,z+1.32],[.057,.026,1.71],[.018,0,0],detail)
    box(m.red,[x+side*.183,y+.404,z+2.16],[.109,.036,.79],[.094,0,0],detail)
    return {payload,shutter,index:j}
  })
  return (a:RaidPlane,t:number)=>{
    const atk=a.arsenal
    const stage=a.stage??1
    const f=atk?T.MathUtils.clamp(atk.age/Math.max(1,atk.charge),0,1):0
    const close=atk?T.MathUtils.smoothstep(atk.charge+atk.duration-atk.age,0,8):0
    const sun=atk?.kind==='sun'?f:0,lance=atk?.kind==='lance'?f:0,ripple=atk?.kind==='salvo'?f:0
    glass.emissiveIntensity=.21+sun*sun*5
    coil.emissiveIntensity=.36+lance*6
    motor.emissiveIntensity=.25+stage*.134+ripple*3
    rotor.rotation.z=atk?.kind==='lance'?atk.age*f*.32:t*.32
    shields.forEach((h,i)=>{h.rotation.y=(i?1:-1)*-1.78*T.MathUtils.smoothstep(sun,.07,.67)*close})
    for(const {payload,shutter,index} of pods){
      const opened=T.MathUtils.smoothstep(ripple,.05+index*.04,.54+index*.04)*close
      shutter.rotation.x=opened*1.87
      payload.visible=opened>.22&&index>=(atk?.fired??0)
      payload.position.z=X39_Salvo[index][2]-.08*opened
    }
  }
}



export function buildObsidian(root:T.Group,m:Materials,fins:T.Material[]){
  const w=workshop(root,m,obsidianUV)
  const {add,group,box,rod,sphere,detail}=w
  const veins=amber(),nozzles=turbines(root,w,m,veins)
  const arm=weapons(root,w,m)
  const flaps:T.Group[]=[],brakes:T.Group[]=[],doors:T.Group[]=[],rails:T.Group[]=[],foreplanes:T.Group[]=[]
  const axes:T.Vector3[]=[]
  // Pressure hull drawn through the separate XF-39 stations. Inboard engine
  // ducts and the tapering centre-tail replace the final hull sections.
  const top=[.03,.203,.526,.848,.958,1.078,1.18,1.32,1.58,1.63,1.53,1.58,1.41,1.24,.76]
  const hull:Station[]=X39_Body.slice(0,-1).map(([z,r,y],j)=>{
    const base=j===0?-.15:j===1?-.13:j===2?-.056:0
    return [z,0,base,j===13?2.31:j===14?.574:r,top[j],base-y]
  })
  hull.push([10.42,0,.097,.32,.235,.614],[10.92,0,.121,.188,.087,.24])
  add(skin(hull.slice(0,3)),m.pad);add(skin(hull.slice(2)),m.skin)
  rod(m.bronze,[0,-.065,-13.39],[0,-.057,-13.2],.423,.445,detail)
  rod(m.chrome,[0,-.16,-16.32],[0,-.131,-15.27],.024,.084,detail)
  const canopy:Station[]=[
    [-10.62,0,.98,.122,.071,.08],[-10.01,0,1.04,.51,.37,.245],[-9.14,0,1.08,.754,.79,.39],
    [-8.08,0,1.143,.897,1.127,.338],[-7.37,0,1.21,.91,1.126,.3],[-6.45,0,1.298,.802,.922,.39],
    [-5.63,0,1.414,.676,.607,.376],[-4.54,0,1.51,.37,.109,.19]
  ]
  const bow=([z,,y,r,h]:Station,scale=1,offset=0)=>Array.from({length:27},(_,i):Pt=>{
    const a=pi*i/26
    return [Math.cos(a)*r*scale,y+Math.sin(a)*h*scale,z+offset]
  })
  add(meshOf(canopy.map(c=>bow(c))),m.glass)
  add(skin(canopy.map(([z,x,y,r])=>[z,x,y,r*1.04,.064,.32])),m.edge)
  for(const row of [canopy[2],canopy[5]])add(meshOf([bow(row,1.024,-.046),bow(row,1.024,.046)]),m.pad,detail)
  for(const k of halves)for(let i=1;i<canopy.length;i++){
    const end=([z,,y,r]:Station):Pt=>[k*r,y+.048,z]
    rod(m.bronze,end(canopy[i-1]),end(canopy[i]),.037)
  }
  box(m.dark,[0,1.359,-7.91],[.888,.484,1.647],[-.1,0,0],detail)
  box(m.pad,[0,1.633,-7.26],[.741,.86,.48],[-.23,0,0],detail)
  sphere(m.edge,[0,1.51,-7.862],[.383,.357,.374])
  sphere(m.white,[0,1.908,-7.99],[.254,.251,.269])
  sphere(m.dark,[0,1.939,-8.14],[.263,.134,.168])
  rod(m.charcoal,[0,1.83,-8.23],[.18,1.457,-8.18],.064,.061)
  box(m.pad,[0,1.298,-8.91],[1.071,.35,.545],[.27,0,0],detail)
  box(m.chrome,[0,1.56,-8.85],[.553,.26,.03],[.32,0,0],detail)
  for(const side of halves){
    const x=side*X39_Nozzle[0]
    // The faceted nacelle has a recessed rectangular throat and a separate
    // serrated upper cowl. The rear section wraps a spherical swivel.
    const mouth=side*2.316
    const duct:Station[]=[
      [-6.07,mouth,-.76,1.001,.766,.789],[-5.25,mouth,-.58,1.15,.948,1.038],
      [-3.17,side*2.375,-.28,1.298,1.31,1.444],[-.65,side*2.316,-.17,1.477,1.407,1.661],
      [2.76,x,-.11,1.733,1.567,1.668],[5.2,x,-.083,1.611,1.463,1.61],
      [7.548,x,-.079,1.486,1.358,1.412],[8.79,x,-.077,1.288,1.258,1.315]
    ]
    const casing=skin(duct,true),pos=casing.attributes.position
    for(let j=0;j<pos.count;j++)if(pos.getZ(j)<-5.91)pos.setZ(j,pos.getZ(j)-.24*pos.getY(j)+.39*(Math.abs(pos.getX(j))-2.32))
    casing.computeVertexNormals();add(casing,m.skin)
    box(m.dark,[mouth,-.709,-6.044],[2.113,1.516,.192],[.23,-side*.373,0])
    box(m.metal,[mouth,-1.489,-5.94],[2.27,.166,.805],[.121,-side*.381,0])
    box(m.bronze,[mouth,-.032,-6.116],[2.21,.114,.435],[.03,-side*.373,0])
    for(const k of halves)box(m.edge,[mouth+side*k,-.771,-5.815+k*.398],[.11,1.621,.875],[.234,-side*.363,-side*.096])
    for(let j=0;j<7;j++){
      const u=(j-3)*.228
      box(m.pad,[mouth+side*u,-.759,-6.16+.392*u],[.041,1.16,.154],[.22,-side*.312,side*.072],detail)
    }
    // Shoulder intake slats and high-temperature engine service cover.
    for(let j=0;j<12;j++){
      const z=3.87+j*.277
      box(m.edge,[side*2.31,1.433-.088*j/4,z],[1.15,.124,.184],[.35,.067*side,-.028*side],detail)
      box(j<10?veins:m.bronze,[side*2.31,1.446-.088*j/4,z-.087],[1.03,.071,.055],[.293,.067*side,-.028*side],detail)
    }
    for(const k of halves){
      rod(m.metal,[x+k*.63,1.376,3.86],[x+k*.63,1.176,7.76],.102,.147)
      rod(m.bronze,[x+k*.63,1.471,4],[x+k*.63,1.324,7.46],.027,.049)
    }
    // Each control pivots about its actual hinge line. In particular the
    // aileron hinge points forward and out, not along the fuselage X axis.
    const local=(g:T.BufferGeometry,p:T.Group)=>g.translate(-p.position.x,-p.position.y,-p.position.z)
    const fore=group([side*1.975,.418,-6.65]);foreplanes.push(fore)
    add(local(foil(X39_Canard,side,0,1),fore),m.skin,fore)
    add(local(finEnd(X39_Canard.at(-1)!,side,0,1),fore),m.bronze,fore)
    add(foil(X39_Wing,side,0,.817),m.skin)
    add(finEnd(X39_Wing.at(-1)!,side,0,1),m.bronze)
    const [inner,outer]=[6.34,10.31].map(x=>atStation(X39_Wing,x))
    const hinge=(s:XFSection)=>new T.Vector3(side*s[0],s[3],s[1]+.82*(s[2]-s[1]))
    const anchor=hinge(inner),aileron=group(anchor.toArray())
    axes.push(hinge(outer).sub(anchor).normalize().multiplyScalar(side))
    flaps.push(aileron)
    add(foil(X39_Wing.slice(0,3),side,.82,1),m.skin)
    add(local(foil(X39_Wing.slice(2,5),side,.82,1),aileron),m.skin,aileron)
    add(foil(X39_Wing.slice(4),side,.82,1),m.skin)
    rod(m.bronze,[side*11.946,.621,-6.267],[side*11.946,.62,-4.381],.058,.094,root)
    box(veins,[side*11.964,.619,-5.615],[.179,.111,.558])
    const stab=group([side*3.423,.541,8.3]);flaps.push(stab)
    add(local(foil(X39_Tail,side,0,1),stab),m.skin,stab)
    add(local(finEnd(X39_Tail.at(-1)!,side,0,1),stab),m.bronze,stab)
    add(foil(X39_Fin,side,0,1,true),fins[side===1?1:0])
    add(finEnd(X39_Fin.at(-1)!,side,0,1,true),m.bronze)
    add(skin([[1.12,side*3.114,.609,.261,.37,.33],[3.125,side*3.141,.85,.588,.811,.557],
      [6.712,side*3.165,.856,.527,.692,.478],[9.57,side*3.421,.632,.186,.136,.36]],true),m.pad)
    rod(m.bronze,[side*3.593,.763,3.35],[side*3.589,.69,8.12],.072,.09)
    for(let i=0;i<3;i++)box(m.red,[side*3.549,.641,5.69+.53*i],[.208,.214,.27],[.01,side*.16,.09],detail)
    // Hot side of the split airbrake. The two vanes expose radiator fins
    // on aerodynamic braking and when vector thrust is being used.
    const brake=group([side*.76,1.478,3.436]);brakes.push(brake)
    const plate:XFSection[]=[[.076,3.452,6.867,1.575,.087],[.76,3.579,7.276,1.522,.082],[1.332,4.45,6.41,1.363,.071]]
    const blade=local(foil(plate,side,0,1),brake)
    add(blade,m.red,brake)
    add(blade.clone().translate(0,.065,0),m.skin,brake)
    for(let j=0;j<8;j++)box(veins,[-side*.123,.066,1.23+j*.233],[.92,.126,.069],[.067,0,-side*.155],brake)
    // Twin belly ejectors under the pressure shell. These and the
    // conventional underwing pylons agree with the exported launch origin.
    const door=group([1.459*side,-1.883,-2.1]);doors.push(door)
    box(m.charcoal,[-.748*side,0,0],[1.46,.088,5.02],[0,0,0],door)
    box(m.bronze,[-1.33*side,-.04,0],[.088,.066,4.76],[0,0,0],door)
    box(m.red,[-.724*side,.072,0],[1.38,.064,4.75],[0,0,0],door)
    for(let j=-2;j<=2;j++)box(m.metal,[-.713*side,.127,j*.917],[1.262,.109,.146],[0,0,0],door)
    const shoe=group(X39_Special[side<0?0:1]);rails.push(shoe)
    box(m.metal,[0,.481,0],[.221,.62,3.305],[0,0,0],shoe)
    box(m.red,[0,.218,0],[.278,.074,2.861],[0,0,0],shoe)
  }
  for(const [x,y,z] of X39_Racks.slice(4)){
    const [,u,v,h]=atStation(X39_Wing,Math.abs(x))
    const extent=Math.min(2.346,(v-u)*.6)
    box(m.edge,[x,(h+y)*.5+.067,z],[.157,h-y-.164,extent],[.022,0,0])
    box(m.metal,[x,y+.178,z],[.194,.126,extent+.149])
    box(m.bronze,[x,y+.162,z],[.217,.055,extent*.783])
  }
  function animate(a:RaidPlane,t:number){
    const burn=a.vectorBurn??0
    veins.emissiveIntensity=.68+1.34*burn+.22*(a.stage??1)+.61*a.surge
    arm(a,t)
    for(let i=0;i<2;i++){
      const wing=i?a.starboard:a.port
      const deflection=flaps[i*2].rotation.x
      flaps[i*2].quaternion.setFromAxisAngle(axes[i],deflection)
      foreplanes[i].rotation.x=T.MathUtils.clamp(-a.pitchVelocity*.26-a.lift*.096-burn*.216+halves[i]*.032*a.rollVelocity,-.42,.42)*(1-.62*wing)
    }
  }
  return {detail,meshes:w.build(),animate,brakes,nozzles,rails,doors,flaps}
}
