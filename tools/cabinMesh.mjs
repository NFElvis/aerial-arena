import * as T from 'three'
import {Assembly,finish} from './cabinBuilder.mjs'
import {canopyRail,display,plateY,panelKeyX,keyRows,keyGrid} from '../src/cabinDimensions.ts'

const base=finish(0x383c43,.71,.43,.3)
const deep=finish(0x25282d,.77,.25,.14)
const rubber=finish(0x171a1c,.95,.02,.04)
const pad=finish(0x292a2c,.93,.04,.13)
const crease=finish(0x0c0d0e,.96,.1,.05)
const steel=finish(0x696967,.44,.78,.49)
const silver=finish(0xaca99d,.32,.94,.61)
const edge=finish(0x656662,.52,.6,.82)
const gray=finish(0x4b5053,.58,.48,.45)
const brown=finish(0x594233,.83,.18,.36)
const brass=finish(0xac864c,.48,.78,.61)
const ivory=finish(0xd2ccb9,.61,.32,.37)
const ochre=finish(0xe79b3f,.61,.23,.35)
const red=finish(0xb23a29,.51,.28,.29)
const blue=finish(0x3d5573,.56,.29,.17)
const round=Math.PI/2

export function cockpitAssembly(){
  const b=new Assembly()
  const box=b.box.bind(b),ring=b.collar.bind(b),cyl=b.barrel.bind(b),plate=b.plate.bind(b)
  const bolt=(x,y,z,r=.005,angle=8*x-17*y,alloy=steel)=>{
    cyl(crease,[x,y,z+.0002],1.33*r,.0015,1.19*r,10)
    cyl(alloy,[x,y,z+.0014],r,.0023,.84*r,8,angle)
    cyl(deep,[x,y,z+.0026],.45*r,.0008,.43*r,6,angle)
  }
  const knob=(x,y,z,r,turn,body=deep)=>{
    cyl(crease,[x,y,z],r*1.46,.012,r*1.31,18)
    ring(steel,[x,y,z+.0062],r*1.27,r*.92,.002,18)
    cyl(body,[x,y,z+.016],r,.024,r,20)
    ring(gray,[x,y,z+.0281],r,r*.84,.002,20)
    cyl(rubber,[x,y,z+.029],r*.84,.0018,r*.79,18)
    for(let j=0;j<16;j++){
      const a=Math.PI*j/8
      box(gray,[x+r*Math.sin(a),y+r*Math.cos(a),z+.018],.0021,.0026,.016,0,-a)
    }
    box(ivory,[x+Math.sin(turn)*r*.54,y+Math.cos(turn)*r*.54,z+.0305],.0026,r*.76,.001,0,-turn)
  }
  // The upper arch is forward of the pilot and drops away outside the
  // shoulders. It carries a broad load-bearing flange, then a recessed
  // run of clips and a slim, unpainted return above the windshield.
  const arch=canopyRail.concat(canopyRail.slice(0,-1).reverse().map(([x,y,z])=>[-x,y,z]))
  const spline=new T.CatmullRomCurve3(arch.map(p=>new T.Vector3(...p)))
  const frame=t=>{
    const center=spline.getPointAt(t),dir=spline.getTangentAt(t)
    const out=new T.Vector3(dir.y,-dir.x,0).normalize()
    return {center,out,scale:1.28-.29*T.MathUtils.smoothstep(center.y,-.18,.36)}
  }
  const span=(start,end,n)=>Array.from({length:n+1},(_,i)=>frame(start+(end-start)*i/n))
  const rail=span(0,1,138)
  b.profile(rail,[
    [.056,-.032,deep],[.062,-.016,rubber],[.062,.012,crease],
    [.053,.023,deep],[.047,.031,gray],[.044,.033,rubber],
    [.035,.032,deep],[.03,.02,rubber],[.027,.007,crease],
    [.018,.006,deep],[.015,.018,gray],[.011,.022,base],
    [-.032,.029,deep],[-.037,.025,rubber],[-.038,.01,deep],
    [-.043,.008,edge],[-.047,.007,rubber],[-.055,.002,crease],[-.058,-.009,rubber],
    [-.056,-.019,deep],[-.035,-.032,gray]
  ])
  const feet=(t,u,v)=>{
    const f=frame(t),p=f.center.clone().addScaledVector(f.out,u*f.scale)
    return [p.x,p.y,p.z+v]
  }
  for(const [lo,hi] of [[0,.184],[.186,.342],[.344,.497],[.503,.656],[.658,.814],[.816,1]]){
    b.profile(span(lo,hi,27),[
      [.011,.018,deep],[.007,.025,gray],[-.028,.030,base],[-.033,.029,rubber],[-.036,.017,deep]])
  }
  // Small clips run along the seal, larger fasteners anchor the flange.
  for(const t of [.214,.292,.381,.465,.535,.619,.708,.786]){
    const [x,y,z]=feet(t,-.012,.032)
    cyl(rubber,[x,y,z],.011,.004,.011,16)
    ring(edge,[x,y,z+.0024],.0106,.007,.001,14)
    cyl(base,[x,y,z+.005],.0083,.009,.0077,6,t*71)
    cyl(crease,[x,y,z+.0098],.003,.001,.0035,6,t*61)
  }
  for(let i=0;i<25;i++){
    if(i===12||i===5||i===17)continue
    const t=.183+i*.0264,dir=spline.getTangentAt(t)
    const [x,y,z]=feet(t,.024,.014)
    const turn=Math.atan2(-dir.x,dir.y)
    box(deep,[x,y,z],.022,.013,.016,.002,turn)
    cyl(i%3===1?edge:gray,[x,y,z+.009],.004,.004,.004,8,t*13)
  }
  // Crown joint, offset shims and the latch pivot.
  plate(deep,[[-.044,.348],[-.033,.391],[-.017,.401],[.012,.401],[.038,.389],[.046,.348]],-.641,.053,.004)
  plate(gray,[[-.034,.355],[-.023,.384],[.001,.391],[.027,.381],[.032,.355]],-.637,.018,.003)
  cyl(deep,[0,.372,-.633],.014,.012,.012,12)
  bolt(0,.372,-.626,.008,.6,edge)
  box(rubber,[0,.419,-.659],.014,.064,.026,.003)
  for(const side of [-1,1]){
    const p=(x,y,z)=>[side*x,y,z]
    const a=t=>side===1?t:1-t
    const section=(t,d)=>span(Math.min(a(t-d),a(t+d)),Math.max(a(t-d),a(t+d)),6)
    b.profile(section(.186,.013),[[.06,.004,deep],[.046,.043,gray],[-.041,.041,deep],[-.058,.013,deep]])
    // A discreet fabric-wrapped loom follows one side only.
    if(side<0){
      const cable=[p(.74,-.33,-.471),p(.754,-.25,-.477)]
      for(let i=0;i<=40;i++)cable.push(feet(a(.056+i*.0071),.033,.033))
      cable.push(feet(a(.347),.051,.022))
      b.cable(rubber,cable,.009,59)
      for(const t of [.161,.243,.308])b.profile(section(t,.0027),
        [[.058,.014,deep],[.041,.045,gray],[.026,.044,gray],[.011,.017,deep]])
    }
    // Broad, shadowed side channels sit below the level of the nose.
    const rail=[p(.73,-.655,-1.032),p(.753,-.498,-.781),p(.765,-.345,-.522),
      p(.745,-.302,-.22),p(.738,-.285,.14),p(.72,-.273,.53),p(.67,-.264,.84)]
    b.cable(deep,rail,.055,38,12)
    b.cable(rubber,rail.map(([x,y,z])=>[x-side*.011,y+.039,z]),.022,32)
    b.cable(steel,rail.map(([x,y,z])=>[x-side*.046,y+.029,z]),.004,32)
    b.cable(gray,rail.map(([x,y,z])=>[x-side*.048,y-.026,z]),.012,32)
    box(deep,p(.775,-.352,-.498),.097,.145,.112,.012)
    box(gray,p(.72,-.361,-.496),.032,.107,.126,.006)
    cyl(steel,p(.7,-.358,-.492),.027,.022,.028,14,0,round)
    box(crease,p(.803,-.635,.207),.148,.666,1.428,.012)
    box(rubber,p(.783,-.756,-.758),.116,.568,.672,.015,0,-.50)
    box(deep,p(.743,-.384,.126),.067,.115,1.063,.009)
    box(gray,p(.71,-.359,.124),.026,.038,1.051,.005)
    for(let j=0;j<6;j++){
      const z=-.363+j*.189
      box(steel,p(.696,-.377,z),.018,.045,.039,.003)
      cyl(deep,p(.685,-.378,z),.012,.01,.013,10,0,round)
    }
    // The inside of the hinge, exposed only when looking around.
    box(deep,p(.672,-.46,-.098),.094,.142,.388,.012)
    box(gray,p(.62,-.445,-.11),.024,.108,.322,.005)
    for(let i=0;i<5;i++)cyl(i===3?ochre:base,p(.594,-.429,-.218+.055*i),.016,.046,.013,14,0,round)
    b.cable(rubber,[p(.662,-.505,-.2),p(.635,-.579,-.42),p(.644,-.547,-.653),p(.593,-.537,-.785)],.016)
    box(rubber,p(.548,-.748,-.028),.376,.331,1.57,.032)
    box(base,p(.554,-.595,-.246),.305,.044,1.04,.012)
    for(let j=0;j<3;j++){
      const z=-.568+j*.329
      box(deep,p(.55,-.567,z),.29,.023,.304,.008)
      for(const dx of [-1,1])for(const dz of [-1,1])
        cyl(steel,p(.55+dx*.125,-.55,z+.129*dz),.006,.005,.005,8,0,0,-round)
      for(let k=-1;k<=1;k++){
        box(rubber,p(.56,-.555,z+.072*k),.218,.016,.048,.004)
        for(let l=-1;l<=1;l++){
          const x=.56+.072*l
          if(j===1&&l!==0){
            cyl(gray,p(x,-.541,z+.072*k),.021,.017,.019,12,0,0,-round)
            cyl(deep,p(x,-.525,z+.072*k),.018,.021,.014,12,0,0,-round)
            box(ivory,p(x,-.513,z+.072*k-.006),.002,.002,.014)
          }else{
            box(k===1&&l===0?brown:base,p(x,-.545,z+.072*k),.046,.02,.029,0,0,k*.24)
            box(l===0?brass:steel,p(x,-.533,z+.072*k),.034,.002,.003)
          }
        }
      }
    }
  }
  box(crease,[0,-.929,0],1.62,.114,2.211,.02)
  box(rubber,[0,-.842,-.92],1.5,.212,.145,.014)
  box(deep,[0,-.529,.842],1.555,.513,.163,.014)
  box(crease,[0,-.433,.745],1.42,.269,.099,.016)
  box(rubber,[0,-.538,.463],.642,.774,.227,.062)
  box(deep,[0,-.839,.032],.686,.272,.829,.065)
  // A narrow, high centre stack breaks away to two sloping shoulders.
  // Looking down exposes the second row of recessed multifunction panels.
  const crest=[
    [.748,-.634],[.67,-.555],[.486,-.412],[.364,-.323],[.282,-.279],[.207,-.263],
    [.166,-.241],[0,-.241],[-.166,-.241],[-.207,-.263],[-.282,-.279],[-.364,-.323],
    [-.486,-.412],[-.67,-.555],[-.748,-.634]]
  const body=crest.concat([[-.748,-.91],[.748,-.91]])
  plate(deep,body,-.9,.217,.006)
  plate(rubber,body.map(([x,y])=>[x*.982,y-.012]),-.883,.022,.004)
  const hood=new T.CatmullRomCurve3(crest.map(([x,y])=>new T.Vector3(x,y,-.858-.037*Math.abs(x))))
  const sections=Array.from({length:95},(_,i)=>{
    const t=i/94,d=hood.getTangentAt(t)
    return {center:hood.getPointAt(t),out:new T.Vector3(d.y,-d.x,0).normalize(),scale:1}
  })
  // Stitched padded edge above a narrow metal seam. Two separate lips
  // keep a deep occlusion line, especially when the pilot looks down.
  b.profile(sections,[[.006,-.213,deep],[.013,-.171,pad],[.019,-.064,pad],[.022,-.022,pad],
    [.02,-.01,pad],[.014,.001,pad],[.008,.006,pad],[-.002,.009,pad],[-.012,.006,rubber],
    [-.018,-.001,deep],[-.022,-.002,gray],[-.024,-.004,rubber],[-.024,-.037,deep]])
  b.cable(rubber,sections.map(f=>f.center.clone().addScaledVector(f.out,.005).addScaledVector(new T.Vector3(0,0,1),.008).toArray()),.0028,98,6)
  // A narrow cast brow, with a reflective sunken collimator recess.
  box(rubber,[0,-.241,-1.01],.462,.059,.226,.015)
  box(deep,[0,-.218,-1.012],.433,.033,.186,.009)
  box(crease,[0,-.201,-1.014],.369,.014,.137,.006)
  const optic=finish(0x354051,.235,.61,.03)
  b.add(optic,new T.SphereGeometry(1,36,9,0,Math.PI*2,0,Math.PI*.5).scale(.145,.013,.061).translate(0,-.195,-1.015))
  // Slim folded forks. There is visible daylight through each bracket.
  for(const side of [-1,1]){
    const p=(x,y,z)=>[side*x,y,z],poly=pts=>pts.map(([x,y])=>[side*x,y])
    const holder=poly([[.198,-.253],[.205,-.201],[.331,-.047],[.345,.054],[.365,.067],
      [.371,.052],[.358,-.064],[.24,-.229],[.237,-.269]])
    plate(deep,holder,-1.002,.049,.002)
    plate(gray,poly([[.208,-.235],[.216,-.205],[.347,-.046],[.353,-.061],[.23,-.223]]),-.998,.012,.001)
    const strut=[p(.266,-.269,-1.068),p(.285,-.21,-1.046),p(.355,-.079,-1.029),p(.355,.04,-1.051)]
    b.cable(base,strut,.0068,14)
    b.cable(edge,strut.map(([x,y,z])=>[x+side*.002,y,z+.005]),.0019,14,5)
    box(rubber,p(.353,.029,-1.046),.027,.163,.043,.007,0,-.26)
    box(base,p(.356,.027,-1.026),.021,.15,.026,.003,0,-.26)
    box(steel,p(.363,.027,-1.011),.003,.124,.008,.001,0,-.26)
    for(const y of [-.027,.079])bolt(...p(.356,y,-1.005-y*.26),.0045)
    box(rubber,p(.218,-.241,-.984),.085,.064,.148,.006)
    box(base,p(.215,-.242,-.933),.062,.045,.068,.006)
    cyl(steel,p(.221,-.246,-.898),.012,.008,.012,14)
    bolt(...p(.221,-.246,-.894),.008)
    for(let j=0;j<4;j++){
      const x=.251+j*.018
      box(crease,p(x,-.26-(x-.251)*.4,-.963),.014,.006,.12,.002,-side*.38)
    }
    // Offset shoulder plates are separately fastened into the casting.
    const wing=poly([[.182,-.308],[.258,-.299],[.337,-.338],[.482,-.432],[.544,-.489],[.542,-.526],[.177,-.521]])
    plate(base,wing,-.868,.049,.005)
    const bay=poly([[.189,-.314],[.262,-.315],[.333,-.351],[.466,-.437],[.518,-.487],[.51,-.51],[.186,-.512]])
    plate(deep,bay,-.861,.008,.003)
    for(const [x,y] of [[.197,-.327],[.288,-.336],[.403,-.421],[.494,-.493]])bolt(...p(x,y,-.855),.0053)
    // Narrow cool-grey panel rails, small slotted lugs and deep wells.
    const {x,y,z,width:w,height:h}=side===1?display.systems:display.nav
    box(gray,[x,y,z-.046],w+.073,h+.067,.08,.012)
    box(deep,[x,y,z-.026],w+.055,h+.049,.048,.004)
    for(const sign of [-1,1]){
      const xx=x+sign*(w/2+.014),yy=y+sign*(h/2+.014)
      box(rubber,[xx,y,z+.007],.028,h+.042,.028,.004)
      box(deep,[x,yy,z+.007],w,.028,.028,.004)
      box(gray,[x,yy-sign*.011,z+.017],w-.002,.002,.006)
      for(let j=-2;j<=2;j++){
        box(base,[x+j*.054,yy,z+.026],.034,.015,.012,.002)
        box(steel,[x+j*.054,yy,z+.0325],.014,.0018,.001)
        box(base,[xx,y+j*.046,z+.024],.014,.024,.01,.002)
      }
      for(const sy of [-1,1])bolt(xx,y+sy*(h/2+.015),z+.022,.0051)
    }
    for(const [x,y] of [[.52,-.579],[.607,-.643]]){
      box(base,p(x,y,-.869),.079,.104,.052,.008)
      knob(...p(x,y,-.839),.025,x*48)
    }
    for(let j=0;j<3;j++){
      const x=.52+.04*j
      box(crease,p(x,-.739,-.863),.036,.068,.016,.002)
      cyl(gray,p(x,-.726,-.851),.012,.006,.011,8)
      cyl(silver,p(x,-.729,-.837),.0045,.024,.004,8,0,0,j?-.42:.37)
      cyl(j===0?(side>0?ochre:red):deep,p(x,-.733,-.824),.0062,.015,.0065,10)
    }
  }
  // The upper left contains a single inset horizon. Its ring stays
  // circular through the canted screen instead of becoming a flat decal.
  {
    const {x,y,z,width}=display.horizon,r=width/2
    const mount=[[-.403,-.497],[-.405,-.413],[-.335,-.348],[-.268,-.31],[-.228,-.31],[-.228,-.497]]
    plate(rubber,mount,-.858,.033,.004)
    box(deep,[x,y,z-.015],.169,.18,.025,.012)
    b.add(deep,new T.CylinderGeometry(r+.01,r+.016,.024,64,1,true)
      .rotateX(Math.PI/2).translate(x,y,z+.002))
    ring(steel,[x,y,z+.0142],r+.01,r+.008,.002,64)
    ring(deep,[x,y,z+.0162],r+.008,r+.005,.001,64)
    ring(rubber,[x,y,z+.0172],r+.005,r-.002,-.016,64)
    for(const i of [-1,1])for(const j of [-1,1])bolt(x+.073*i,y+.075*j,z+.0015,.0049)
    knob(-.444,-.47,-.85,.022,-.77,gray)
    box(crease,[-.204,-.421,-.837],.038,.154,.046,.005)
    for(let j=0;j<4;j++){
      box(j===3?brown:base,[-.204,-.372-j*.032,-.809],.028,.023,.014,.003)
      box(j===3?ochre:gray,[-.204,-.372-j*.032,-.801],.022,.003,.002)
    }
  }
  // Flight computer recessed into its own removable tray. The upper row
  // of annunciators and the two vertical key columns are separate parts.
  const {x,y,z,width:w,height:h}=display.computer
  box(rubber,[0,-.331,-.914],.404,.25,.176,.018)
  box(base,[0,-.337,-.854],.38,.208,.047,.009)
  box(crease,[0,-.344,-.846],.36,.166,.044,.008)
  box(deep,[0,plateY,-.847],.394,.079,.102,.011)
  box(gray,[0,plateY,-.81],.383,.074,.039,.007)
  box(deep,[0,plateY-.001,-.793],.368,.061,.009,.004)
  box(rubber,[0,-.196,-.853],.384,.012,.132,.005)
  box(steel,[0,-.202,-.784],.364,.0015,.007)
  for(const side of [-1,1]){
    cyl(crease,[side*.172,plateY,-.783],.011,.015,.011,14)
    bolt(side*.172,plateY,-.775,.007,.3,edge)
    box(deep,[x,y+side*(h*.5+.009),z+.003],w+.011,.017,.022,.003)
    box(gray,[x,y+side*(h*.5+.006),z+.016],w,.0014,.002)
    box(base,[side*panelKeyX,y,z+.004],.057,h+.035,.032,.005)
    box(rubber,[side*.123,y,z+.007],.007,h+.01,.016,.001)
    for(const yy of keyRows){
      box(crease,[panelKeyX*side,yy,z+.02],.046,.04,.013,.004)
      box(deep,[panelKeyX*side,yy,z+.03],.04,.032,.016,.003)
    }
    for(const yy of [-.278,-.417])bolt(side*.175,yy,z+.009,.0048)
  }
  for(let j=-2;j<=2;j++){
    box(crease,[j*.061,plateY,-.786],.057,.048,.018,.004)
    box(deep,[j*.061,plateY,-.779],.048,.04,.015,.004)
  }
  // A sealed keypad on the right shoulder. Each row is shortened to
  // follow the slope. A guarded selector and a striped release sit beyond.
  for(let i=0;i<4;i++)for(let j=0;j<2+i;j++){
    const x=keyGrid.x+j*keyGrid.dx,y=keyGrid.y-i*keyGrid.dy
    box(crease,[x,y,-.847],.047,.043,.029,.004)
    box(base,[x,y,-.832],.037,.033,.012,.003)
    box(deep,[x,y,-.826],.035,.03,.009,.002)
  }
  box(rubber,[.204,-.428,-.834],.024,.138,.033,.004)
  for(let i=0;i<7;i++)box(i===0?brass:edge,[.204,-.377-.016*i,-.816],.013,.003,.003)
  box(brown,[.50,-.576,-.795],.094,.025,.029,.005,-.416)
  for(let j=-2;j<=2;j++)box(j%2===0?ochre:deep,[.5+j*.014,-.575-j*.0062,-.779],.014,.019,.002,0,-.416)
  // Lower centre screen and faceted clips on the sides.
  box(deep,[0,-.586,-.878],.328,.293,.078,.012)
  box(crease,[0,-.5,-.845],.278,.132,.018,.005)
  for(const d of [-1,1]){
    box(base,[d*.139,-.502,-.833],.021,.142,.032,.004)
    box(deep,[0,-.504+d*.059,-.832],.25,.012,.021,.003)
    knob(d*.092,-.617,-.83,.036,d*.4)
    for(let j=-4;j<=4;j++){
      const t=j*.52
      box(steel,[d*.092+.049*Math.sin(t),-.617+.049*Math.cos(t),-.831],.0018,.007,.002,0,-t)
    }
  }
  box(rubber,[0,-.772,-.872],.347,.19,.065,.014)
  b.cable(deep,[[-.622,-.677,-.819],[-.647,-.663,-.764],[-.638,-.579,-.68],[-.621,-.558,-.424]],.015)
  return b
}
