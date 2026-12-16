import * as T from 'three'
import {Assembly,finish} from './cabinBuilder.mjs'
import {knobX,pedalMount,pedalFace,canopyRail,display,panelMount,plateY,panelKeyX,keyRows,keyGrid,consoleRows} from '../src/cabinDimensions.ts'

// The castings have a dark phosphate finish. Keep the satin cut edges,
// warm anti-glare pad and moulded caps distinct even in diffuse light.
const base=finish(0x303336,.61,.38,.41)
const deep=finish(0x1e2022,.72,.24,.17)
const rubber=finish(0x151514,.94,.02,.015)
const pad=finish(0x282726,.96,.02,.045)
const crease=finish(0x080909,.99,.01,.0)
const steel=finish(0x777570,.41,.86,.44)
const silver=finish(0xb3b0a2,.36,.95,.51)
const edge=finish(0x565855,.46,.73,.67)
const gray=finish(0x414443,.55,.54,.45)
const bezel=finish(0x242729,.52,.56,.48)
const cap=finish(0x383532,.79,.055,.062)
const ceramic=finish(0x292829,.68,.075,.04)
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
  // Captive slotted heads on the removable panels, inset in dark cups.
  const screw=(x,y,z,r=.006,turn=x*23+y*39)=>{
    cyl(crease,[x,y,z],r*1.43,.002,r*1.26,16)
    ring(edge,[x,y,z+.0011],r*1.21,r*.98,.0006,16)
    cyl(steel,[x,y,z+.0016],r,.0024,r*.87,16)
    box(crease,[x,y,z+.00295],r*1.51,r*.32,.0005,0,turn)
  }
  const chamfer=(m,x,y,z,w,h,d,cut)=>{
    const a=w*.5,c=h*.5
    plate(m,[[x-a+cut,y+c],[x+a-cut,y+c],[x+a,y+c-cut],[x+a,y-c+cut],
      [x+a-cut,y-c],[x-a+cut,y-c],[x-a,y-c+cut],[x-a,y+c-cut]],z,d,.001)
  }
  const knob=(x,y,z,r,turn,body=deep)=>{
    cyl(crease,[x,y,z],r*1.46,.012,r*1.31,18)
    ring(steel,[x,y,z+.0062],r*1.27,r*.92,.002,18)
    cyl(body,[x,y,z+.016],r,.024,r,24)
    ring(bezel,[x,y,z+.0281],r,r*.84,.002,24)
    cyl(rubber,[x,y,z+.029],r*.84,.0018,r*.79,18)
    for(let j=0;j<12;j++){
      const a=Math.PI*j/6
      box(base,[x+r*Math.sin(a),y+r*Math.cos(a),z+.018],.0028,.0034,.018,0,-a)
    }
    box(ivory,[x+Math.sin(turn)*r*.52,y+Math.cos(turn)*r*.52,z+.0305],.0034,r*.74,.001,0,-turn)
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
  const rail=span(0,1,116)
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
    box(bezel,p(.72,-.361,-.496),.032,.107,.126,.003)
    const pivot=(m,x,r,d,n=20)=>cyl(m,p(x,-.358,-.492),r,d,r*.97,n,0,-side*round)
    pivot(crease,.702,.034,.009)
    pivot(edge,.696,.029,.006)
    pivot(deep,.693,.026,.004)
    pivot(steel,.689,.016,.008,6)
    pivot(crease,.685,.008,.002,6)
    box(crease,p(.803,-.635,.207),.148,.666,1.428,.012)
    box(rubber,p(.783,-.756,-.758),.116,.568,.672,.015,0,-.50)
    box(deep,p(.743,-.384,.126),.067,.115,1.063,.009)
    box(gray,p(.71,-.359,.124),.026,.038,1.051,.005)
    for(let j=0;j<6;j++){
      const z=-.363+j*.189
      box(bezel,p(.696,-.377,z),.018,.045,.039,.002)
      cyl(edge,p(.685,-.378,z),.012,.01,.011,6,0,-side*round)
      cyl(crease,p(.68,-.378,z),.005,.002,.005,6,0,-side*round)
    }
    // The inside of the hinge, exposed only when looking around.
    box(deep,p(.672,-.46,-.098),.094,.142,.388,.012)
    box(bezel,p(.62,-.445,-.11),.024,.108,.322,.002)
    for(let i=0;i<5;i++){
      const z=-.218+.055*i
      cyl(crease,p(.608,-.437,z),.023,.006,.02,16,0,-side*round)
      cyl(i===3?brass:edge,p(.603,-.437,z),.017,.008,.015,12,0,-side*round)
      cyl(deep,p(.592,-.437,z),.014,.019,.013,16,0,-side*round)
      box(ivory,p(.582,-.434,z),.001,.013,.0026)
    }
    b.cable(rubber,[p(.671,-.504,-.2),p(.692,-.536,-.356),p(.69,-.566,-.632),p(.675,-.614,-.756)],.012)
    for(const z of [-.38,-.603])cyl(gray,p(.691,-.538+.11*(z+.38),z),.014,.014,.014,12,0,0,-.11)
    // Set the side consoles back from the lower display sightlines.
    box(rubber,p(.575,-.779,.005),.336,.331,1.486,.024)
    box(base,p(.561,-.626,-.196),.305,.044,.986,.008)
    for(const [j,z] of consoleRows.entries()){
      box(deep,p(.561,-.598,z),.29,.023,.304,.003)
      for(const dx of [-1,1])for(const dz of [-1,1])
        cyl(steel,p(.561+dx*.125,-.585,z+.129*dz),.006,.005,.005,8,0,0,-round)
      for(let k=-1;k<=1;k++){
        box(crease,p(.56,-.586,z+.072*k),.218,.016,.048,.002)
        for(let l=-1;l<=1;l++){
          const x=.56+.072*l
          if(j===1&&l!==0){
            cyl(gray,p(x,-.572,z+.072*k),.021,.017,.019,12,0,0,-round)
            cyl(deep,p(x,-.556,z+.072*k),.018,.021,.014,12,0,0,-round)
            box(ivory,p(x,-.545,z+.072*k-.006),.002,.002,.014)
          }else{
            const angle=((k+2*l+j)%3===0?1:-1)*.26
            box(bezel,p(x,-.578,z+.072*k),.05,.006,.038)
            box(k===1&&l===0?brown:cap,p(x,-.572,z+.072*k),.04,.02,.03,0,0,angle)
            box(l===0?brass:ivory,p(x,-.562,z+.072*k+.011*Math.sin(angle)),.019,.001,.0026,0,0,angle)
          }
        }
      }
    }
  }
  box(crease,[0,-.929,0],1.62,.114,2.211,.02)
  box(rubber,[0,-.842,-.99],1.5,.212,.145,.014)
  box(deep,[0,-.529,.842],1.555,.513,.163,.014)
  box(crease,[0,-.433,.745],1.42,.269,.099,.016)
  box(rubber,[0,-.538,.463],.642,.774,.227,.062)
  box(deep,[0,-.839,.032],.686,.272,.829,.065)
  // The footwell is clear under the swinging pedals. Fixed upper
  // bearings share the same coordinates as the moving arms.
  const liner=finish(0x232222,.97,.03,.04)
  for(const side of [-1,1]){
    const x=pedalFace.x*side
    box(bezel,[x,-.862,-.605],.254,.026,.455)
    box(crease,[x,-.845,-.617],.226,.012,.407)
    box(deep,[x,-.841,-.542],.216,.014,.306)
    box(liner,[x,-.832,-.545],.195,.006,.286,.003)
    box(edge,[x,-.835,-.695],.207,.005,.006)
    for(const d of [-1,1]){
      box(gray,[x+d*.115,-.848,-.6],.007,.015,.401)
      cyl(steel,[x+d*.086,-.827,-.669],.005,.003,.004,8,0,0,-round)
      cyl(crease,[x+d*.086,-.825,-.669],.002,.001,.002,6,0,0,-round)
    }
    const {x:axle,y,front,rear}=pedalMount
    const rail=side*(axle-.027)
    box(bezel,[rail,y-.013,-.826],.039,.038,.059,.004)
    box(base,[rail,y,-.722],.027,.034,.187,.004)
    box(rubber,[rail,y+.012,-.72],.028,.005,.172)
    box(gray,[rail,y,-.628],.023,.025,.005,.002)
    screw(rail,y,-.625,.0045)
    for(const z of [front,rear]){
      cyl(steel,[side*(axle-.012),y,z],.012,.063,.012,16,0,round)
      cyl(gray,[side*axle,y,z],.018,.036,.018,16,0,round)
      cyl(edge,[side*(axle+.02),y,z],.009,.008,.009,8,0,round)
    }
    box(pad,[side*.303,-.697,-.15],.092,.056,.427,.021)
    box(deep,[side*.26,-.695,-.168],.004,.016,.35)
  }
  // A narrow, high centre stack breaks away to two sloping shoulders.
  // Looking down exposes the auxiliary instruments and footwells.
  const crest=[
    [.748,-.634],[.747,-.386],[.706,-.268],[.482,-.254],[.377,-.314],[.282,-.279],[.207,-.263],
    [.166,-.241],[0,-.241],[-.166,-.241],[-.207,-.263],[-.282,-.279],[-.377,-.314],
    [-.482,-.254],[-.706,-.268],[-.747,-.386],[-.748,-.634]]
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
    plate(gray,wing,-.868,.049,.002)
    const bay=poly([[.189,-.314],[.262,-.315],[.333,-.351],[.466,-.437],[.518,-.487],[.51,-.51],[.186,-.512]])
    plate(base,bay,-.861,.008,.0014)
    for(const [x,y] of [[.197,-.327],[.288,-.336],[.403,-.421],[.494,-.493]])screw(...p(x,y,-.859),.0053)
    // Inward-canted monitors share their frame with the LCD and its
    // protective glass. The small offsets leave the full image visible
    // past the raised keys at the pilot's oblique viewing angle.
    const face=side===1?display.systems:display.nav
    b.mounted(panelMount(face),()=>{
      const {width:w,height:h}=face,cx=-side*.006,cy=.003
      chamfer(rubber,0,0,-.023,w+.077,h+.074,.135,.022)
      chamfer(gray,0,0,-.008,w+.068,h+.066,.019,.015)
      chamfer(crease,0,0,-.002,w+.057,h+.058,.009,.009)
      for(const sign of [-1,1]){
        const xx=cx+sign*(w/2+.017),yy=cy+sign*(h/2+.017)
        box(bezel,[xx,cy,.009],.03,h+.061,.028,.0016)
        box(bezel,[cx,yy,.009],w+.004,.03,.028,.0016)
        box(rubber,[xx-sign*.013,cy,.005],.004,h+.004,.017,.001)
        box(rubber,[cx,yy-sign*.015,.005],w,.006,.017,.001)
        box(edge,[cx,yy-sign*.013,.022],w,.0015,.002)
        for(let j=-2;j<=2;j++){
          const x=cx+j*.049,y=cy+j*.04
          box(crease,[x,yy,.023],.036,.019,.003)
          box(cap,[x,yy,.028],.031,.015,.012,.0013)
          box(ivory,[x,yy,.0345],.009,.0018,.001)
          box(crease,[xx,y,.023],.019,.027,.003)
          box(cap,[xx,y,.028],.015,.023,.011,.0013)
        }
        for(const sy of [-1,1])screw(xx,cy+sy*(h/2+.017),.023,.0053)
      }
    })
    // Narrow maintenance plates below the shoulder units.
    chamfer(bezel,side*.33,-.607,-.856,.264,.142,.041,.012)
    for(const sy of [-1,1])for(const sx of [-1,1])
      screw(side*.33+sx*.116,-.607+sy*.055,-.855,.005)
    for(let i=0;i<5;i++){
      const y=-.569-i*.019
      box(crease,p(.33,y,-.854),.19,.012,.004)
      box(base,p(.33,y+.004,-.851),.189,.004,.007,0,0,-.27)
    }
    for(const [x,y] of [[.52,-.579],[.607,-.643]]){
      chamfer(base,x*side,y,-.844,.079,.104,.052,.009)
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
    plate(rubber,mount,-.858,.033,.002)
    chamfer(bezel,x,y,z-.003,.171,.177,.025,.013)
    b.add(crease,new T.CylinderGeometry(r+.011,r+.015,.015,64,1,true)
      .rotateX(Math.PI/2).translate(x,y,z+.004))
    ring(edge,[x,y,z+.0115],r+.011,r+.009,.0025,64)
    ring(bezel,[x,y,z+.014],r+.009,r+.0055,.0005,64)
    ring(crease,[x,y,z+.0145],r+.0055,r+.004,-.002,64)
    ring(steel,[x,y,z+.0125],r+.004,r+.0028,.0006,64)
    ring(rubber,[x,y,z+.0131],r+.0028,r-.001,-.013,64)
    for(const i of [-1,1])for(const j of [-1,1])screw(x+.071*i,y+.074*j,z-.002,.006)
    knob(-.444,-.47,-.85,.022,-.77)
    box(crease,[-.204,-.421,-.837],.038,.154,.046,.005)
    for(let j=0;j<4;j++){
      box(j===3?brown:cap,[-.204,-.372-j*.032,-.809],.028,.023,.014,.0016)
      box(j===3?ochre:steel,[-.204,-.372-j*.032,-.801],.017,.002,.002)
    }
  }
  // Flight computer recessed into its own removable tray. The upper row
  // of annunciators and the two vertical key columns are separate parts.
  const {x,y,z,width:w,height:h}=display.computer
  chamfer(rubber,0,-.325,-.827,.404,.238,.176,.021)
  chamfer(base,0,-.337,-.831,.38,.208,.047,.013)
  chamfer(crease,0,-.344,-.825,.36,.166,.044,.008)
  chamfer(deep,0,plateY,-.798,.395,.08,.102,.011)
  chamfer(bezel,0,plateY,-.791,.384,.072,.039,.008)
  chamfer(rubber,0,plateY,-.788,.313,.057,.009,.005)
  box(pad,[0,-.196,-.853],.384,.012,.132,.002)
  for(const side of [-1,1]){
    box(rubber,[side*.18,-.189,-.854],.005,.003,.125,.001)
    for(let j=0;j<6;j++)
      box(crease,[side*.119,-.1899,-.817-j*.013],.087,.001,.005)
  }
  box(edge,[0,-.202,-.786],.362,.0014,.004)
  for(const side of [-1,1]){
    screw(side*.173,plateY,-.79,.0083)
    box(bezel,[x,y+.003+side*(h*.5+.009),z+.003],w+.011,.017,.022,.0016)
    box(edge,[x,y+.003+side*(h*.5+.003),z+.014],w,.0013,.001)
    chamfer(bezel,side*panelKeyX,y,z+.019,.057,h+.035,.032,.006)
    box(rubber,[side*.123,y,z+.013],.007,h+.011,.016,.001)
    for(const yy of keyRows){
      box(crease,[panelKeyX*side,yy,z+.02],.047,.039,.013,.0015)
      box(cap,[panelKeyX*side,yy,z+.03],.04,.032,.016,.0017)
    }
    for(const yy of [-.275,-.415])screw(side*.166,yy,z+.02,.0045)
  }
  for(let j=-2;j<=2;j++){
    box(crease,[j*.061,plateY,-.786],.057,.048,.018,.0012)
    box(ceramic,[j*.061,plateY,-.779],.048,.04,.015,.0013)
    if(j<2)box(bezel,[j*.061+.0305,plateY,-.779],.004,.055,.019,.001)
  }
  // A sealed keypad on the right shoulder. Each row is shortened to
  // follow the slope. A guarded selector and a striped release sit beyond.
  plate(bezel,[[.217,-.338],[.227,-.328],[.31,-.328],[.457,-.458],
    [.457,-.504],[.447,-.513],[.217,-.513]],-.838,.03,.0016)
  for(let i=0;i<4;i++)for(let j=0;j<2+i;j++){
    const x=keyGrid.x+j*keyGrid.dx,y=keyGrid.y-i*keyGrid.dy
    box(crease,[x,y,-.847],.042,.037,.029,.0018)
    box(rubber,[x,y,-.832],.038,.034,.012,.001)
    box(i===0||j>2?ceramic:cap,[x,y,-.826],.035,.03,.009,.0013)
  }
  box(rubber,[.204,-.428,-.834],.024,.138,.033,.004)
  for(let i=0;i<7;i++)box(i===0?brass:edge,[.204,-.377-.016*i,-.816],.013,.003,.003)
  box(rubber,[.55,-.543,-.868],.101,.035,.056,.003,-.416)
  box(brown,[.55,-.543,-.832],.094,.025,.029,.002,-.416)
  for(let j=-2;j<=2;j++)box(j%2===0?ochre:deep,[.55+j*.014,-.543-j*.0062,-.817],.014,.019,.002,0,-.416)
  // Lower centre screen and faceted clips on the sides.
  chamfer(base,0,-.586,-.84,.328,.293,.078,.016)
  box(crease,[0,-.5,-.845],.278,.132,.018,.005)
  for(const d of [-1,1]){
    box(bezel,[d*.139,-.502,-.833],.021,.142,.032,.0015)
    box(bezel,[0,-.501+d*.062,-.832],.255,.012,.021,.001)
    for(const yy of [-.449,-.557])screw(d*.139,yy,-.817,.0054)
    knob(d*knobX,-.617,-.834,.026,d*.4)
    for(let j=-5;j<=5;j++){
      const t=j*.44
      box(j?ivory:ochre,[d*knobX+.043*Math.sin(t),-.617+.043*Math.cos(t),-.8386],.0023,j%5?.005:.009,.001,0,-t)
    }
  }
  chamfer(rubber,0,-.774,-.84,.344,.19,.065,.016)
  chamfer(bezel,0,-.755,-.828,.295,.138,.016,.011)
  for(const side of [-1,1]){
    for(const y of [-.7,-.81])screw(side*.132,y,-.827,.005)
    for(let i=0;i<6;i++){
      const y=-.714-i*.016
      box(crease,[side*.06,y,-.827],.096,.011,.003)
      box(base,[side*.06,y+.004,-.824],.096,.003,.007,0,0,-.32)
    }
  }
  b.cable(deep,[[-.622,-.677,-.819],[-.647,-.663,-.764],[-.638,-.579,-.68],[-.621,-.558,-.424]],.015)
  return b
}
