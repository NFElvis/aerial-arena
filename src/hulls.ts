import * as T from 'three'
import type {Airframe} from './fleet.ts'
import {exterior,paintExtent} from './outerShape.ts'
import {loft,type Builder,type Pt} from './sculpt.ts'
import {nozzles,rimFactor} from './nozzles.ts'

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
    [exterior.falcon.nose,.014,.014,.039,-.018,-.018,-.019,-.021,-.024,-.026,-.028,-.029],
    [-10.81,.163,.162,.154,.104,.101,.092,.077,.056,.032,.002,-.021],
    [-10.08,.337,.336,.305,.259,.25,.229,.196,.158,.096,.022,-.018],
    [-9.19,.528,.52,.449,.422,.414,.388,.348,.281,.184,.076,.008],
    [-8.32,.697,.682,.569,.585,.577,.54,.468,.394,.263,.111,.03],
    [-7.41,.846,.822,.682,.717,.706,.666,.589,.462,.303,.133,.059],
    [-6.44,.985,.94,.768,.806,.795,.754,.651,.495,.309,.153,.076],
    [-5.62,1.136,1.006,.825,.872,.859,.776,.636,.451,.284,.147,.092],
    [-4.96,1.322,.98,.859,.93,.899,.778,.579,.396,.249,.152,.11],
    [-4.45,1.657,.945,.889,.971,.912,.731,.496,.335,.25,.174,.135],
    [-3.85,2.076,.969,.928,1.019,.936,.695,.464,.366,.302,.224,.158],
    [-3.11,2.329,1.382,.984,1.058,.959,.709,.513,.433,.365,.261,.174],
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
    [exterior.wisp.nose,.014,.014,.095,-.07,-.07,-.071,-.072,-.074,-.076,-.079,-.082],
    [-9.88,.168,.167,.244,.127,.123,.112,.096,.069,.038,-.009,-.045],
    [-8.87,.409,.404,.397,.314,.308,.287,.258,.217,.167,.092,.002],
    [-7.82,.584,.58,.509,.485,.476,.451,.412,.36,.282,.184,.049],
    [-6.84,.731,.723,.586,.634,.622,.592,.536,.468,.374,.247,.079],
    [-5.73,.863,.838,.668,.751,.738,.693,.617,.529,.418,.267,.089],
    [-4.89,.955,.912,.73,.823,.807,.751,.655,.556,.432,.284,.103],
    [-3.98,1.008,.915,.775,.873,.856,.81,.711,.579,.449,.281,.108],
    [-3.11,1.054,.827,.807,.92,.901,.816,.704,.558,.414,.245,.101],
    [-2.56,1.161,.799,.86,.963,.916,.791,.64,.49,.362,.224,.096],
    [-1.89,1.367,.822,.946,1.005,.956,.812,.641,.507,.383,.242,.113],
    [-1.12,1.514,1.216,1.014,1.096,1.018,.868,.68,.531,.398,.256,.107],
    [.28,1.537,1.467,1.043,1.127,1.081,.933,.742,.557,.396,.226,.083],
    [1.836,1.381,1.348,1.005,1.081,1.022,.912,.745,.577,.402,.217,.076],
    [3.47,1.139,1.123,.955,1.003,.969,.902,.764,.626,.467,.246,.05],
    [4.32,1.015,1.012,.931,.963,.947,.894,.808,.705,.564,.352,.055],
    [4.97,.936,.936,.914,.933,.917,.874,.804,.723,.598,.367,.024],
    [5.14,.913,.913,.908,.918,.904,.859,.795,.712,.59,.364,.005]
  ],
  // Long pinched spear and almost straight triangular chines. The crown
  // stays lean through the cockpit and levels out over a very wide delta.
  volt:[
    [exterior.volt.nose,.012,.012,.09,-.07,-.07,-.071,-.072,-.073,-.075,-.077,-.079],
    [-11.68,.203,.202,.216,.101,.098,.091,.079,.063,.037,.006,-.034],
    [-10.43,.404,.403,.358,.283,.276,.256,.223,.178,.128,.07,.009],
    [-9.03,.652,.609,.504,.496,.482,.449,.393,.311,.212,.109,.034],
    [-7.94,.814,.749,.609,.637,.618,.576,.501,.398,.261,.128,.047],
    [-6.85,.968,.893,.699,.747,.733,.678,.584,.458,.298,.143,.068],
    [-5.87,1.18,.976,.771,.827,.806,.721,.589,.401,.244,.144,.086],
    [-5.17,1.426,1.022,.812,.875,.833,.721,.513,.326,.213,.143,.103],
    [-4.55,1.783,1.042,.836,.919,.855,.671,.447,.303,.226,.166,.128],
    [-3.68,2.131,1.214,.86,.978,.898,.681,.437,.345,.28,.199,.136],
    [-2.85,2.302,1.691,.887,1.008,.941,.732,.529,.45,.329,.225,.152],
    [-1.13,2.419,2.222,.901,.949,.911,.816,.764,.657,.448,.254,.164],
    [.842,2.538,2.426,.92,.837,.862,.929,.945,.79,.516,.262,.165],
    [2.80,2.515,2.422,.933,.69,.803,1.004,1.074,.923,.625,.307,.154],
    [4.47,2.443,2.386,.942,.576,.737,1.011,1.072,.982,.727,.387,.14],
    [5.67,2.421,2.352,.892,.51,.76,.998,1.021,.939,.745,.479,.131],
    [6.431,2.219,2.217,.834,.36,.685,.91,.948,.91,.782,.493,.103],
    [7.124,2.165,2.162,.749,.286,.569,.793,.829,.811,.681,.376,.058]
  ],
  // Full-bodied twin-boom silhouette with a pronounced crown and broad,
  // softly curved shoulders. The two outboard spines are separate fairings.
  orca:[
    [exterior.orca.nose,.016,.016,.117,-.084,-.084,-.086,-.088,-.09,-.092,-.095,-.101],
    [-9.06,.242,.239,.289,.155,.151,.135,.115,.091,.055,.014,-.047],
    [-8.12,.531,.523,.493,.421,.41,.391,.351,.292,.227,.135,.017],
    [-7.27,.731,.706,.652,.627,.617,.578,.533,.461,.362,.223,.059],
    [-6.18,.936,.911,.815,.808,.787,.745,.68,.579,.435,.284,.102],
    [-5.21,1.149,1.073,.931,.968,.947,.877,.773,.623,.469,.288,.131],
    [-4.48,1.399,1.129,1.008,1.091,1.053,.919,.761,.595,.427,.267,.151],
    [-3.84,1.828,1.082,1.062,1.18,1.116,.912,.706,.548,.431,.291,.183],
    [-3.33,2.248,1.074,1.107,1.254,1.158,.927,.711,.565,.449,.329,.211],
    [-2.42,2.56,1.567,1.148,1.352,1.238,.984,.772,.636,.507,.367,.249],
    [-1.19,2.694,2.356,1.156,1.418,1.317,1.099,.911,.737,.561,.363,.269],
    [.429,2.759,2.588,1.139,1.353,1.309,1.188,1.054,.842,.55,.34,.273],
    [2.187,2.708,2.578,1.11,1.121,1.17,1.212,1.167,.988,.647,.378,.268],
    [3.61,2.51,2.434,1.067,.828,.983,1.118,1.162,1.104,.807,.49,.223],
    [4.887,2.417,2.384,1.05,.687,.911,1.096,1.122,1.047,.876,.562,.172],
    [5.6,2.287,2.266,1.024,.49,.819,1.027,1.084,1.035,.87,.551,.125],
    [6.148,2.21,2.203,.973,.344,.69,.962,1.035,.98,.835,.525,.071]
  ],
  // Forward swept wings and canted fins: high forebody, wasp-waist aft
  // of the canards, then two very visible ridges and a low central saddle.
  raven:[
    [exterior.raven.nose,.012,.012,.098,-.077,-.077,-.078,-.079,-.081,-.083,-.085,-.087],
    [-11.49,.213,.212,.231,.132,.128,.116,.099,.081,.055,.018,-.03],
    [-10.56,.421,.41,.382,.316,.309,.294,.25,.211,.156,.084,.013],
    [-9.43,.613,.595,.524,.494,.488,.449,.394,.327,.231,.122,.032],
    [-8.39,.791,.748,.625,.638,.623,.578,.51,.41,.299,.161,.054],
    [-7.23,.936,.897,.722,.755,.737,.692,.597,.478,.355,.201,.082],
    [-6.14,1.052,.964,.787,.852,.831,.763,.662,.526,.376,.222,.099],
    [-5.06,1.155,1.036,.837,.92,.894,.795,.659,.514,.367,.219,.112],
    [-4.01,1.247,1.024,.873,.978,.929,.791,.595,.459,.337,.206,.117],
    [-3.19,1.348,.966,.909,1.006,.957,.798,.585,.431,.322,.204,.133],
    [-2.37,1.591,.952,.951,1.046,.97,.793,.59,.459,.35,.231,.15],
    [-1.52,1.982,1.403,.981,1.096,.997,.83,.677,.55,.433,.292,.184],
    [-.52,2.374,2.176,.996,1.022,.97,.938,.877,.708,.528,.377,.226],
    [.604,2.679,2.506,.994,.848,.86,1.031,1.074,.901,.684,.441,.244],
    [1.62,2.714,2.58,.976,.638,.755,1.047,1.135,.997,.719,.454,.245],
    [2.714,2.653,2.523,.957,.474,.622,.991,1.126,1.027,.786,.478,.229],
    [3.807,2.529,2.437,.95,.383,.608,.964,1.076,1.012,.804,.479,.21],
    [4.737,2.421,2.389,.928,.415,.681,.977,1.021,.964,.783,.486,.203],
    [5.347,2.323,2.311,.899,.326,.626,.899,.962,.925,.759,.466,.128],
    [5.921,2.21,2.21,.826,.207,.492,.815,.892,.841,.723,.456,.081]
  ]
}

type XY=[number,number]
export const tailStation=(id:Airframe)=>shapes[id].at(-1)![0]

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
  // At the cheek the shelf turns in sharply above the dark recess. Rolling
  // the full width down into the belly would visibly slice through its rim.
  const recess=T.MathUtils.smoothstep(width-keel,.072,.31)*(1-T.MathUtils.smoothstep(row[0],-2,-.3))
  half.push([width*.996,edge-lip],[keel*.945,edge*.66-(.177-.164*recess)*d],[keel*.821,-.554*d],
    [keel*.663,-.824*d],[keel*.49,-(single?.896:.968)*d],
    [keel*.334,-(single?.947:.984-.086*t)*d],[keel*.171,-(single?.985:.996-.233*t)*d],[0,-d*centre])
  return half
}

// End the skin on a rolled rim around the engine instead of pushing a
// circular collar through a generic belly. Use the existing ring topology
// (14 upper intervals, 8 lower) so the keel UVs and closure stay continuous.
function tailRim(id:Airframe):XY[]{
  const {x,y,width,height,power}=nozzles[id]
  const w=x?width*1.018:shapes[id].at(-1)![1],h=x?height*1.018:w
  const arc=(angle:number):XY=>{
    const a=Math.cos(angle),b=Math.sin(angle),k=rimFactor(a,b,power)
    return [x+w*a*k,y+h*b*k]
  }
  const ring:XY[]=[]
  if(x){
    // The inner edges merge into a thin, swept centre saddle.
    ring.push([0,.052],[(x-w)*.71,.064])
    for(let i=0;i<13;i++)ring.push(arc(Math.PI*.97*(1-i/12)))
    // Closely sample both lower corners of the flatter exhausts.
    const lower=power>2?[.016,.184,.288,.5,.712,.816,.976]:[.016,.176,.336,.496,.656,.816,.976]
    for(const t of lower)ring.push(arc(-Math.PI*t))
    ring.push([0,0])
  }else{
    for(let i=0;i<=14;i++)ring.push(arc((14-i)*Math.PI/28))
    for(let i=0;i<8;i++)ring.push(arc(-Math.PI*(.01+.07*i)))
    ring[0][0]=ring[22][0]=0
  }
  return ring
}

// The two free strips below the fin and cowl hold a continuous underside.
// Use an authored hull station as the join, never cut through a triangle.
export function keelSheets(id:Airframe){
  const rows=shapes[id],join=rows.find(r=>r[0]>=-3.3)![0]
  return [
    {left:18,top:272,width:222,height:248,from:rows[0][0],to:join},
    {left:784,top:272,width:222,height:248,from:join,to:rows.at(-1)![0]}
  ]
}

// Keep the original hull and its averaged normals. Only the chine and one
// joining ring need split UVs; atlas seams must not turn into lighting seams.
function unwrap(id:Airframe,rows:number[][],stride:number,p:number[],indices:number[]){
  const mesh=new T.BufferGeometry()
  mesh.setAttribute('position',new T.Float32BufferAttribute(p,3));mesh.setIndex(indices)
  mesh.computeVertexNormals()
  const normal=Array.from(mesh.attributes.normal.array),uv:number[]=[]
  const {width,length,start}=paintExtent(id)
  for(let i=0;i<p.length;i+=3)uv.push(.5+p[i]/width,1-(p[i+2]-start-p[i+1]*.09)/length)
  const sheets=keelSheets(id),join=sheets[0].to,chine=15,middle=stride/2
  for(const [side,sheet] of sheets.entries()){
    const copies=new Map<number,number>()
    const develop=(k:number)=>{
      const prior=copies.get(k)
      if(prior!==undefined)return prior
      const z=rows[Math.floor(k/stride)][0],j=k%stride
      let n=k
      if(j===chine||j===stride-chine||side&&z===join){
        n=p.length/3
        p.push(p[k*3],p[k*3+1],p[k*3+2])
        normal.push(normal[k*3],normal[k*3+1],normal[k*3+2])
      }
      const u=.5+.5*(middle-j)/(middle-chine),v=(z-sheet.from)/(sheet.to-sheet.from)
      uv[n*2]=(sheet.left+sheet.width*u)/1024
      uv[n*2+1]=1-(sheet.top+sheet.height*v)/1280
      copies.set(k,n)
      return n
    }
    for(let i=1;i<rows.length;i++){
      if(rows[i][0]<=sheet.from||rows[i][0]>sheet.to)continue
      // Each ring contributes six element indices per panel in winding order.
      for(let f=6*((i-1)*stride+chine);f<6*(i*stride-chine);f++)indices[f]=develop(indices[f])
    }
  }
  mesh.setIndex(indices)
  mesh.setAttribute('position',new T.Float32BufferAttribute(p,3))
  mesh.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
  mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  return mesh
}

export function fuselage(id:Airframe,b:Builder){
  const stations=shapes[id]
  const dense=loft(stations,b.display?2:1)
  const rings=dense.map(row=>section(row,id==='wisp'))
  const end=rings[0].length-1,stride=2*end
  const p:number[]=[],indices:number[]=[]
  // Feather the centre saddle into a shallow trailing keel. A straight
  // planar cutoff would show up as a dark rectangle in the chase camera.
  const reach={falcon:.916,volt:1.176,orca:.986,raven:1.109,wisp:0}[id]
  const reveal=nozzles[id].x-nozzles[id].width
  const aft=dense.at(-1)![0],rim=tailRim(id)
  for(let i=0;i<rings.length;i++){
    const z=dense[i][0],ring=rings[i]
    const tail=T.MathUtils.smoothstep(z,aft-1.68,aft)
    if(tail)for(let j=0;j<ring.length;j++){
      const v=ring[j],to=rim[j]
      v[0]=T.MathUtils.lerp(v[0],to[0],tail)
      v[1]=T.MathUtils.lerp(v[1],to[1],tail)
    }
    for(let j=0;j<stride;j++){
      const [x,y]=ring[j<=end?j:stride-j]
      const depth=tail*reach*(1-T.MathUtils.smoothstep(x,reveal*.48,reveal+.085))
      p.push(j<=end?x:-x,y,z+depth)
      if(!i)continue
      const a=(i-1)*stride+j,c=(i-1)*stride+(j+1)%stride
      indices.push(a,a+stride,c,c,a+stride,c+stride)
    }
  }
  b.add(unwrap(id,dense,stride,p,indices),b.paint)
  // Radome lock ring. Sample both edges at their real longitudinal
  // stations; the nearest sampled hull row can lie ahead of the seam.
  const cap=exterior[id].cap
  function contour(z:number,j:number,offset:number){
    const k=Math.max(1,dense.findIndex(row=>row[0]>=z)),u=(z-dense[k-1][0])/(dense[k][0]-dense[k-1][0])
    const a=((k-1)*stride+j)*3,c=a+stride*3
    const x=T.MathUtils.lerp(p[a],p[c],u),y=T.MathUtils.lerp(p[a+1],p[c+1],u)
    const f=1+offset/Math.max(.05,Math.hypot(x,y))
    return [x*f,y*f,z]
  }
  function band(z:number,dz:number,m:T.Material){
    const points:number[]=[],faces:number[]=[]
    for(let j=0;j<stride;j++){
      const i=j*2,k=(i+2)%(2*stride)
      points.push(...contour(z,j,.006),...contour(z+dz,j,.011))
      faces.push(i,i+1,k,k,i+1,k+1)
    }
    const ring=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(points,3))
    ring.setIndex(faces);ring.computeVertexNormals()
    b.add(ring,m)
  }
  // The optional outer trim sits on the closed shell. Geometry-only
  // builders that sample the bare shell have no metal materials.
  if(b.black&&b.titanium){
    band(cap-.022,.04,b.black)
    band(cap+.018,.021,b.titanium)
  }
  if(b.display){
    // Narrow conductive strips run lengthwise over the dielectric nose.
    // Stop both at the lock ring and short of the very tip.
    for(const j of [0,7,13,18,26,31,37]){
      const rows=dense.filter(row=>row[0]>dense[0][0]+.58&&row[0]<cap-.065)
      const points=[...rows.map(row=>row[0]),cap-.041].map(z=>new T.Vector3(...contour(z,j,.003)))
      if(points.length>2)b.add(new T.TubeGeometry(new T.CatmullRomCurve3(points),24,.006,5),b.titanium)
    }
    for(const side of [-1,1])for(const [i,row] of dense.entries()){
      const z=row[0]
      if(z<cap+.08||z>cap+2.8||i%2)continue
      const [x,y]=rings[i][11]
      b.add(new T.SphereGeometry(.014,8,5).translate(side*x,y,z),b.titanium)
    }
    // Recessed static ports on the cheek, behind the dielectric joint.
    for(const side of [-1,1])for(const d of [.24,.315,.39]){
      const [x,y,z]=contour(cap+d,13,.005)
      b.add(new T.CylinderGeometry(.025,.025,.013,10).rotateZ(Math.PI/2).translate(side*x,y,z),b.trim)
      b.add(new T.CylinderGeometry(.012,.012,.019,8).rotateZ(Math.PI/2).translate(side*x,y,z),b.black)
    }
  }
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
    geo.setIndex(tri);b.add(geo,b.edge)
    // The far hull can skip alternate stations, but must end at the same
    // engine shoulders and swept centreline as the close-up mesh.
    if(i)b.outline(stations.filter((_,k)=>k%2===0||k===stations.length-1).map(([z,w,,d,h])=>
      [z,w,(h+d)*.5,(h-d)*.5]),geo)
  }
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
  const start=exterior[id].cap+.01
  const cheek:Pt[][]=[]
  for(const [i,[z]] of dense.entries()){
    if(z<start||z>start+2.75)continue
    cheek.push(rings[i].slice(9,19).map(([x,y])=>[x+.008,y+.002,z]))
  }
  return {top,cheek}
}

// Contoured fillets above the five pairs of shoulders. They grow out of
// the sampled hull and disappear into it at both ends. The same stations
// provide the corresponding flanking seam in the paint atlas.
// [longitudinal station, lateral centre, half-width, relief]
export const shoulders:Record<Airframe,number[][]>={
  falcon:[[-4.31,1.41,.083,-.016],[-3.72,1.59,.216,.084],[-2.84,1.717,.298,.112],
    [-1.68,1.872,.389,.105],[.159,1.983,.29,.067],[1.835,2.063,.12,-.024]],
  wisp:[[-2.46,.864,.086,-.018],[-1.92,.914,.199,.11],[-1.31,1.044,.218,.126],
    [-.114,1.113,.195,.081],[1.526,1.002,.159,.061],[2.517,.882,.087,-.016]],
  volt:[[-5.21,1.08,.063,-.015],[-4.192,1.434,.217,.066],[-3.427,1.611,.267,.112],
    [-1.41,1.772,.261,.128],[.679,1.856,.235,.074],[2.28,1.936,.088,-.016]],
  orca:[[-3.481,1.359,.112,-.022],[-2.969,1.525,.341,.101],[-2.111,1.742,.413,.139],
    [-.543,1.843,.438,.156],[1.432,2.015,.207,.092],[2.864,2.056,.169,-.018]],
  raven:[[-2.17,1.185,.107,-.022],[-1.39,1.37,.226,.095],[-.688,1.564,.233,.122],
    [.24,1.873,.296,.135],[1.109,1.954,.264,.071],[2.117,1.993,.146,-.03]]
}

// Shared painted and raised details. The ridge tucks under the canopy and
// dies into the saddle; each vent follows a different shoulder slope.
export const panels={
  falcon:{spine:[-3.171,.332,4.61,.089],vent:[1.34,1.265,.248,7,.28]},
  wisp:{spine:[-3.231,.239,1.69,.052],vent:[.641,-.45,.132,4,.18]},
  volt:{spine:[-3.982,.266,4.942,.069],vent:[1.233,.918,.185,8,.54]},
  orca:{spine:[-2.198,.404,3.812,.102],vent:[1.393,1.72,.272,6,.09]},
  raven:{spine:[-4.011,.301,2.81,.072],vent:[1.351,1.15,.239,6,-.35]}
}
export function ridge(id:Airframe){
  const [a,w,c,h]=panels[id].spine
  return loft([[a,.54*w,.01],[a+.29,.98*w,h*.63],[-.54,w,h*.97],[.23,w*.91,h],
    [c*.486,w*.788,h*.782],[c*.81,w*.414,h*.31],[c,w*.078,.002]])
}
