import * as T from 'three'
import type {SurfaceUniforms} from './realismSettlement.ts'

// Adapted from the wing roof, public terraces and ferry pier in 小 D's
// 飞越维港 Z4 art patch (a0b8f55). All sit on the existing 暮湾 lots.
// The minimum flight clearance is preserved: pavilions <8 m above their
// quay, and floating props <8 m high and <60 m out from either sea wall.
type V=[number,number,number]
type Bank=-1|1
const shore=(side:Bank)=>side<0?-570:430
type Stop={side:Bank,z:number,half:number,service:'sail'|'gallery'|'terminal'|'ferry'}
export const berths:Stop[]=[
  {side:-1,z:740,half:111,service:'sail'},
  {side:-1,z:1640,half:180,service:'terminal'},
  {side:-1,z:-70,half:92,service:'ferry'},
  {side:-1,z:-1220,half:113,service:'ferry'},
  {side:1,z:-12,half:110,service:'gallery'},
  {side:1,z:-724,half:155,service:'terminal'},
  {side:1,z:-1540,half:90,service:'ferry'},
  {side:1,z:780,half:112,service:'ferry'},
  {side:1,z:1710,half:93,service:'ferry'}
]
// Reserve the full footprint of an existing pontoon, not just its centre.
export function inBerth(x:number,z:number,d:number){
  return berths.some(p=>Math.abs(x-shore(p.side))<45&&Math.abs(p.z-z)<p.half+d*.5+12)
}

const stone=0xbeb8aa,shadow=0x415368,green=0x2e675e,silver=0xe4ecf1,blue=0x276785
const yellow=0xffc46f,cream=0xffe5ab,white=0xe6f8ff
// Build a single static batch at map entry. Its colours are linear. Warm
// windows are on the surface, so fog and occlusion apply in every camera.
export function harbourFront(){
  const vertices:number[]=[],colours:number[]=[],light:number[]=[]
  const c=new T.Color()
  function quad(a:V,b:V,d:V,e:V,paint:number,lit=0){
    c.setHex(paint)
    for(const p of [a,b,d,a,d,e]){
      vertices.push(...p);colours.push(c.r,c.g,c.b);light.push(lit)
    }
  }
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,paint:number,lit=0)=>{
    const X=x+w/2,L=x-w/2,F=z+d/2,B=z-d/2,H=y+h
    quad([X,H,B],[L,H,B],[L,H,F],[X,H,F],paint,lit)
    quad([X,y,F],[X,y,B],[X,H,B],[X,H,F],paint,lit)
    quad([L,y,B],[L,y,F],[L,H,F],[L,H,B],paint,lit)
    quad([L,y,F],[X,y,F],[X,H,F],[L,H,F],paint,lit)
    quad([X,y,B],[L,y,B],[L,H,B],[X,H,B],paint,lit)
  }

  for(const {side,z,half,service} of berths){
    const x=(u:number)=>shore(side)+u*side
    const span=half*2
    // Interrupted masonry aprons break up the otherwise rectangular
    // seawalls. The low steps and open fingers belong to the quay only.
    const reach=service==='terminal'?54:service==='ferry'?22:39
    box(x(-reach*.5),-.92,z,reach,3.02,span,shadow)
    box(x(-reach*.5),2.1,z,reach+.4,.61,span+.6,stone)
    for(let i=0;i<3;i++){
      const len=span*(.82-i*.084),u=reach*(.77-i*.13)
      const h=1.08+i*.22,y=2.71+i*1.36
      box(x(-u*.5),y,z,u,h,len,blue)
      box(x(-u*.5),y+h,z,u+2.69,.33,len+2,0x91a3ab)
      box(x(-u-.12),y+.23,z,.34,.54,len*.97,i===1?yellow:cream,.65)
      for(let j=-4;j<=4;j++)box(x(-u-.48),y,z+len*j/9,1.03,h,.73,shadow)
    }
    const capWidth=reach*.51
    for(const i of [-2,-1,0,1,2]){
      const Z=z+i*span*.117
      box(x(-.42*capWidth),7.28,Z,capWidth*.59,.11,span*.087,i===0?green:shadow)
      box(x(-.42*capWidth),7.39,Z,capWidth*.43,.23,span*.071,i===0?0x476447:0x344e67)
      box(x(-.85*capWidth),7.28,Z,capWidth*.1,.28,span*.086,0x788684)
    }
    for(const sign of [-1,1]){
      const Z=z+sign*(half-8)
      const depth=reach+(service==='ferry'?33:3)
      box(x(-depth*.5),-.3,Z,depth,2.9,9,shadow)
      box(x(-depth*.5),2.6,Z,depth+.1,.4,9.1,stone)
      box(x(-depth+.97),3,Z,1.4,.44,1.4,sign>0?0xff4134:0x2affc0,2.5)
    }
    if(service==='ferry'){
      // Green lower hull, ivory upper deck, tapering bows and a seated
      // cabin at each end. The ships stay tied to the pier at all times.
      const X=x(-37)
      for(const k of [-1,1]){
        const center=z+k*30
        function rib(d:number,h:number,w:number):[V,V]{
          return [[X-w,h,center+d],[X+w,h,center+d]]
        }
        const bow=[[-23,.32],[-18,.82],[-11,1],[11,1],[18,.82],[23,.32]]
        for(let i=1;i<bow.length;i++){
          const [a,r]=bow[i-1],[b,s]=bow[i]
          const [l,m]=rib(a,-.7,r*4.7),[n,o]=rib(b,-.7,s*4.7)
          const [u,v]=rib(a,2.3,r*6.45),[w,y]=rib(b,2.3,s*6.45)
          quad(l,u,w,n,green);quad(o,y,v,m,green);quad(u,v,y,w,stone)
          if(i===1)quad(l,m,v,u,green)
          if(i===bow.length-1)quad(n,w,y,o,green)
        }
        for(const level of [0,1]){
          const y=2.31+1.88*level
          box(X,y,center,10.4,1.61,34,level?green:blue)
          box(X,y+1.61,center,12,.27,37,silver)
          for(const sign of [-1,1])for(let j=-6;j<=6;j++){
            const lamp=(j+level+sign+10)%4
            box(X+sign*5.23,y+.42,center+j*2.47,.14,.83,2.08,lamp?cream:shadow,lamp?.64:0)
          }
          box(X,6.09,center+(level?12:-12),6.2,1.14,5.4,green)
          box(X,7.23,center+(level?12:-12),6.92,.25,5.52,stone)
        }
        box(X,6.12,center,2.79,1.65,4.84,0x162333)
      }
    }
    if(service==='terminal'){
      // An elevated waiting room between the shore road and the water.
      box(x(16),8,z,22,4.84,span*.86,blue)
      box(x(16),12.84,z,25,.69,span*.87,silver)
      box(x(5),9.3,z,.3,1.56,span*.85,cream,.79)
      for(let i=-6;i<=6;i++){
        box(x(16),13.53,z+i*span*.064,20,.71,span*.029,i%3?0x507381:0x8b969d)
        box(x(4.79),8,z+i*span*.064,1.02,4.84,.87,shadow)
      }
    }
    if(service==='gallery'){
      // Low wave-stone gallery: three shallow, planted terraces in the
      // free waterfront parcel, west of the first occupied street block.
      const X=x(130)
      for(const [i,centre] of [-59,0,61].entries()){
        const h=i===1?5.94:4.89,Z=z+centre,width=i===1?83:71,depth=i===1?61:53
        box(X,8,Z,width*.91,2.32,depth*.91,blue)
        box(X,10.32,Z,width,h-1.7,depth,stone)
        box(X,8+h+.62,Z,width+.16,.58,depth+.26,silver)
        box(X,8+h+1.2,Z,width*.73,.2,depth*.74,green)
        for(let j=-4;j<=4;j++){
          const zz=Z+j*depth/9
          box(X-width*.5,11+Math.sin(j*.82)*.51,zz,2.47,1.56,depth*.085,silver)
          if((i+j)%3)box(X-width*.456,8.18,zz,.57,1.89,depth*.09,yellow,1.13)
        }
      }
    }
    if(service==='sail'){
      // Z4 swept double leaves and their recessed clerestory, refitted
      // to the unoccupied lot behind the west promenade. v=0 faces water.
      const X=x(144)
      const pt=(t:number,v:number,lower:boolean,sign:number):V=>{
        const arch=Math.sin(Math.PI*v),flare=Math.sin(Math.PI*v**.86)
        const u=lower?1:t
        let run=-81-27*u-7*u*u
        run+=(121-14*u-run)*v+10*u*arch
        let lateral=u*(72+39*flare-16*v)
        let y=44.4+5.3*v+3.7*arch-(13.4-3.4*v)*u+2.8*Math.sin(Math.PI*u)*arch+1.8*u*flare
        if(lower){
          lateral+=-4+(30+20*arch+5*v)*t
          y-=(4.1+6.8*arch)*(.37+.63*Math.sin(Math.PI*v**.79))+1.3-4.8*t*t+2.5*Math.sin(Math.PI*t)
          run+=12*t*t+3*t-(1-t)*1.6
        }
        return [X-run*.59,8+y*.146,z+sign*lateral*.62]
      }
      box(X,8,z,127,2.21,143,blue)
      box(X,10.21,z,128,.34,144,white)
      box(X,10.55,z,109,1.33,118,blue)
      for(const sign of [-1,1]){
        for(let j=-7;j<=7;j++)box(X+sign*63.61,8.4,z+j*9,.35,1.64,7.17,cream,j%4?.67:.12)
        for(let i=0;i<18;i++){
          const a=i/18,b=(i+1)/18
          for(const lower of [false,true]){
            const point=(t:number,v:number)=>pt(t,v,lower,sign)
            const count=lower?4:7
            for(let j=0;j<count;j++){
              const t=j/count,k=(j+1)/count
              const A=point(t,a),B=point(t,b),C=point(k,b),D=point(k,a)
              quad(A,B,C,D,lower?0x8198ac:sign>0?0x9eb9c8:0xd0dfdf,lower?.035:.096)
              if(!lower&&j%2===0){
                const seam=(u:number,v:number):V=>{
                  const p=point(u,v)
                  return [p[0],p[1]+.14,p[2]]
                }
                quad(seam(t,a),seam(t,b),seam(t+.021,b),seam(t+.021,a),shadow)
              }
              if(!i||i===17){
                const [p,q]=!i?[A,D]:[B,C]
                quad(p,[p[0],9,p[2]],[q[0],9,q[2]],q,blue)
              }
            }
            if(!lower)quad(point(1,a),point(1,b),pt(0,b,true,sign),pt(0,a,true,sign),shadow)
          }
        }
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('light',new T.Float32BufferAttribute(light,1))
  geo.setAttribute('tint',new T.Float32BufferAttribute(colours,3))
  geo.computeVertexNormals()
  return geo
}

export function installFront(group:T.Group,u:SurfaceUniforms){
  const geometry=harbourFront()
  const material=new T.ShaderMaterial({
    uniforms:{sun:u.sun,overhead:u.overhead,noiseTex:u.noiseTex},side:T.DoubleSide,
    vertexShader:`
      attribute vec3 tint;
      attribute float light;
      uniform vec3 sun;
      uniform float overhead;
      varying vec3 surface,p;
      void main(){
        float dir=dot(normal,sun);
        float flash=max(0.,dir)*(1.-step(.96,abs(normal.y)));
        p=position;
        vec3 base=vec3(.094,.126,.194)+vec3(.127,.142,.196)*abs(normal.y);
        base+=vec3(.36,.175,.086)*flash;
        vec3 color=tint*(base+light);
        vec3 delta=position-cameraPosition;
        float path=overhead>.5?2150.:length(delta);
        float beam=pow(max(0.,dot(normalize(delta),normalize(vec3(.55,.08,-.79)))),6.);
        vec3 mist=mix(vec3(.058,.096,.173),vec3(.482,.173,.115),beam);
        surface=mix(color,mist,1.-exp(-pow(path*.000103,1.34)));
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D noiseTex;
      varying vec3 surface,p;
      void main(){
        float fleck=texture2D(noiseTex,p.xz*.076+p.y*.043).r;
        float salt=texture2D(noiseTex,p.xz*.011).r;
        gl_FragColor=vec4(surface*(.67+.43*fleck+.29*salt),1.);
        #include <colorspace_fragment>
      }`
  })
  // A single instance follows the settlement's shared release path.
  const batch=new T.InstancedMesh(geometry,material,1)
  batch.name='Harbour public waterfront'
  group.add(batch)
}
