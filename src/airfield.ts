import * as T from 'three'
import {skyTexture} from './sky.ts'

// The open door looks down -Z. Keep the airport in metres, on the same
// apron as the parked jet. Only the sky is a panorama. Bake the static
// scenery into a single vertex-coloured batch, including distant haze.
export async function airfield(){
  const field=new T.Group()
  const sky=await new Promise<T.Texture>((resolve,reject)=>{
    const texture=skyTexture(undefined,ok=>ok?resolve(texture):reject(Error('天空纹理加载失败')))
  })
  sky.mapping=T.UVMapping
  const dome=new T.PlaneGeometry(1,1,96,8)
  const {position:p,uv}=dome.attributes
  for(let i=0;i<p.count;i++){
    const a=p.getX(i)*3.6,h=p.getY(i)+.41
    p.setXYZ(i,191*Math.sin(a),h*191,-191*Math.cos(a))
    uv.setXY(i,.863+a*.206,.474+Math.atan(h)*.68)
  }
  const air=new T.MeshBasicMaterial({map:sky,fog:false,toneMapped:false})
  air.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      diffuseColor.rgb=mix(vec3(.55,.66,.76),diffuseColor.rgb,.57);
    `)
  }
  field.add(new T.Mesh(dome,air))

  const vertices:number[]=[],colours:number[]=[],faces:number[]=[]
  let seed=34567
  const rand=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296)
  const tint=new T.Color(),slope=new T.Color(),haze=new T.Color(0xb1c1cd)
  const vertex=(x:number,y:number,z:number,hex:number,value=1)=>{
    tint.setHex(hex).multiplyScalar(value).lerp(haze,T.MathUtils.smoothstep(-z,60,190)*.52)
    vertices.push(x,y,z);colours.push(tint.r,tint.g,tint.b)
  }
  const quad=(a:number,b:number,c:number,d:number)=>faces.push(a,b,c,a,c,d)
  // Faceted tapered sections share their roof and side lighting.
  function body(x:number,y:number,z:number,w:number,h:number,d:number,c:number,scale=1,n=4){
    const start=vertices.length/3
    const radius=n===4?Math.SQRT1_2:.5
    for(let i=0;i<n;i++){
      const a=(i-.5)*Math.PI*2/n,light=.76+.46*Math.cos(a-1.1)
      for(let j=0;j<2;j++){
        const b=a+j*2*Math.PI/n,X=radius*w*Math.sin(b),Z=radius*d*Math.cos(b)
        vertex(x+X,y,z+Z,c,light*.76)
        vertex(x+X*scale,y+h,z+Z*scale,c,light)
      }
      const k=start+i*4
      quad(k,k+1,k+3,k+2)
      if(i>0&&i<n-1)faces.push(start+1,k+1,k+3)
    }
  }
  // Low relief in front of the skyline breaks up the silhouette. Offset
  // the foothills from the peaks, so shadowed ravines do not run vertically.
  for(let j=0;j<3;j++){
    const r=184-j*13
    const peaks=[0x778eaa,0x708699,0x526e77],base=[0xc2bbb5,0x9badb2,0x939f98]
    for(let i=0;i<=1200;i++){
      const a=(i/1200-.5)*3.55
      const peak=(8.9-2.55*j)*(1+.24*Math.sin(11*a+2*j)+.1*Math.sin(33*a+j)+.05*Math.sin(76*a)+.03*Math.sin(159*a)+.063*rand())
      const k=vertices.length/3
      for(let band=0;band<=3;band++){
        const angle=a+(3-band)*.005*Math.cos(23*a+.7*j)
        const radius=r-(3-band)*2.6
        const y=band===0?-1:band===3?peak:peak*(band/3+(rand()-.5)*.19)
        const side=.94+.11*Math.sin(angle*81+j)+.045*Math.sin(a*190)+rand()*.05
        const color=tint.setHex(base[j]).lerp(slope.setHex(peaks[j]),band/3).getHex()
        vertex(Math.sin(angle)*radius,y,-Math.cos(angle)*radius,color,side)
        if(i&&band)quad(k+band-5,k+band-4,k+band,k+band-1)
      }
    }
  }
  body(0,-.65,-92,358,.48,178,0x9b9d70)
  body(0,-.17,-93,270,.13,11,0x60676b)
  for(let x=-110;x<=110;x+=6){
    body(x,-.04,-93,3,.012,.29,0xf1ede5)
    body(x,0,-80,.12,.28,.12,0x4e646b)
    body(x,.28,-80,.16,.12,.16,0x9adaff)
  }
  // Irregular tree crowns at the edge of the field.
  for(let i=0;i<790;i++){
    const x=rand()*244-122,z=-138+rand()*11,h=1.08+rand()*1.5+.51*Math.sin(x*.31)
    const c=rand()>.5?0x374c3b:0x5d6b4e
    const k=vertices.length/3
    vertex(x,h,z,c,1.35)
    for(let j=0;j<=7;j++){
      const a=j*Math.PI*2/7
      const dx=Math.cos(a)*h*.51,dz=Math.sin(a)*h*.51
      vertex(x+dx,h*(.53+.34*rand()),z+dz,c,.72+rand()*.46)
      vertex(x+dx*.84,-.24,z+dz*.84,c,.38)
      if(j){
        const s=k+1+j*2
        faces.push(k,s-2,s)
        quad(s-2,s-1,s+1,s)
      }
    }
  }
  for(const x of [-86,-66,-48,14,33,53,79]){
    const z=-119+rand()*9
    body(x,0,z,16,4.7,12,0xced1cd)
    body(x,4.7,z,16.7,.9,12.6,0x8898a6,.72)
    body(x,0,z+6,12,3.7,.14,0x58646b)
    body(x,2.38,z+6.075,12,.5,.044,0x243446)
    body(x,4.45,z+6,16,.18,.57,0xbac4c7)
    for(let i=-5;i<=5;i++)body(x+i,0,z+6.1,.055,3.7,.07,0xa7aaa4)
    body(x,3.72,z+6,16,.28,.3,0xc06b37)
  }
  const x=-24,z=-112
  const tower=vertices.length
  body(x+3,0,z,16,3.1,8,0xbcc5c6)
  body(x+3,2.04,z+4,15,.78,.12,0x314254)
  body(x+3,3.08,z,16.5,.23,8.4,0x6a7378)
  body(x+3,2.93,z+4.1,16,.14,.19,0x3e4d56)
  body(x+5,3.2,z,2.8,.82,2.9,0x919796)
  body(x+5,4,z,2.93,.09,3,0x596366)
  for(let i=-4;i<=10;i++)body(x+i,2.04,z+4.08,.095,.8,.16,0xa3a9a6)
  for(const dx of [-3.9,6.7,9.5])body(x+dx,0,z+4,.94,1.78,.14,0x5b666f)
  body(x,0,z,4.6,10.6,4.6,0xd5d4c8,.73,8)
  body(x,3,z+1.94,1.5,7.4,.17,0x324354)
  for(let j=0;j<6;j++)body(x,3.9+j*1.16,z+2.02,1.62,.12,.11,0xe3dfd4)
  body(x,9.6,z,3.2,1.6,3.2,0xbabbb2,2.13,8)
  body(x,11.2,z,8,.33,8,0x3c4c5a,1,8)
  body(x,11.53,z,5.5,2.02,5.5,0x183752,1.28,8)
  body(x,13.33,z,7.12,.24,7.12,0x24313c,1,8)
  body(x,13.55,z,7.8,.35,7.8,0xdacbb9,1,8)
  body(x,13.9,z,5,.72,5,0x73808b,1,8)
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8,s=Math.sin(a),c=Math.cos(a)
    body(x+s*3.6,11.5,z+c*3.6,.056,.72,.056,0x273848)
    const a1=(i+1)*Math.PI/8
    const k=vertices.length/3
    for(const u of [a,a1])for(const y of [12.15,12.23])vertex(x+3.6*Math.sin(u),y,z+3.6*Math.cos(u),0x6c7177)
    quad(k,k+1,k+3,k+2)
    if(i%2){
      const first=vertices.length
      body(x+s*2.79,11.52,z+c*2.79,.11,2.07,.11,0x97a3a5)
      for(let k=first;k<vertices.length;k+=3)if(vertices[k+1]>12){
        vertices[k]+=.78*s;vertices[k+2]+=.78*c
      }
    }
  }
  for(const [dx,h] of [[-1.8,2.2],[0,4.3],[1.33,1.44]]){
    body(x+dx,14.52,z,.11,h,.11,0x414e5c)
    body(x+dx,14.52+h,z,.17,.23,.17,0xff562a)
  }
  for(let i=tower+1;i<vertices.length;i+=3)vertices[i]*=.87
  // Airside floodlights and low runway boards give the apron a scale cue.
  for(const x of [-60,-28,14,43,67]){
    body(x,0,-75,.2,8,.2,0x646a69,.59)
    body(x,8,-75,1.5,.52,.16,0x3c464b)
    for(let i=-1;i<=1;i++)body(x+i*.45,8.05,-74.88,.36,.39,.09,0xffeada)
    body(x,0,-75,.52,1.14,.52,0xb8ada1)
  }
  for(const x of [-39,19]){
    body(x,0,-63,3,.86,.26,0x2e3841)
    body(x+.56,.08,-62.84,1.72,.7,.08,0xf1b431)
    body(x-.85,.08,-62.84,1,.7,.08,0xc04129)
  }
  const terrain=new T.BufferGeometry()
  terrain.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  terrain.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  terrain.setIndex(faces)
  const surface=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false,fog:false})
  // Weather the metal and land in field coordinates so it stays in place
  // while the hangar camera moves. Fade fine detail in the distance.
  surface.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 fieldPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      fieldPos = position;
    `)
    shader.fragmentShader=`
      varying vec3 fieldPos;
      float fieldNoise(vec2 p){
        vec3 v=fract(p.xyx*.1031);
        v+=dot(v,v.yzx+33.33);
        return fract((v.x+v.y)*v.z);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 xy=vec2(fieldPos.x+fieldPos.z*.58,fieldPos.y);
      float scale=1.-smoothstep(.13,.48,fwidth(xy.x));
      float grain=fieldNoise(floor(xy*5.))-.5;
      float panel=fieldNoise(floor(xy*vec2(1.3,.62)))-.5;
      float trees=smoothstep(121.,131.,-fieldPos.z)*(1.-smoothstep(137.,144.,-fieldPos.z));
      scale*=1.-smoothstep(139.,154.,length(fieldPos.xz));
      float contact=mix(.72,1.,smoothstep(.0,1.8,fieldPos.y));
      diffuseColor.rgb*=contact*(1.+scale*(.08*grain+.045*panel)+trees*.11*grain);
    `)
  }
  field.add(new T.Mesh(terrain,surface))
  return field
}
