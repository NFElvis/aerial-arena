import {Assembly,finish} from './cabinBuilder.mjs'
import {auxiliary,display,digitalHorizon,wideComputer,panelMount,stickFit} from '../src/cabinDimensions.ts'

const dark=finish(0x111213,.77,.18,.11)
const iron=finish(0x26282a,.6,.53,.45)
const gray=finish(0x515253,.58,.51,.41)
const steel=finish(0x848079,.45,.84,.67)
const alloy=finish(0x6a6860,.57,.67,.45)
const edge=finish(0x99958a,.39,.79,.64)
const label=finish(0xcfc6af,.63,.32,.15)
const amber=finish(0xd19140,.65,.49,.36)
const pad=finish(0x292624,.9,.03,.13)
const brown=finish(0x4e3931,.86,.15,.19)

function fastener(b,x,y,z,r=.004){
  b.barrel(dark,[x,y,z],r*1.46,.002,r*1.33,10)
  b.barrel(steel,[x,y,z+.0015],r,.002,r*.89,8)
  b.box(dark,[x,y,z+.0026],r*1.48,r*.33,.0005,0,x*13+y*18)
}

function clock(b,{x,y,z,width}){
  const r=width*.5
  b.barrel(dark,[x,y,z-.009],r+.009,.016,r+.008,24)
  b.collar(steel,[x,y,z-.001],r+.008,r+.004,.002,32)
  b.collar(iron,[x,y,z+.001],r+.004,r-.001,.0016,32)
  b.collar(dark,[x,y,z+.0026],r-.001,r-.0025,-.002,32)
}

function boxGauge(b,p){
  const {x,y,z,width:w,height:h}=p
  b.box(dark,[x,y,z-.008],w+.023,h+.022,.014,.004)
  for(const d of [-1,1]){
    b.box(iron,[x+d*(w+.01)/2,y,z],.011,h+.019,.012,.001)
    b.box(iron,[x,y+d*(h+.009)/2,z],w,.01,.011,.001)
    b.box(steel,[x,y+d*(h+.003)/2,z+.0053],w,.001,.001)
    b.box(dark,[x+d*(w+.037)/2,y,z-.012],.01,.065,.01,.002)
  }
}

function shoulder(b,side,id){
  const p=side===1?display.systems:display.nav
  const heavy=id==='orca',racer=id==='volt',test=id==='raven'
  b.mounted(panelMount(p),()=>{
    const h=p.height/2+.04,w=p.width/2+.04
    const metal=heavy?alloy:test?gray:iron
    // A small return on the visor casts a dark band above the key bank.
    const depth=racer?.084:heavy?.059:id==='wisp'?.028:.045
    b.box(metal,[-side*.006,h,.008],w*2+.011,heavy?.022:.014,depth,.003)
    b.box(heavy?brown:pad,[-side*.006,h+.001,.008+depth/2],w*2+.012,heavy?.02:.011,.009,.003)
    for(const d of [-1,1]){
      const x=-side*.006+d*w
      if(racer){
        b.box(iron,[x,h-.049,.001],.012,.106,.053,.003,0,.29)
        b.box(gray,[x,h-.025,.037],.012,.063,.011,.002,0,.29)
      }else if(heavy||test){
        b.box(metal,[x,0,.011],.014,h*2+.009,.033,.002)
        for(const t of [-1,0,1])fastener(b,x,t*h*.92,.028,.0046)
      }
    }
    if(heavy){
      b.box(alloy,[-side*.006,-h,.012],2*w,.018,.045,.002)
      for(const t of [-1,1])b.box(iron,[t*.087,-h,.035],.054,.022,.015,.002)
    }
    if(racer||id==='wisp'){
      b.box(gray,[-side*.006,h+.005,.014+depth/2],.193,.0015,.001)
      b.box(label,[-side*.006,h,.014+depth/2],.021,.002,.001)
    }
  })
}

function grab(b,x,y,z){
  for(const d of [-1,1]){
    b.barrel(steel,[x,y+.07*d,z],.019,.019,.016,12)
    b.barrel(iron,[x,y+.07*d,z+.024],.013,.043,.012,12)
  }
  b.cable(iron,[[x,y-.07,z+.032],[x,y-.065,z+.066],[x,y-.042,z+.079],
    [x,y+.042,z+.079],[x,y+.065,z+.066],[x,y+.07,z+.032]],.012,16,10)
  b.barrel(brown,[x,y,z+.079],.015,.093,.015,16,0,0,-Math.PI/2)
  for(const d of [-1,1])b.barrel(alloy,[x,y+.046*d,z+.079],.016,.005,.016,12,0,0,-Math.PI/2)
}

function inserts(b,id){
  if(id==='wisp'){
    const p=wideComputer
    b.box(iron,[0,p.y,p.z-.023],.368,.152,.039,.007)
    boxGauge(b,p)
    for(const d of [-1,1])for(const t of [-1,1])
      fastener(b,d*.179,p.y+t*.063,p.z-.003)
  }else if(id==='volt'){
    const p=digitalHorizon
    b.box(dark,[p.x,p.y,p.z-.02],.177,.178,.038,.009)
    boxGauge(b,p)
    for(const d of [-1,1])for(const t of [-1,1])
      fastener(b,p.x+d*.079,p.y+t*.078,p.z+.005)
  }else if(id==='raven'){
    // As on the research aircraft, a pale carrier and the dark circular
    // instrument bodies are distinct. The old key bed stays behind it.
    const mount=[[.199,-.492],[.199,-.33],[.216,-.313],[.305,-.313],
      [.447,-.432],[.447,-.485],[.437,-.498],[.205,-.498]]
    b.plate(iron,mount,-.8,.029,.004)
    b.plate(alloy,mount,-.795,.005,.0015)
    for(const [x,y] of [[.215,-.331],[.31,-.331],[.212,-.48],[.436,-.482]])fastener(b,x,y,-.794)
    b.box(dark,[.279,-.483,-.791],.086,.02,.005,.002)
    for(let i=-2;i<=2;i++)b.box(i===-2?amber:gray,[.28+.016*i,-.483,-.787],.011,.013,.006)
    // Short toggles set into the panel above the right footwell.
    for(const d of [-1,1]){
      b.box(iron,[.33+d*.052,-.606,-.82],.092,.097,.018,.004)
      for(let i=-1;i<=1;i++){
        const x=.33+d*.052+i*.026
        b.box(i===0?amber:label,[x,-.575,-.8105],.016,.003,.001)
        b.barrel(dark,[x,-.604,-.808],.012,.007,.011,10)
        b.barrel(steel,[x,-.606,-.801],.008,.012,.006,10,0,0,i===0?-.32:.45)
        b.barrel(i===0?brown:iron,[x,-.606+(i===0?.003:-.003),-.796],.007,.006,.006,10)
        b.box(gray,[x,-.63,-.8105],.012,.002,.001)
      }
    }
  }else if(id==='orca'){
    // A reinforced switch bank with folded edges and a padded hand rest.
    b.plate(gray,[[.216,-.327],[.225,-.313],[.316,-.313],[.452,-.442],
      [.462,-.465],[.45,-.454],[.3,-.323]],-.813,.022,.002)
    b.box(alloy,[.328,-.517,-.808],.241,.019,.044,.004)
    b.box(brown,[.327,-.516,-.785],.173,.022,.025,.006)
    for(const x of [.22,.436])fastener(b,x,-.517,-.785,.005)
  }
}

export function trimAssembly(id){
  const b=new Assembly()
  const heavy=id==='orca',test=id==='raven',light=id==='wisp'
  const [x,y,z,k]=stickFit[id]
  // The light cockpit trades one bank of switches for a side console
  // pedestal. The larger airframes put it between the footwells.
  const top=y-k*.117
  if(light){
    b.box(iron,[.56,-.568,-.515],.28,.049,.262,.007)
    b.box(gray,[.56,-.543,-.515],.26,.004,.244,.002)
    b.box(dark,[.56,-.54,-.515],.253,.006,.237,.002)
    b.box(pad,[.646,-.519,-.501],.065,.042,.166,.015)
    for(let i=-2;i<=2;i++)b.box(i===1?amber:gray,[x+i*.021,-.536,-.598],.012,.005,.011)
    b.box(dark,[0,-.865,-.594],.187,.018,.369,.005)
    for(const d of [-1,1])b.box(iron,[d*.085,-.854,-.594],.005,.007,.334)
  }else b.box(iron,[x,(top-.88)/2,z],k*.212,top+.88,k*.23,.01)
  for(const side of [-1,1]){
    shoulder(b,side,id)
    if(heavy)grab(b,.476*side,-.615,-.817)
    if(id==='falcon'||light&&side>0){
      for(const d of [-1,1]){
        b.box(iron,[.33*side,-.607+d*.058,-.851],.199,.008,.014,.001)
        b.box(gray,[.33*side,-.606+d*.058,-.844],.188,.0016,.001)
      }
      continue
    }
    const m=test?alloy:heavy?gray:iron
    b.box(dark,[.33*side,-.606,-.84],.262,.153,.024,.009)
    b.box(m,[.33*side,-.606,-.829],.255,.143,.018,.006)
    for(const d of [-1,1])for(const e of [-1,1])
      fastener(b,.33*side+.114*d,-.605+.059*e,-.82)
    if(heavy){
      const x=.248*side
      b.box(iron,[x,-.604,-.819],.05,.094,.017,.005)
      for(const v of [-1,0,1]){
        b.barrel(dark,[x,-.604+.026*v,-.81],.011,.005,.01,12)
        b.barrel(v?steel:amber,[x,-.604+.026*v,-.802],.006,.015,.007,10)
      }
    }
  }
  inserts(b,id)
  for(const p of auxiliary[id])p.round?clock(b,p):boxGauge(b,p)
  if(test||heavy){
    const {y,z,width,height}=display.power
    for(const d of [-1,1]){
      const cx=d*width*.245
      // The lower two dial glasses fit over the live circular instruments
      // in the shared panel atlas. The face itself remains behind the lip.
      const r=height*.463
      b.collar(iron,[cx,y,z+.0005],r+.004,r-.001,.003,40)
      b.collar(test?steel:alloy,[cx,y,z+.0036],r+.002,r-.0005,.0011,40)
      for(const t of [-1,1])fastener(b,d*.117,y+.038*t,z+.001)
    }
  }
  if(test){
    for(const side of [-1,1]){
      b.box(alloy,[side*.174,-.389,-.806],.011,.235,.034,.002)
      for(let i=0;i<4;i++)fastener(b,side*.174,-.297-.061*i,-.789)
    }
  }
  return b
}
