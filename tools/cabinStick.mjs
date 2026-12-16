import * as T from 'three'
import {Assembly,finish} from './cabinBuilder.mjs'
import {stickPivot} from '../src/cabinDimensions.ts'

const iron=finish(0x303134,.58,.53,.66)
const raw=finish(0x807b71,.39,.85,.57)
const rim=finish(0x565855,.44,.68,.58)
const black=finish(0x1b1b1a,.73,.23,.36)
const seal=finish(0x212020,.9,.04,.08)
const rubber=finish(0x35302c,.87,.04,.1)
const cap=finish(0x545450,.67,.21,.13)
const shadow=finish(0x0c0d0e,.96,.02,.01)
const vermilion=finish(0xc94a28,.51,.22,.4)
const ivory=finish(0xd6cbb2,.66,.3,.26)
const brass=finish(0xb59155,.46,.74,.36)
const turn=2*Math.PI

// Successive elliptical sections with independent centres let the shaft
// curve forward and flare under the palm. Coordinates local to the joint.
function loft(b,paint,rows,steps=24){
  const verts=[],faces=[]
  for(const [i,[y,rx,rz=rx,x=0,z=0]] of rows.entries()){
    for(let k=0;k<steps;k++){
      const a=turn*k/steps
      verts.push(x+rx*Math.sin(a),y,z+rz*Math.cos(a))
      if(!i)continue
      const l=(i-1)*steps+k,r=(i-1)*steps+(k+1)%steps
      faces.push(l,r,l+steps,l+steps,r,r+steps)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  g.setIndex(faces)
  g.computeVertexNormals()
  b.add(paint,g)
}

function pedestal(b){
  b.box(black,[0,-.076,0],.205,.127,.218,.023)
  b.box(iron,[0,-.016,0],.214,.024,.221,.009)
  b.box(shadow,[0,-.004,0],.19,.008,.192,.014)
  const up=(coat,x,y,z,r,h,r2=r,n=24)=>b.barrel(coat,[x,y,z],r,h,r2,n,0,0,-Math.PI/2)
  for(const x of [-.079,.079])for(const z of [-.08,.08]){
    up(rim,x,.001,z,.01,.005)
    up(raw,x,.004,z,.006,.003,.0055,6)
    up(shadow,x,.0056,z,.0024,.0005,.0024,6)
  }
  up(iron,0,0,0,.092,.009,.09,36)
  up(raw,0,.005,0,.086,.003,.085,36)
  up(seal,0,.008,0,.081,.006)
  const pleats=[]
  for(let j=0;j<6;j++){
    const y=.009+j*.0135,r=.078-j*.0074
    pleats.push([y,r-.007],[y+.002,r],[y+.006,r+.001],[y+.008,r],[y+.012,r-.013])
  }
  pleats.push([.093,.029],[.098,.028],[.099,.021])
  loft(b,seal,pleats,32)
  up(iron,0,.124,0,.022,.069,.019)
  up(rim,0,.099,0,.026,.005,.025)
  up(raw,0,.104,0,.0227,.004,.0227)
  up(black,0,.137,0,.026,.025,.027)
  up(rim,0,.136,0,.027,.011)
  for(const y of [.13,.142])up(raw,0,y,0,.027,.0012)
  for(let i=0;i<26;i++){
    const t=i*turn/26
    b.box(iron,[.027*Math.sin(t),.136,.027*Math.cos(t)],.002,.008,.001,0,0,0,t)
  }
}

function handle(b){
  loft(b,finish(0x29282a,.84,.13,.13),[
    [.144,.022],[.148,.037,.039,.006,.001],[.151,.046,.047,.011,.002],
    [.158,.048,.047,.011,.001],[.162,.045,.045,.01,.001],
    [.166,.038,.04,.006,.001],[.175,.029,.033,0,.001]
  ])
  loft(b,rim,[[.151,.046,.047,.011,.002],[.153,.0476,.0478,.011,.002]])
  // The rubber sleeve is narrower than the flange and top shell. A flat
  // seam and a broken highlight pick out its curved back in grazing light.
  const section=y=>{
    const t=(y-.168)/.116,arch=Math.sin(t*Math.PI)
    return [y,.028-.004*arch,.034-.003*arch,-.004*arch,.004*arch-.011*t*t]
  }
  const sleeve=[section(.163),section(.17)]
  for(let i=0;i<9;i++){
    const y=.179+.01*i
    const [_,rx,rz,x,z]=section(y)
    sleeve.push([y-.0015,rx,rz,x,z],[y,rx-.0006,rz-.00065,x,z],[y+.001,rx,rz,x,z])
  }
  sleeve.push(section(.271),section(.29))
  loft(b,rubber,sleeve)
  const seam=Array.from({length:12},(_,i)=>{
    const [y,rx,rz,x,z]=section(.168+.009*i)
    return [x+rx*.75,y,z+rz*.66]
  })
  b.cable(black,seam,.0012,16,6)
  b.cable(black,[[-.035,.148,.004],[-.049,.122,.008],[-.047,.091,.01],
    [-.076,.077,.025],[-.083,.04,.034],[-.084,.008,.045]],.0047,24,9)
  b.barrel(rim,[-.084,.006,.045],.008,.01,.007,10,0,0,-Math.PI/2)
}

function crown(b){
  // Canted oval casting. The small grey thumb pad is on its own lobe.
  const outline=[[-.06,-.002],[-.057,.016],[-.048,.024],[-.031,.026],[-.018,.036],
    [.013,.036],[.027,.028],[.034,.017],[.034,-.011],[.023,-.031],
    [.009,-.041],[-.018,-.038],[-.029,-.017],[-.049,-.016]]
  b.plate(black,outline,.014,.057,.006)
  b.plate(rim,outline,.017,.0016,.0033)
  b.plate(iron,outline,.02,.003,.0028)
  b.plate(black,outline.map(([x,y])=>[x*.93,y*.93]),.0215,.002,.001)
  const ring=(x,y,r)=>{
    b.barrel(shadow,[x,y,.023],r+.005,.004,r+.004,24)
    b.barrel(rim,[x,y,.025],r+.0035,.004,r+.002,24)
    b.barrel(black,[x,y,.027],r+.001,.004,r,24)
  }
  ring(-.04,.005,.013)
  b.barrel(vermilion,[-.04,.005,.031],.011,.008,.0105,24)
  b.barrel(vermilion,[-.04,.005,.0354],.0104,.0018,.0088,24)
  b.barrel(ivory,[-.04,.005,.0365],.0035,.0006,.0035,18)
  ring(.004,.006,.019)
  b.barrel(iron,[.004,.006,.034],.012,.014,.016,24)
  b.barrel(cap,[.004,.006,.042],.016,.006,.014,24)
  b.collar(rim,[.004,.006,.0453],.012,.006,-.0008,24)
  b.barrel(black,[.004,.006,.045],.005,.001,.0044,18)
  for(let i=0;i<16;i++){
    const t=i*turn/16
    b.box(i%4?iron:raw,[.004+.014*Math.sin(t),.006+.014*Math.cos(t),.043],
      .002,.004,.004,0,-t)
  }
  b.box(shadow,[-.004,-.025,.025],.027,.017,.008,.004)
  b.box(cap,[-.004,-.025,.029],.022,.013,.009,.002)
  for(const y of [-.028,-.025,-.022])b.box(iron,[-.004,y,.0337],.017,.0012,.001)
  for(const [x,y] of [[.024,.021],[-.02,.021],[.021,-.019]]){
    b.barrel(raw,[x,y,.0225],.003,.002,.0028,9)
    b.barrel(shadow,[x,y,.0236],.0015,.0006,.0015,6)
  }
  b.box(black,[.033,.002,-.009],.014,.032,.038,.005)
  b.box(brass,[.04,.004,-.009],.004,.022,.024,.0018)
  for(const z of [-.016,-.01,-.004])b.box(iron,[.042,.004,z],.001,.017,.002)
  b.box(ivory,[.004,.031,.023],.003,.005,.001)
}

export function stickAssembly(){
  const b=new Assembly()
  b.mounted(new T.Matrix4().makeTranslation(...stickPivot),()=>{
    pedestal(b)
    handle(b)
    b.mounted(new T.Matrix4().makeRotationFromEuler(new T.Euler(-.52,-.09,.07,'YXZ'))
      .setPosition(0,.299,-.012),()=>crown(b))
  })
  return b
}
