import * as T from 'three'
import type {Airframe} from './fleet.ts'
import {noses} from './planform.ts'
import {loft,type Builder,type Pt} from './sculpt.ts'

// Artist's half-sections in local game coordinates. A single continuous skin
// from tip to tail avoids burying several intersecting cylinders in each wing.
// Each row: z, half breadth at chine, breadth under the shelf, belly depth,
// then eight elevations across the upper skin. The shelf can turn in below
// the shoulder without carrying that width down the entire side of the body.
type Row=[number,number,number,number,number,number,number,number,number,number,number,number]
const span=[0,.175,.35,.50,.63,.765,.918,1]
const shapes:Record<Airframe,Row[]>={
  // Broad, low diamond forebody; the dorsal ridge divides gradually into two
  // shoulders above the dark, flat tail. Derived from our own A-01 art study.
  falcon:[
    [-10,.014,.014,.039,-.018,-.018,-.019,-.021,-.024,-.026,-.028,-.029],
    [-9.72,.172,.172,.165,.112,.109,.098,.084,.059,.033,.002,-.026],
    [-9.20,.351,.35,.31,.271,.264,.243,.205,.161,.099,.024,-.019],
    [-8.30,.623,.618,.50,.492,.479,.451,.399,.331,.243,.081,.012],
    [-7.54,.817,.801,.66,.657,.638,.598,.532,.429,.301,.117,.035],
    [-6.70,1.024,.982,.76,.779,.766,.725,.624,.483,.322,.140,.067],
    [-5.91,1.226,1.073,.82,.848,.834,.787,.643,.450,.284,.141,.086],
    [-5.12,1.439,1.111,.86,.893,.884,.782,.575,.381,.246,.155,.102],
    [-4.75,1.625,1.085,.88,.924,.897,.764,.511,.342,.247,.174,.115],
    [-4.38,2.008,1.04,.91,.95,.909,.691,.475,.358,.291,.214,.155],
    [-3.62,2.273,1.108,.97,1.007,.929,.68,.468,.387,.313,.219,.164],
    [-2.74,2.47,1.77,1.01,1.077,.973,.714,.538,.476,.398,.266,.182],
    [-1.90,2.581,2.19,1.044,1.088,1.014,.781,.672,.588,.498,.321,.191],
    [-.50,2.658,2.489,1.036,1.055,.974,.866,.823,.754,.608,.392,.207],
    [.85,2.68,2.566,1.026,.946,.922,.934,.955,.868,.678,.441,.215],
    [1.95,2.637,2.524,.99,.85,.875,.98,1.025,.927,.711,.442,.216],
    [3.04,2.574,2.521,.938,.711,.799,.993,1.052,.961,.74,.439,.211],
    [4.18,2.48,2.445,.867,.577,.706,.953,1.009,.919,.731,.446,.176],
    [4.68,2.38,2.361,.834,.512,.676,.89,.932,.871,.677,.388,.16],
    [5.22,2.304,2.295,.763,.429,.623,.813,.851,.797,.596,.329,.135],
    [5.64,2.236,2.212,.652,.36,.533,.699,.733,.7,.53,.329,.115],
    [6.078,2.188,2.148,.573,.252,.447,.622,.656,.643,.549,.378,.088]
  ],
  // Narrow oval keel and high rounded back, tapering into one circular tail.
  wisp:[
    [-8.76,.014,.014,.095,-.07,-.07,-.071,-.072,-.074,-.076,-.079,-.082],
    [-8.10,.224,.225,.292,.14,.137,.127,.111,.085,.051,.002,-.059],
    [-7.32,.462,.459,.444,.34,.334,.313,.287,.241,.188,.113,.018],
    [-6.39,.677,.675,.588,.541,.532,.508,.467,.414,.33,.221,.059],
    [-5.45,.844,.82,.675,.725,.709,.677,.62,.55,.442,.302,.114],
    [-4.78,.942,.912,.736,.811,.795,.744,.682,.597,.478,.322,.13],
    [-3.91,1.067,.98,.787,.885,.871,.815,.717,.598,.451,.276,.112],
    [-3.11,1.312,1.031,.863,.936,.91,.811,.659,.485,.34,.211,.106],
    [-2.57,1.655,1.136,.947,1.002,.968,.801,.56,.393,.296,.199,.103],
    [-1.83,1.795,1.366,1.09,1.137,1.077,.873,.615,.468,.332,.203,.106],
    [-.72,1.81,1.605,1.147,1.245,1.168,.947,.711,.546,.393,.231,.089],
    [.65,1.682,1.62,1.109,1.211,1.15,.978,.737,.546,.382,.219,.076],
    [2.03,1.49,1.453,1.037,1.158,1.1,.957,.77,.585,.394,.199,.072],
    [3.47,1.278,1.258,1.014,1.125,1.081,.991,.823,.66,.475,.248,.05],
    [4.32,1.148,1.139,1.057,1.097,1.075,1.011,.921,.803,.641,.396,.071],
    [4.97,1.085,1.085,1.061,1.087,1.069,1.015,.932,.838,.696,.427,.031],
    [5.14,1.055,1.05,1.031,1.054,1.038,.987,.910,.811,.671,.421,.022]
  ],
  // Long pinched spear and almost straight triangular chines. The crown
  // stays lean through the cockpit and levels out over a very wide delta.
  volt:[
    [-12.65,.012,.012,.09,-.07,-.07,-.071,-.072,-.073,-.075,-.077,-.079],
    [-11.68,.208,.206,.218,.105,.102,.093,.081,.063,.037,.006,-.034],
    [-10.43,.429,.416,.362,.293,.288,.27,.235,.184,.132,.071,.009],
    [-9.03,.7,.652,.523,.508,.495,.458,.398,.318,.217,.112,.039],
    [-7.94,.872,.795,.642,.651,.635,.587,.512,.411,.274,.133,.051],
    [-6.85,1.048,.916,.736,.787,.768,.704,.597,.471,.312,.154,.076],
    [-5.87,1.343,.974,.804,.864,.842,.742,.564,.389,.24,.149,.095],
    [-5.17,1.739,1.032,.84,.891,.85,.711,.475,.311,.206,.146,.104],
    [-4.55,2.051,1.074,.86,.935,.861,.654,.434,.306,.218,.177,.131],
    [-3.68,2.249,1.264,.875,1.001,.916,.677,.418,.333,.275,.192,.14],
    [-2.85,2.43,1.776,.894,1.047,.951,.728,.508,.421,.328,.238,.164],
    [-1.13,2.694,2.345,.917,1.013,.935,.793,.668,.562,.436,.275,.173],
    [.842,2.82,2.542,.933,.928,.917,.863,.814,.67,.48,.292,.171],
    [2.80,2.755,2.549,.944,.792,.859,.972,.969,.808,.566,.325,.166],
    [4.47,2.67,2.498,.932,.63,.791,1.019,1.035,.876,.646,.396,.15],
    [5.67,2.421,2.352,.892,.51,.76,.998,1.021,.939,.745,.479,.131],
    [6.431,2.219,2.217,.834,.36,.685,.91,.948,.91,.782,.493,.103],
    [7.124,2.165,2.162,.749,.286,.569,.793,.829,.811,.681,.376,.058]
  ],
  // Full-bodied twin-boom silhouette with a pronounced crown and broad,
  // softly curved shoulders. The two outboard spines are separate fairings.
  orca:[
    [-9.65,.016,.016,.117,-.084,-.084,-.086,-.088,-.09,-.092,-.095,-.101],
    [-9.06,.326,.324,.349,.204,.199,.186,.165,.132,.088,.025,-.043],
    [-8.12,.666,.668,.636,.521,.512,.481,.439,.376,.286,.171,.019],
    [-7.27,.889,.871,.811,.768,.756,.717,.651,.574,.456,.294,.081],
    [-6.18,1.143,1.083,.962,.971,.956,.899,.836,.72,.549,.345,.128],
    [-5.21,1.438,1.261,1.035,1.13,1.1,1.016,.885,.72,.505,.306,.153],
    [-4.48,1.743,1.321,1.081,1.213,1.169,1.027,.789,.601,.438,.273,.156],
    [-3.84,2.233,1.413,1.116,1.293,1.206,.943,.683,.532,.431,.295,.194],
    [-3.33,2.547,1.512,1.157,1.375,1.263,.968,.726,.562,.462,.341,.226],
    [-2.42,2.816,1.832,1.192,1.548,1.36,1.019,.78,.649,.527,.393,.264],
    [-1.19,3.007,2.436,1.179,1.56,1.443,1.186,.944,.779,.628,.473,.294],
    [.429,3.07,2.76,1.148,1.469,1.393,1.236,1.042,.853,.669,.493,.32],
    [2.187,2.966,2.756,1.105,1.227,1.23,1.191,1.094,.948,.753,.525,.317],
    [3.61,2.717,2.592,1.063,.886,1.034,1.116,1.14,1.042,.844,.545,.246],
    [4.887,2.417,2.384,1.05,.687,.911,1.096,1.122,1.047,.876,.562,.172],
    [5.6,2.287,2.266,1.024,.49,.819,1.027,1.084,1.035,.87,.551,.125],
    [6.148,2.21,2.203,.973,.344,.69,.962,1.035,.98,.835,.525,.071]
  ],
  // Forward swept wings and canted fins: high forebody, wasp-waist aft
  // of the canards, then two very visible ridges and a low central saddle.
  raven:[
    [-10.15,.012,.012,.098,-.077,-.077,-.078,-.079,-.081,-.083,-.085,-.087],
    [-9.44,.24,.239,.265,.147,.143,.132,.113,.093,.063,.022,-.031],
    [-8.5,.483,.467,.439,.359,.351,.327,.283,.238,.177,.097,.019],
    [-7.69,.697,.672,.585,.531,.521,.487,.431,.362,.269,.137,.039],
    [-6.71,.914,.869,.703,.692,.679,.632,.561,.455,.338,.184,.057],
    [-5.84,1.132,1.017,.79,.813,.794,.731,.636,.514,.382,.221,.093],
    [-4.76,1.386,1.125,.873,.919,.892,.791,.644,.495,.365,.232,.128],
    [-3.92,1.694,1.192,.938,.981,.936,.784,.589,.423,.302,.201,.132],
    [-3.29,1.926,1.283,.977,1.064,.99,.781,.541,.4,.314,.211,.144],
    [-2.53,2.074,1.531,1.025,1.154,1.049,.808,.598,.466,.361,.243,.158],
    [-1.74,2.291,1.915,1.04,1.208,1.072,.84,.671,.544,.418,.293,.194],
    [-.52,2.69,2.43,1.027,1.162,1.027,.953,.866,.725,.549,.384,.243],
    [1.17,2.877,2.641,1.002,.943,.952,1.042,1.012,.87,.68,.453,.269],
    [2.617,2.755,2.564,.981,.7,.834,1.062,1.092,.99,.745,.487,.252],
    [3.807,2.587,2.467,.945,.493,.747,1.023,1.091,.982,.755,.502,.228],
    [4.737,2.421,2.389,.928,.415,.681,.977,1.021,.964,.783,.486,.203],
    [5.347,2.323,2.311,.899,.326,.626,.899,.962,.925,.759,.466,.128],
    [5.921,2.21,2.21,.826,.207,.492,.815,.892,.841,.723,.456,.081]
  ]
}

type XY=[number,number]
function section(row:number[],single:boolean):XY[]{
  const [,width,keel,d,...y]=row
  // Subdivide the upper surface with tangent midpoints; keep a crisp two-
  // point radius on the chine. Mirror around both centreline vertices.
  const half:XY[]=[[0,y[0]]]
  const slope=(i:number)=>i===0?0:i===7?y[7]-y[6]:(y[i+1]-y[i-1])*.5
  for(let i=1;i<span.length;i++){
    half.push([.5*(span[i-1]+span[i])*width,.5*(y[i-1]+y[i])+.125*(slope(i-1)-slope(i))])
    half.push([span[i]*width,y[i]])
  }
  const edge=y[7],t=T.MathUtils.smoothstep(row[0],-5,1)
  const centre=single?1:.997-.31*t
  const lip=Math.min(.041,width*.019)
  half.push([width*.996,edge-lip],[keel*.945,edge*.66-.177*d],[keel*.821,-.554*d],
    [keel*.663,-.824*d],[keel*.49,-(single?.896:.968)*d],
    [keel*.334,-(single?.947:.984-.086*t)*d],[keel*.171,-(single?.985:.996-.233*t)*d],[0,-d*centre])
  return half
}

export function fuselage(id:Airframe,b:Builder){
  const stations=shapes[id]
  const dense=loft(stations)
  const rings=dense.map(row=>section(row,id==='wisp'))
  const end=rings[0].length-1,stride=2*end
  const p:number[]=[],indices:number[]=[]
  // Feather the centre saddle into a shallow trailing keel. A straight
  // planar cutoff would show up as a dark rectangle in the chase camera.
  const [reach,reveal]={falcon:[.916,.434],volt:[1.176,.254],orca:[.986,.224],
    raven:[1.109,.392],wisp:[0,0]}[id]
  const aft=dense.at(-1)![0]
  for(let i=0;i<rings.length;i++){
    const z=dense[i][0],ring=rings[i]
    for(let j=0;j<stride;j++){
      const [x,y]=ring[j<=end?j:stride-j]
      const tail=reach?T.MathUtils.smoothstep(z,aft-1.68,aft):0
      const close=tail*(1-T.MathUtils.smoothstep(x,reveal,reveal+.467))
      const depth=tail*reach*(1-T.MathUtils.smoothstep(x,0,reveal+.617))
      p.push(j<=end?x:-x,T.MathUtils.lerp(y,.026,close*.923),z+depth)
      if(!i)continue
      const a=(i-1)*stride+j,c=(i-1)*stride+(j+1)%stride
      indices.push(a,a+stride,c,c,a+stride,c+stride)
    }
  }
  const mesh=new T.BufferGeometry()
  mesh.setAttribute('position',new T.Float32BufferAttribute(p,3));mesh.setIndex(indices)
  mesh.computeVertexNormals();b.add(mesh,b.paint)
  // Stitch the upper and lower contours locally. A planar triangulation
  // would bridge the centre notch and overlap the glowing rings behind it.
  for(const i of [0,rings.length-1]){
    const cut=p.slice(i*stride*3,(i+1)*stride*3)
    const tri:number[]=[]
    for(const side of [-1,1]){
      const vertex=(k:number)=>side>0?k:(stride-k)%stride
      let u=0,l=end
      while(u!==l){
        const a=vertex(u),c=vertex(l)
        if(l-u===1)break
        const next=rings[i][u+1][0]<rings[i][l-1][0]?vertex(++u):vertex(--l)
        if((i===0)===(side>0))tri.push(a,next,c)
        else tri.push(a,c,next)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(cut,3))
    geo.setIndex(tri);b.add(geo,i===0?b.edge:b.titanium)
  }
  // Keep LOD costs proportional to silhouette, not to the number of detail
  // rings. In particular the twin-boom variant still has just one far mesh.
  b.outline(stations.filter((_,i)=>i%2===0||i===stations.length-1).map(([z,w,,d,h])=>
    [z,w,(h+d)*.5,(h-d)*.5]))
  const top=(x:number,z:number)=>{
    z=T.MathUtils.clamp(z,dense[0][0],aft)
    const i=Math.max(1,dense.findIndex(r=>r[0]>=z))
    const sample=(ring:XY[])=>{
      const j=ring.findIndex(p=>p[0]>=Math.abs(x))
      if(j<0)return ring[14][1]
      if(j===0)return ring[0][1]
      const [a,y]=ring[j-1],[c,v]=ring[j]
      return T.MathUtils.lerp(y,v,(Math.abs(x)-a)/(c-a))
    }
    return T.MathUtils.lerp(sample(rings[i-1]),sample(rings[i]),(z-dense[i-1][0])/(dense[i][0]-dense[i-1][0]))
  }
  // Decals conform to the cheek, not an ellipse floating outside the hull.
  const start=noses[id]+(id==='volt'?3.54:2.36)
  const cheek:Pt[][]=[]
  for(const [i,[z]] of dense.entries()){
    if(z<start||z>start+2.75)continue
    cheek.push(rings[i].slice(9,19).map(([x,y])=>[x+.008,y+.002,z]))
  }
  return {top,cheek}
}

// Shared painted and raised details. The ridge tucks under the canopy and
// dies into the saddle; each vent follows a different shoulder slope.
export const panels={
  falcon:{spine:[-2.22,.382,4.46,.112],vent:[1.34,1.265,.248,7,.28]},
  wisp:{spine:[-1.87,.264,1.59,.064],vent:[.686,-.56,.143,4,.18]},
  volt:{spine:[-3.24,.291,5.33,.081],vent:[1.286,.918,.185,8,.54]},
  orca:{spine:[-1.918,.478,4.02,.116],vent:[1.456,1.82,.276,6,.09]},
  raven:{spine:[-2.163,.386,3.91,.093],vent:[1.367,1.289,.237,6,-.26]}
}
export function ridge(id:Airframe){
  const [a,w,c,h]=panels[id].spine
  return loft([[a,.54*w,.01],[a+.29,.98*w,h*.63],[-.54,w,h*.97],[.23,w*.91,h],
    [c*.486,w*.788,h*.782],[c*.81,w*.414,h*.31],[c,w*.078,.002]])
}
