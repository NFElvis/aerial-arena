import * as T from 'three'
import type {SurfaceUniforms} from './realismSettlement.ts'
import {harbour,dome,wheel,ferries,roof} from './victoria/blocks.ts'
import {harbourHeight} from './victoria/ground.ts'

// Piers, wharves, the cultural centre and the two small landmarks share
// one static batch. All dimensions come from the same flight envelopes.
type V=[number,number,number]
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
  function window(x:number,y:number,z:number,width:number,h:number,wide:boolean,paint:number,lit=0){
    const dx=wide?0:width/2,dz=wide?width/2:0
    quad([x-dx,y,z-dz],[x+dx,y,z+dz],[x+dx,y+h,z+dz],[x-dx,y+h,z-dz],paint,lit)
  }
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,paint:number,lit=0)=>{
    const X=x+w/2,L=x-w/2,F=z+d/2,B=z-d/2,H=y+h
    quad([X,H,B],[L,H,B],[L,H,F],[X,H,F],paint,lit)
    quad([X,y,F],[X,y,B],[X,H,B],[X,H,F],paint,lit)
    quad([L,y,B],[L,y,F],[L,H,F],[L,H,B],paint,lit)
    quad([L,y,F],[X,y,F],[X,H,F],[L,H,F],paint,lit)
    quad([X,y,B],[L,y,B],[L,H,B],[X,H,B],paint,lit)
  }


  const {waterfrontSites}=harbour()
  for(const b of waterfrontSites){
    if(b.kind===32){
      const {x,z,w,d,h}=b
      box(x,0,z,w,h-.84,d,0x304660)
      box(x,h-.84,z,w,.26,d,0x94bac0)
      box(x,h-.58,z,w-.81,.58,d-.81,0x8298ad)
      if(h>6)for(const side of [-1,1]){
        for(let j=-7;j<=7;j++){
          const wash=(j+side+11)%6
          window(x+side*(w*.5+.15),h*.5,z+j*d/16,d*.053,h*.238,true,wash?cream:blue,wash?.68:0)
          window(x+j*w/16,h*.5,z+side*(d*.5+.15),w*.053,h*.238,false,wash?white:blue,wash?.47:0)
        }
      }
      continue
    }
    if(b.kind>=29)continue
    const {x,z,w,d,h}=b
    const pier=b.kind>=23&&b.kind<=27
    const wide=d>w
    const floor=4.57
    box(x,-2,z,w,6.05,d,shadow)
    box(x,4.05,z,w,.52,d,stone)
    if(b.kind===20){
      // The arts centre has two warm masonry wings, a glass arcade and
      // a gentle concave tiled roof, held within the flight envelope.
      const edge=x+w/2
      box(x,floor,z,w-1.2,h-7.9-floor,d-2,0xa77563)
      box(edge-2.1,floor,z,4.1,5.8,d-1.8,0x28526a)
      for(let j=-9;j<=9;j++){
        const t=z+d*j/20
        window(edge+.07,floor+.21,t,d*.046,4.91,true,j%5?cream:yellow,.47)
        box(edge-.81,floor,t+d*.024,1.6,7.17,.45,silver)
      }
      const at=(i:number,side:number,offset=0):V=>{
        const t=i/17
        return [x+side*w/2,h-3.8*(1.-t*t)+offset,z+t*d*.5]
      }
      for(let i=-17;i<17;i++){
        quad(at(i,-1),at(i,1),at(i+1,1),at(i+1,-1),i%4?0xc59172:0xa86d50)
        for(const s of [-1,1]){
          const a=at(i,s),b=at(i+1,s)
          quad([a[0],floor+5.42,a[2]],a,b,[b[0],floor+5.42,b[2]],i%6?0xc48d75:0xaf7461)
          window(a[0]+s*.12,a[1]-2.58,(a[2]+b[2])/2,3.53,.49,true,cream,.71)
          if(i%4===0)window(a[0]+s*.15,floor+7,a[2],.59,10.38,true,yellow,.48)
        }
      }
      for(const side of [-1,1]){
        const a=at(17*side,-1),b=at(17*side,1)
        quad([a[0],floor,a[2]],a,b,[b[0],floor,b[2]],0xaf755e)
        // Ribbed terracotta screen over recessed end galleries.
        const Z=a[2]+side*.11
        for(let k=-6;k<=6;k++){
          const X=x+k*3.34
          window(X,floor+.29,Z,2.99,5.27,false,Math.abs(k)<4?cream:blue,Math.abs(k)<4?.34:0)
          window(X,h-9.64,Z,2.61,5.9,false,0x684032)
          window(X,h-9.14,Z+side*.12,2.03,4.8,false,k%4?0x684534:0xa57255,k%4?.07:.35)
          box(X+1.55,floor+5.61,Z,.23,h-floor-6.08,.64,0xd9a684,.11)
        }
        box(x,floor+5.61,Z,w,.44,.87,stone,.28)
        box(x,h-2.9,Z,w,.44,.79,stone,.35)
      }
      continue
    }
    const storeys=pier?2:Math.max(2,Math.floor((h-floor)/4.72))
    const step=(h-floor)/storeys
    const facing=pier?0x325959:blue
    const span=wide?d:w
    for(let k=0;k<storeys;k++){
      const y=floor+k*step
      box(x,y,z,w-1.6,step-.58,d-1.6,facing)
      box(x,y+step-.58,z,w,.58,d,k===storeys-1?stone:silver)
      for(const dir of [-1,1]){
        const delta=dir*((wide?w:d)/2-.66)
        const pos=(u:number):V=>[x+(wide?delta:u),y+.52,z+(wide?u:delta)]
        const len=span-3.1,count=Math.floor(len/(pier?5.8:8.7))
        for(let j=0;j<count;j++){
          const [bx,by,bz]=pos((j+.5-count/2)*len/count)
          const width=len/count*.88
          const lit=(j*7+k*2+dir+3)%8
          window(bx,by,bz,width,(step-1.55)*.78,wide,
            !lit?shadow:pier||k%2?cream:white,!lit?0:pier?.42:.32)
        }
      }
    }
    if(pier){
      for(const a of [-1,1])for(const k of [-1,1]){
        box(x+a*(w*.5-.7),h-.46,z+k*(d*.5-.7),1.2,.46,1.2,a===k?0xff584b:0x26ffba,2.7)
      }
      for(const side of [-1,1]){
        const X=x+side*(w/2+.16),Z=z+side*(d/2+.16)
        const count=Math.max(3,Math.floor(span/10))
        for(let j=0;j<count;j++){
          const margin=(j+.5-count*.5)*span/count
          box(wide?X:x+margin,1.1,wide?z+margin:Z,.78,h-1.12,.73,0x8195a1)
        }
        for(let j=-2;j<=2;j++)for(let k=0;k<2;k++){
          const distance=(wide?w:d)/5.5
          window(wide?x+j*distance:X,floor+k*step+.34,wide?Z:z+j*distance,distance*.77,
            .56*step,!wide,cream,k===0?.39:.13)
        }
      }
      for(let i=-4;i<=4;i++){
        box(x+(wide?0:w*i*.10),h-.44,z+(wide?d*i*.10:0),w*(wide?.76:.078),.46,d*(wide?.078:.71),i%3?0x547483:0x78908e)
      }
    }else{
      for(let i=-2;i<=2;i++){
        box(x,h-.26,z+d*i*.18,w*.73,.29,d*.144,i%2?0x567584:0x708c8d)
        box(x-(b.kind<23?-1:1)*(w/2-.2),h-.69,z+d*i*.18,.42,.32,d*.176,yellow,.78)
      }
    }
  }

  // Clock square. Promenade lights, fountain and low stone ledges sit
  // below aircraft clearance; the tall forms have their own collision.
  for(const x of [-273,-245,-225])for(let z=-178;z<163;z+=16){
    const y=harbourHeight(x,z)
    if(y<4||roof(x,z,5))continue
    box(x,y-.38,z,1.2,.75,9,0xb1a48f)
    box(x,y+.37,z+3,.85,2.5,.85,shadow)
    box(x,y+2.84,z+3,.92,.55,.92,cream,.84)
  }
  box(-264,4.17,3,12,.42,58,stone)
  box(-264,4.59,3,10,.07,56,0x346579)
  for(let i=-3;i<=3;i++){
    box(-264,4.68,3+i*7,.59,1.27,.59,0x98c9db,.39)
    box(-264,4.62,3+i*7,1.92,.17,1.92,0xdce9e9,.24)
  }
  for(const {x,z} of ferries){
    const bow=[[-22,.27],[-17,.82],[-10,1],[10,1],[17,.82],[22,.27]]
    const edge=(p:number,r:number,h:number):V=>[x+p,h,z+r]
    for(let k=1;k<bow.length;k++){
      const [u,a]=bow[k-1],[v,b]=bow[k]
      for(const s of [-1,1]){
        quad(edge(u,4.7*a*s,-.8),edge(v,4.7*b*s,-.8),edge(v,6.05*b*s,2.2),edge(u,6.05*a*s,2.2),green)
      }
      quad(edge(u,-6.05*a,2.2),edge(v,-6.05*b,2.2),edge(v,6.05*b,2.2),edge(u,6.05*a,2.2),stone)
    }
    for(const k of [0,1]){
      const y=2.2+1.92*k
      box(x,y,z,34,1.63,10.5,k?green:blue)
      box(x,y+1.63,z,36,.29,11.3,silver)
      for(let n=-6;n<=6;n++)for(const dir of [-1,1]){
        const lit=(n+dir+k+10)%6
        window(x+n*2.47,y+.46,z+5.36*dir,1.92,.81,false,lit?cream:shadow,lit?.73:0)
      }
    }
    for(const s of [-1,1]){
      box(x+s*13.2,6.04,z,5.8,1.25,6.1,green)
      box(x+s*13.2,7.29,z,6.1,.21,6.62,white)
    }
    box(x,6.04,z,4.7,1.42,3.18,0x182739)
  }

  // Hong Kong Space Museum. Panels are curved to the same ellipsoid
  // as the low-pass height query instead of a rectangular reservation.
  const tau=Math.PI*2
  const segment=(i:number,j:number):V=>{
    const a=i*tau/36,t=j*tau/32
    return [dome.x+14*Math.cos(a)*Math.cos(t),5+16*Math.sin(t),dome.z+15*Math.sin(a)*Math.cos(t)]
  }
  for(let i=0;i<36;i++)for(let j=0;j<8;j++)
    quad(segment(i,j),segment(i+1,j),segment(i+1,j+1),segment(i,j+1),i%2===j%2?white:silver,.17)

  // The wheel reads most clearly from the Kowloon approach. Two open
  // rims cast a thin warm silhouette around the red passenger gondolas.
  const {x,z}=wheel
  const rim=(a:number,r:number,dx:number):V=>[x+dx,39+r*Math.sin(a),z+r*Math.cos(a)]
  box(x,3.8,z,6,9,24,shadow)
  for(const side of [-1,1]){
    const dx=side*2.44
    for(let i=0;i<108;i++){
      const a=i*tau/108,b=(i+1)*tau/108
      quad(rim(a,25.9,dx),rim(a,26.76,dx),rim(b,26.76,dx),rim(b,25.9,dx),0xff5138,1.6)
      quad(rim(a,24.85,dx),rim(a,25.12,dx),rim(b,25.12,dx),rim(b,24.85,dx),cream,1.58)
      if(i%3===0){
        quad(rim(a,1,dx),rim(a,26.5,dx),rim(a+.008,26.5,dx),rim(a+.071,1,dx),silver,.32)
        if(side>0){
          const [cx,cy,cz]=rim(a,26,0)
          box(cx,cy-1.2,cz,5.9,2.41,2.3,0xc9322e,.48)
          box(cx,cy-.61,cz,6,.94,1.82,cream,1.1)
        }
      }
    }
    for(const dir of [-1,1]){
      quad([x+dx,12,z+dir*9],[x+dx,12,z+dir*12],[x+dx,39,z+dir],[x+dx,39,z-dir],silver,.54)
    }
  }
  box(x,37.6,z,5.8,2.8,2.8,0xff8758,1.13)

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
  const batch=new T.Mesh(geometry,material)
  batch.name='Harbour public waterfront'
  group.add(batch)
}
