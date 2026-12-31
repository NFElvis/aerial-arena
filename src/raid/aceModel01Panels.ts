import * as T from 'three'
import {atStation,xfUV} from './aceModelPanels.ts'
import {X01_Tail,X01_Wing} from './aceModel01Layout.ts'

// 40 × 45 metre orthographic atlas projected before the pivots are moved.
export const relicUV=(u:number,v:number):[number,number]=>[.5+(u-.5)*.512,1-((1-v)*25.6+9.25)/45]
export function callsignTag(u:number,v:number):[number,number]{
  const [x,y]=xfUV(-19+10*u,-23+1.73*v)
  return [x,y]
}
type P=[number,number]
type C=CanvasRenderingContext2D
const steel='#474e5a',pale='#bbbdb8',oxide='#8d392e',graphite='#242a33'
function texture(ctx:C,srgb=true){
  const t=new T.CanvasTexture(ctx.canvas)
  if(srgb)t.colorSpace=T.SRGBColorSpace
  t.anisotropy=8
  return t
}
function badge(g:C,x:number,y:number,s:number){
  g.save();g.translate(x,y);g.scale(s,s)
  g.fillStyle=pale;g.font='italic 900 1px Arial';g.textAlign='center'
  g.fillText('01',0,0)
  g.fillStyle=graphite;g.fillRect(-.76,-.355,1.5,.076)
  g.rotate(-.34);g.fillStyle='#251f21';g.fillRect(-.77,-.29,1.62,.12)
  g.fillStyle=oxide;g.fillRect(-.77,-.298,1.62,.067)
  g.restore()
}
export function relicPanels(){
  function surface(color:string,reduce=1){
    const c=document.createElement('canvas')
    c.width=2048/reduce;c.height=2304/reduce
    const g=c.getContext('2d')!,scale=51.2/reduce
    g.fillStyle=color;g.fillRect(0,0,c.width,c.height)
    g.setTransform(scale,0,0,scale,c.width*.5,24*scale)
    g.lineJoin='bevel'
    return g
  }
  // RGB finish map, packed at paint time. R is contact darkening, G the
  // original roughness channel and B the amount of bare alloy. A single
  // texture read drives all three properties on the moving wing and hull.
  const top=surface('#414650'),bottom=surface('#535862',2),height=surface('#808080'),finish=surface('#ffa882',2)
  const surfaces=[top,bottom,height,finish]
  let state=4915
  const rand=()=>((state=Math.imul(state,1664525)+1013904223)>>>0)/4294967296
  function path(g:C,p:P[]){
    g.beginPath()
    for(const [x,y] of p)g.lineTo(x,y)
  }
  function paint(g:C,c:string,...p:P[]){
    path(g,p);g.closePath();g.fillStyle=c;g.fill()
  }
  function line(g:C,p:P[],c:string,w:number){
    path(g,p);g.strokeStyle=c;g.lineWidth=w;g.stroke()
  }
  function panel(p:P[],n=rand()){
    const r=Math.round(117+n*108),b=Math.round(191-n*101)
    paint(finish,'rgb(255,'+r+','+b+')',...p)
    paint(top,n<.18?'#b6bdbe3b':n<.52?'#8a9ba62b':'#02091645',...p)
    paint(bottom,n>.34?'#28303c40':'#bcbab321',...p)
  }
  function seam(p:P[],rivet=false,w=.024){
    line(top,p,'#06091282',w*2.05)
    line(top,p,'#080e15cf',w)
    line(top,p.map(([x,z])=>[x+.024,z+.018]),'#d5d9d990',w*.59)
    line(bottom,p,'#080b10c0',w*1.19)
    line(height,p,'#171717',w*1.25)
    line(finish,p,'#70bb50',w*1.7)
    if(!rivet)return
    for(let i=1;i<p.length;i++){
      const [x,y]=p[i-1],dx=p[i][0]-x,dy=p[i][1]-y,d=Math.hypot(dx,dy)
      for(let t=.1;t<d-.032;t+=.151){
        const a=x+(dx*t-dy*.084)/d,b=y+(dy*t+dx*.084)/d
        top.fillStyle='#121824';top.fillRect(a,b,.041,.043)
        top.fillStyle='#b4bfcac7';top.fillRect(a+.008,b+.018,.03,.026)
        height.fillStyle='#343434';height.fillRect(a,b,.04,.044)
      }
    }
  }
  function service(x:number,y:number,w:number,h:number){
    const s=Math.min(.13,w*.31,h*.26)
    const p:P[]=[[x+s,y],[x+w-s,y],[x+w,y+s],[x+w,y+h-s],[x+w-s,y+h],[x+s,y+h],[x,y+h-s],[x,y+s],[x+s,y]]
    panel(p);seam(p,true)
    top.fillStyle=pale;top.fillRect(x+.13,y+.12,w*.34,.042)
    for(let i=1;i<5;i++)top.fillRect(x+.13,y+.143+i*.053,w*(.163+rand()*.357),.014)
    top.fillStyle=oxide;top.fillRect(x+.13,y+h-.16,w*.171,.044)
  }
  for(const k of [-1,1]){
    for(const g of surfaces){g.save();g.scale(k,1)}
    for(const g of [top,bottom]){
      paint(g,graphite,[0,-22.3],[.87,-19.74],[1.29,-17.08],[.3,-16.64],[0,-16.94])
      paint(g,steel,[.69,-17.06],[1.25,-16.84],[1.676,-13.9],[2.309,-5.33],[1.417,-5.81],[.896,-9.35])
      paint(g,'#171c25',[.42,-15.211],[.87,-14.196],[1.155,-11.53],[1.28,-7.45],[.43,-5.28],[.23,-5.01])
      paint(g,graphite,[1.613,-12],[2.2,-9.82],[2.51,-5.76],[1.74,-2.305],[1.542,-3.896])
      paint(g,graphite,[.633,-5.657],[1.432,-5.86],[1.13,-.55],[1.254,6.21],[.58,11.29],[.336,7.77])
      paint(g,steel,[2.09,-5.93],[2.83,-4.28],[3.56,1.96],[2.49,9.17],[1.747,2.661])
      paint(g,'#262830',[1.35,6.17],[2.035,9.55],[3.532,8.84],[4.17,11.45],[3.881,13.32],[1.07,13.7])
      paint(g,graphite,[3.91,-3.38],[6.392,-.541],[8.836,2.214],[6.538,6.06],[4.569,8.848])
      paint(g,'#252a31',[1.47,12.313],[3.265,9.446],[4.06,10.219],[4.09,15.318],[1.026,15.18])
      for(const poly of [[[.83,-16.92],[1.033,-16.474],[1.171,-16.67]],[[1.12,-11.58],[1.446,-11.221],[1.221,-10.597]],[[1.273,-5.101],[1.944,-4.31],[1.573,-3.648]]] as P[][])
        line(g,poly.concat([poly[0]]),pale,.047)
    }
    for(const rows of [X01_Wing,X01_Tail]){
      const pt=(x:number,t:number):P=>{const [,a,b]=atStation(rows,x);return [x,a+(b-a)*t]}
      const fractions=[0,.066,.196,.52,.693,.774,.917,1]
      for(const t of fractions)seam(rows.map(([x])=>pt(x,t)),t===.066||t===.774,t===.774?.052:.023)
      for(let j=0;j<rows.length-1;j++){
        const x=rows[j][0],x2=rows[j+1][0]
        const steps=Math.max(1,Math.round((x2-x)/1.37))
        for(let q=0;q<steps;q++){
          const a=x+(x2-x)*q/steps,b=x+(x2-x)*(q+1)/steps
          for(let m=1;m<fractions.length;m++){
            const f=fractions[m-1],t=fractions[m]
            panel([pt(a,f),pt(b,f),pt(b,t),pt(a,t)])
          }
          seam([pt(a,0),pt(a,.44),pt(a+.19,.517),pt(a+.19,.694),pt(a,.774),pt(a,1)],q%2===0)
        }
      }
      const tip=rows.at(-1)![0]
      paint(top,pale,pt(tip-.33,.03),pt(tip,.03),pt(tip,.95),pt(tip-.33,.95))
      paint(top,oxide,pt(tip-.53,.04),pt(tip-.4,.04),pt(tip-.4,.74),pt(tip-.53,.74))
    }
    for(let z=-17.38;z<13;z+=1.21+rand()*1.22){
      const edge=z<-15?1.09:z<-10?1.43:z<-6?2.34:4.11
      seam([[0,z],[.366,z],[.622,z+.236],[edge-.312,z+.236],[edge,z-.06]],rand()>.52)
    }
    for(const [x,z,b] of [[.21,-17.56,-15.02],[.672,-15.653,-5.12],[1.417,-13.21,-2.124],[.36,-4.21,12.35],[1.241,-2.38,11.67],[1.726,-3.084,8.927],[2.926,.2,10.35],[3.83,1.661,7.55]]){
      seam([[x,z],[x,z+1.52],[x+.168,z+1.851],[x+.094,b-.24],[x,b]],true)
    }
    for(const [x,z,w,h] of [[.39,-16.02,.49,.64],[1.201,-9.68,.432,1.331],[.052,-4.314,.777,1.812],
        [1.44,-2.176,.621,1.27],[.304,-.528,.623,1.435],[.607,2.24,.813,1.316],[1.493,6.178,.834,2.145],
        [2.59,4.97,1.011,1.698],[.14,9.361,.733,1.328],[9.29,1.451,.834,1.012],[13.034,1.861,.853,.745],[5.617,12.83,.636,.924]])service(x,z,w,h)
    for(const [x,z,n] of [[1.68,-5.82,9],[1.562,2.41,14],[.417,6.052,11],[3.17,7.132,7]])for(let i=0;i<n;i++){
      const y=z+i*.138
      paint(top,graphite,[x,y],[x+.48,y+.08],[x+.48,y+.169],[x,y+.095])
      line(top,[[x,y],[x+.48,y+.08]],'#808b9b',.028)
      line(height,[[x,y],[x+.48,y+.08]],'#292929',.054)
    }
    // Faint wing-walk borders, heat staining, servicing arrows.
    line(top,[[4.52,1.699],[4.87,1.121],[7.287,1.121],[7.636,1.662],[7.636,3.11],[7.107,4.027],[5.15,4.027]],'#aabaC595',.042)
    line(top,[[1.334,-13.051],[1.527,-12.76],[1.809,-8.001],[1.648,-7.655]],'#dddedaac',.044)
    for(const [x,z] of [[1.393,-7.53],[1.625,-5.235],[8.57,2.492],[11.563,1.881],[14.42,2.567]]){
      paint(top,oxide,[x,z],[x+.285,z+.176],[x,z+.352])
      line(top,[[x,z],[x+.285,z+.176],[x,z+.352],[x,z]],pale,.02)
      top.fillStyle=pale;top.fillRect(x+.366,z+.153,.218,.054)
    }
    // Worn titanium wing lips and unpainted splice strips. The small chips
    // and scrub marks follow the local span even while a wing is moving.
    for(const rows of [X01_Wing,X01_Tail]){
      const pt=(x:number,t:number):P=>{const [,a,b]=atStation(rows,x);return [x,a+(b-a)*t]}
      const edge=(t:number)=>rows.map(([x])=>pt(x,t))
      const lip=[...edge(0),...edge(.051).reverse()]
      paint(top,'#91918e83',...lip);paint(bottom,'#8b8d95a6',...lip)
      paint(finish,'#ff63eb',...lip)
      line(top,edge(.055),'#17191c',.031)
      line(top,edge(.061),'#d7d0c899',.019)
      for(let x=rows[0][0];x<rows.at(-1)![0]-.16;x+=.03+rand()*.198){
        const t=rand()*.062
        const segment=[pt(x,t),pt(x+.03+rand()*.131,t+.007)]
        line(top,segment,rand()>.5?'#f1ede690':'#39343180',.013+rand()*.042)
      }
    }
    // Old school colours remain only at the tips and the instrument spine.
    const wing=(x:number,t:number):P=>{const [,a,b]=atStation(X01_Wing,x);return [x,a+(b-a)*t]}
    for(const g of [top,bottom]){
      paint(g,'#252632ed',wing(14.37,.056),wing(15.26,.056),wing(14.85,.77),wing(13.96,.77))
      paint(g,'#a43e2eef',wing(14.51,.056),wing(15.17,.056),wing(14.76,.77),wing(14.10,.77))
      line(g,[wing(14.66,.056),wing(14.24,.77)],'#b86c55ac',.11)
      line(g,[wing(15.38,.056),wing(14.96,.77)],'#d3c9b9dc',.092)
    }
    for(const [x,z,w,h] of [[5.18,2.43,1.98,1.92],[4.11,8.2,1.11,4.974],[.46,-10.1,1.046,5.79],[3.32,-3.43,1.32,2.23],[2.54,9.81,1.01,2.33]]){
      top.save();top.translate(x,z);top.scale(w,h)
      const v=top.createRadialGradient(0,0,.19,0,0,1)
      v.addColorStop(0,'#060a13f0');v.addColorStop(.62,'#060813af');v.addColorStop(1,'#15191f00')
      top.fillStyle=v;top.fillRect(-1,-1,2,2);top.restore()
      finish.save();finish.translate(x,z);finish.scale(w,h)
      const mask=finish.createRadialGradient(0,0,.24,0,0,1)
      mask.addColorStop(0,'#289457');mask.addColorStop(.52,'#3aaa65ce');mask.addColorStop(1,'#78ad6f00')
      finish.fillStyle=mask;finish.fillRect(-1,-1,2,2);finish.restore()
    }
    // Replaceable engine covers, oxide tint along the hot join, and bare
    // burnished bands where mechanics cinch the two old motors in place.
    for(const [z,len,col] of [[9.14,1.43,'#5e555672'],[10.61,.63,'#927d706d'],[11.29,.72,'#89726990'],
      [12.04,.64,'#5b5b6993'],[12.72,.88,'#48352f69']] as const){
      const plate:P[]=[[1.37,z],[3.82,z],[3.72,z+len],[1.298,z+len]]
      for(const g of [top,bottom])paint(g,col,...plate)
      paint(finish,'#fc69eb',...plate)
      seam([[1.42,z],[3.81,z]],true,.033)
      line(top,[[1.49,z+.057],[3.66,z+.057]],'#adb2aeae',.065)
    }
    for(let j=0;j<265;j++){
      const x=1.36+2.38*rand(),z=8.152+4.11*rand()
      line(top,[[x,z],[x-.025,z+1.18*rand()]],rand()>.56?'#09071625':'#b5ac9826',.01+.058*rand())
    }
    // Raised ceramic sleeves on the bezels running down the long shoulder.
    const rail:P[]=[[1.324,-12.992],[1.762,-10.776],[1.934,-8.05],[2.45,-5.14],[2.686,-3.192]]
    const rim:P[]=[[1.093,-13.52],[1.277,-11.71],[1.486,-8.43],[1.83,-5.31],[2.225,-3.53]]
    paint(top,'#929696c9',...rail,...rim.slice().reverse())
    paint(finish,'#ff5dc4',...rail,...rim.slice().reverse())
    seam(rail,true,.029);seam(rim,false,.041)
    for(const z of [-10.18,-8.33,-5.711,-4.942]){
      const x=1.636+(z+9)*.136
      seam([[x-.295,z-.07],[x+.378,z+.051]],true,.037)
    }
    line(top,[[.965,-14.233],[1.196,-11.85],[1.463,-8.225],[1.431,-7.412]],'#863f32cf',.082)
    // Inlaid panel reinforcement around the nose and spinal access points.
    for(const [x,z,w,h] of [[.014,-18.82,.352,1.28],[.955,-14.79,.32,.826],[.047,-3.814,.549,.857],
      [.076,-2.712,.656,1.447],[1.814,.1,.695,1.954],[2.024,2.32,.812,1.184],[1.63,3.91,.87,1.422],[7.41,2.08,1.019,.84]]){
      service(x,z,w,h)
    }
    for(const g of surfaces)g.restore()
  }
  badge(top,-10.89,3.211,1.253)
  badge(bottom,11.69,3.316,1.54)
  // Thin airflow streaks cut through the finish. Seeded once on creation.
  for(let j=0;j<4600;j++){
    const x=(rand()-.5)*36,z=rand()*39-22
    const l=(.07+rand()**3*2.6)
    top.fillStyle=rand()>.45?'#14181e20':'#acb2bb14';top.fillRect(x,z,.013+rand()*.048,l)
    finish.fillStyle='#ffce6330';finish.fillRect(x,z,.054,l)
  }
  // Single, large callsign stencil under the canopy. The bevel and rivets
  // sit outside the lettering so the glyphs survive mipmap filtering.
  top.save();top.translate(-19,-23)
  top.fillStyle='#1d232c';top.fillRect(-.39,-.37,10.78,2.47)
  top.fillStyle='#797e7f';top.fillRect(.15,.095,9.7,.035);top.fillRect(.15,1.603,9.7,.029)
  for(const x of [.2,9.67])for(const y of [.19,1.416]){
    top.fillStyle='#989892';top.fillRect(x,y,.11,.11)
  }
  paint(top,'#b55130',[.52,.317],[2.161,.317],[1.331,1.438])
  line(top,[[.52,.317],[2.161,.317],[1.331,1.438],[.52,.317]],'#ebd6ac',.049)
  paint(top,'#212a32',[1.012,.55],[1.666,.55],[1.331,1.038])
  top.fillStyle='#f2e9d9';top.font='bold 1.215px "Microsoft YaHei",sans-serif'
  top.textAlign='center';top.textBaseline='middle'
  top.fillText('余',3.683,.876);top.fillText('烬',5.421,.876)
  for(let i=0;i<3;i++){
    const x=6.512+i*.668
    paint(top,i===0?'#dc9461':i===1?'#ac5632':'#873b28',[x,.306],[x+.422,.306],[x+.969,1.377],[x+.547,1.377])
  }
  top.restore()
  finish.fillStyle='#ffa464';finish.fillRect(-19.4,-23.4,10.8,2.56)
  return {ink:texture(top),relief:texture(height,false),belly:texture(bottom),finish:texture(finish,false)}
}
export function relicFin(k:number){
  const c=document.createElement('canvas')
  c.width=512;c.height=768
  const g=c.getContext('2d')!
  g.fillStyle=graphite;g.fillRect(0,0,512,768)
  g.save()
  if(k<0){g.translate(512,0);g.scale(-1,1)}
  g.fillStyle=steel;g.beginPath()
  for(const [x,z] of [[0,18],[502,21],[452,525],[172,650],[34,520]])g.lineTo(x,z)
  g.fill()
  g.fillStyle='#a73a26';g.fillRect(0,0,512,77)
  g.fillStyle='#d28562';g.fillRect(0,0,512,8)
  g.fillStyle=pale;g.fillRect(0,83,512,9)
  for(let j=0;j<7;j++){
    const y=88+j*103
    g.fillStyle='#0d141f';g.fillRect(0,y,512,3)
    g.fillStyle='#949997';g.fillRect(0,y+3,512,1)
    for(let x=0;x<510;x+=14)g.fillRect(x,y+8,3,3)
  }
  g.strokeStyle='#13161b';g.lineWidth=5
  g.beginPath();g.moveTo(430,18);g.lineTo(386,524);g.lineTo(309,605);g.lineTo(289,768);g.stroke()
  g.restore()
  badge(g,242,423,197)
  g.font='bold 23px monospace';g.fillStyle='#a2a8aa';g.textAlign='center';g.fillText('X F / 0 1',236,477)
  g.strokeStyle='#cf8562';g.lineWidth=3
  g.beginPath();g.moveTo(170,506);g.lineTo(302,506);g.stroke()
  return texture(g)
}

// The titanium and glass sample the same terrain horizon and sky lighting
// as the island, with narrower lobes only on the freshly milled panels.
export const titaniumLight=`
  vec3 ray=normalize(vViewPosition);
  vec3 bounced=inverseTransformDirection(reflect(-ray,normal),viewMatrix);
  float edge=pow(1.-clamp(dot(ray,normal),0.,1.),3.56);
  float polish=1.-smoothstep(.14,.69,roughnessFactor);
  vec3 skyBand=environmentBand(bounced,.034+.175*roughnessFactor);
  float horizon=texture2D(skyline,vec2(atan(bounced.x,-bounced.z)*.15915494,.5)).r*2.-1.;
  float strip=1.-smoothstep(.006,.09+.48*roughnessFactor,abs(bounced.y-horizon-.103));
  // Two broad cloud banks with softer shoulders on the weathered finish.
  float high=bounced.y-.45-.18*bounced.x+.107*bounced.z;
  float bank=exp(-abs(high)*mix(5.,18.,polish))+.53*exp(-abs(high-.16)*mix(8.,33.,polish));
  float metal=clamp(metalnessFactor,0.,1.);
  float sweep=pow(polish,2.07)*metal;
  vec3 spec=skyBand*(.007+.083*sweep+.141*edge);
  spec+=vec3(.925,.937,1.)*bank*(.013+.205*sweep+.14*edge)*skyStrength;
  spec+=vec3(.92,.954,1.)*strip*(.012+.354*sweep+.23*edge)*skyStrength;
  spec+=directTint*pow(max(0.,dot(bounced,lightVector)),mix(22.,167.,polish))*(.166+1.03*sweep);
  // Long shallow reflected sky highlights follow the aircraft surfaces,
  // never the camera. Deep panel joins remain dark at a grazing angle.
  float cavity=1.;
  #ifdef USE_ROUGHNESSMAP
    cavity=texelRoughness.r;
  #endif
  outgoingLight=(outgoingLight+spec)*(.37+.63*cavity);
    // The tiny cores illuminate nearby nacelle edges and inboard fin faces
    // even when they are too small to occupy a full screen pixel.
    if(radiator>.001){
      vec3 delta=vec3(abs(panelPoint.x)-2.52,panelPoint.y-1.52,panelPoint.z-9.43);
      delta.z*=.51;
      float glow=radiator/(1.+dot(delta,delta)*1.94);
      outgoingLight+=vec3(.97,.152,.022)*glow*cavity*smoothstep(.08,.95,panelPoint.y);
    }
  outgoingLight+=fireBounce(vViewPosition,normal,reflect(-ray,normal));
  #include <opaque_fragment>
`

export const blueGlass=`
  vec3 eye=normalize(vViewPosition);
  vec3 skyRay=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
  float grazing=pow(clamp(1.-abs(dot(eye,normal)),0.,1.),2.42);
  float land=texture2D(skyline,vec2(atan(skyRay.x,-skyRay.z)*.15915494,.5)).r*2.-1.;
  float height=skyRay.y-land;
  float streak=1.-smoothstep(.002,.033,abs(height-.021));
  float bank=skyRay.y-.45-.18*skyRay.x+.107*skyRay.z;
  float cloud=exp(-abs(bank)*18.)+.45*exp(-abs(bank-.166)*43.);
  float sunFlash=pow(max(0.,dot(skyRay,lightVector)),483.);
  float backlight=pow(max(0.,dot(skyRay,lightVector)),28.);
  vec3 coating=mix(vec3(.49,.69,1.04),vec3(.93,.79,.65),.65*grazing+.32*backlight);
  vec3 polish=environmentBand(skyRay,.016)*coating*(.071+.72*grazing);
  outgoingLight=vec3(.002,.005,.014)+outgoingLight*.26+polish+directTint*(sunFlash*3.1+backlight*.14);
  outgoingLight+=vec3(.809,.899,1.)*(.213*streak+.276*cloud)*skyStrength;
  outgoingLight+=fireBounce(vViewPosition,normal,reflect(-eye,normal));
  diffuseColor.a=clamp(.456+.532*grazing+.327*cloud+.286*streak+.49*sunFlash,.42,.989);
  #include <opaque_fragment>
`
