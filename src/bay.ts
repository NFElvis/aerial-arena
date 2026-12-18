import * as T from 'three'
import {Reflector} from 'three/addons/objects/Reflector.js'

// Instanced steelwork. These coordinates are shared by the moving camera,
// reflective apron and the actual display aircraft. +Y is up, +Z is indoors.
export const bayAngle=2.31-Math.PI
export function building(world:T.Scene,halo:T.Texture){
  const scene=new T.Group()
  scene.rotation.y=bayAngle;world.add(scene)
  const steel=0x657078,black=0x151f29,trim=0x697078,yellow=0xd79629
  const line=new T.Vector3(),up=new T.Vector3(0,1,0)
  const batches=[new T.MeshStandardMaterial({metalness:.18,roughness:.69,envMapIntensity:.31}),
    new T.MeshBasicMaterial({toneMapped:false})].map(material=>({material,parts:[] as {m:T.Matrix4,c:T.Color}[]}))
  function box(x:number,y:number,z:number,w:number,h:number,d:number,col:number,lit=0,q=new T.Quaternion()){
    const m=new T.Matrix4().compose(new T.Vector3(x,y,z),q,new T.Vector3(w,h,d))
    batches[+!!lit].parts.push({m,c:new T.Color(col).multiplyScalar(lit||1)})
  }
  function beam(x:number,y:number,z:number,X:number,Y:number,Z:number,r:number,c=steel){
    line.set(X-x,Y-y,Z-z)
    box((x+X)/2,(y+Y)/2,(z+Z)/2,r,line.length(),r,c,0,new T.Quaternion().setFromUnitVectors(up,line.normalize()))
  }
  function glow(x:number,y:number,z:number,size:number,warm:boolean){
    const sprite=new T.Sprite(new T.SpriteMaterial({map:halo,color:warm?0xff932c:0x98d9ff,transparent:true,
      depthWrite:false,blending:T.AdditiveBlending,opacity:warm?.36:.19}))
    sprite.position.set(x,y,z);sprite.scale.setScalar(size);scene.add(sprite)
  }
  // Human-scale features break up the long walls. Keep the central span
  // clear, including the full route through the raised door.
  const wall=-19,door=11.6,frame=0x48545b,cladding=0x9ca4a5,white=0xcad0cd
  // Repeated fixtures share two draw calls, including the reflection pass.
  const pipes=[new T.MeshStandardMaterial({roughness:.51,metalness:.32}),
    new T.MeshBasicMaterial({toneMapped:false})].map(material=>({material,parts:[] as {m:T.Matrix4,c:T.Color}[]}))
  const round=(x:number,y:number,z:number,r:number,h:number,c:number,axis='y',lit=false)=>{
    const rotation=new T.Quaternion().setFromEuler(new T.Euler(axis==='z'?Math.PI/2:0,0,axis==='x'?Math.PI/2:0))
    const m=new T.Matrix4().compose(new T.Vector3(x,y,z),rotation,new T.Vector3(r,h,r))
    pipes[+lit].parts.push({m,c:new T.Color(c)})
  }
  const sign=(x:number,y:number,z:number,w:number,h:number,word:string,ink:string,paper:string)=>{
    const c=document.createElement('canvas');c.width=512;c.height=256
    const g=c.getContext('2d')!
    g.fillStyle=paper;g.fillRect(0,0,512,256)
    g.fillStyle=ink;g.textAlign='center';g.textBaseline='middle';g.font='bold 207px Arial'
    g.fillText(word,256,138,469)
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
    const board=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map,transparent:true,roughness:.76}))
    board.position.set(x,y,z);scene.add(board)
  }
  box(0,12,5,52,.28,49,0x9eaaa9)
  box(0,5.96,29,52,12,.29,cladding)
  box(0,10.42,wall,52,3.15,.33,cladding)
  for(const s of [-1,1]){
    box(s*18.8,5.95,wall,14.4,11.91,.28,cladding)
    box(s*25.8,5.95,5,.31,11.91,48,cladding)
    box(s*18.8,.52,wall+.145,14.4,1.04,.1,0x70797c)
    for(let i=0;i<72;i++)box(s*(door+i*.2),6.2,wall+.15,.056,10.32,.045,0x858f93)
    for(let i=0;i<160;i++)box(s*25.62,6,wall+i*.3,.072,11.9,.066,0x8b9294)
    for(const y of [1.1,3,5,7,8.9,11.34]){
      box(s*18.8,y,wall+.24,14.4,.133,.16,steel)
      box(s*25.54,y,5,.155,.142,48,steel)
    }
    for(const x of [11.51,18.65,25.42]){
      box(s*x,5.77,wall+.44,.16,11.54,.5,frame)
      for(const a of [.24,.69])box(s*x,5.77,wall+a,.42,11.54,.074,steel)
      box(s*x,.42,wall+.5,.56,.84,.68,0x596265)
      box(s*x,.95,wall+.713,.43,.18,.045,yellow)
    }
    beam(s*18.66,1.1,wall+.4,s*25.4,8.93,wall+.4,.099,frame)
    beam(s*18.66,8.93,wall+.41,s*25.4,1.1,wall+.41,.099,frame)
    for(let k=0;k<7;k++){
      const z=wall+7.9*k
      box(s*25.18,5.64,z,.48,11.28,.38,frame)
      box(s*24.95,5.61,z,.075,11.2,.63,steel)
      beam(s*24.9,7.45,z,s*22.6,10.4,z,.18)
      if(k===6)continue
      box(s*25.34,7.97,z+3.9,.13,1.94,7.26,frame)
      for(let j=0;j<6;j++)box(s*25.245,7.97,z+.96+1.18*j,.084,1.72,1.11,0xc6d9e1,.56)
      box(s*25.2,7.92,z+3.9,.05,.045,7.22,steel)
    }
  }
  // The service end is in shot for half of the orbit. Keep the centre
  // line open and put the crew rooms and storage against the perimeter.
  const back=28.65,slate=0x46535b,concrete=0x707777
  box(0,.62,back,51.4,1.24,.44,concrete)
  for(let i=-98;i<=98;i++)box(i*.26,6.4,back+.18,.072,10.45,.08,0x7f898d)
  for(const y of [1.27,3.12,4.94,7.25,9.3,11.34])box(0,y,back+.02,51.4,.13,.16,steel)
  for(const s of [-1,1]){
    for(const x of [5.48,12.12,18.68,25.32]){
      box(x*s,5.8,back-.2,.29,11.6,.5,frame)
      for(const z of [back-.45,back])box(x*s,5.82,z,.52,11.64,.07,steel)
      box(x*s,.5,back-.27,.64,1,.66,slate)
    }
    for(const x of [8.8,15.4,22.0]){
      box(s*x,8.15,back-.08,6.2,1.98,.15,frame)
      for(let j=-2;j<=2;j++){
        const shade=.34+.10*(.5+.5*Math.cos(x*13+j*7))
        box(s*x+j*1.19,8.15,back-.18,1.12,1.77,.06,0xc0d1da,shade)
      }
      box(s*x,8.33,back-.24,6.14,.054,.07,steel)
    }
    beam(s*18.85,1.39,28.24,s*25.04,6.99,28.24,.09)
    beam(s*25.04,1.39,28.22,s*18.85,6.99,28.22,.09)
  }
  // Closed roller shutter, tracks, narrow strip of wired glass and a lintel.
  box(0,3.18,28.43,10.6,6.36,.49,0x29343a)
  box(0,3.05,28.16,9.83,6.1,.18,0x788489)
  for(let k=0;k<26;k++)box(0,k*.234+.1,28.04,9.84,.034,.054,0x515c60)
  for(let k=-3;k<=3;k++){
    box(k*1.28,2.25,28,.99,.5,.12,frame)
    box(k*1.28,2.25,27.925,.89,.395,.033,0x233647)
  }
  box(0,6.06,28,10.4,.51,.58,steel)
  box(0,.085,28,9.88,.15,.15,black)
  for(const s of [-1,1]){
    box(s*5.02,2.93,28,.24,5.86,.32,slate)
    round(s*5.48,.58,27.18,.085,1.16,yellow)
    round(s*5.48,.92,27.18,.088,.1,black)
    if(s===1)for(const h of [6.5,6.68])round(0,h,27.95,.053,49.8,slate,'x')
    box(s*3.7,6.02,27.68,1.69,.09,.14,0xffffec,.75)
  }
  // Glazed crew room with a shallow canopy and bench. Give the panes
  // slightly different values so they read as a room beyond the railing.
  box(12.12,1.85,27.93,12.4,3.7,1.61,0x809094)
  box(12.12,.45,27.1,12.44,.9,.11,slate)
  box(12.12,3.68,27.52,12.72,.22,2.65,frame)
  box(12.12,3.52,26.4,12.48,.069,.22,0xb4bfc3)
  for(let k=0;k<7;k++){
    const x=6.94+k*1.32
    box(x,2.08,27.02,1.34,1.72,.15,frame)
    box(x,2.08,26.93,1.22,1.58,.071,0x8196a1,.42+.25*Math.cos(k*4.67))
    box(x,2.45,26.86,1.3,.05,.07,steel)
    for(let j=0;j<4+(k%3);j++)box(x,2.79-j*.082,26.87,1.24,.046,.056,0x79848a)
  }
  box(16.77,1.39,27.03,1.73,2.78,.28,slate)
  box(16.77,1.32,26.85,1.48,2.64,.11,0x365366)
  box(16.77,1.87,26.78,.97,.97,.046,0x46545d)
  box(16.3,1.01,26.71,.31,.05,.14,white)
  box(16.77,3.04,26.84,.63,.27,.11,0x248464,.84)
  for(const x of [7.64,11.67,16.23])box(x,3.46,26.64,1.88,.059,.16,0xfff6df,1.2)
  box(10.93,.94,26.5,6.8,.13,.71,0x36454b)
  for(const x of [7.65,10.94,14.21])box(x,.45,26.5,.08,.9,.58,slate)
  // A small run of equipment lockers and a parts rack on the opposite wall.
  for(let j=0;j<7;j++){
    const x=-6.96-.75*j
    box(x,1.08,27.4,.734,2.16,.82,0x4e6470)
    box(x,.15,26.98,.72,.19,.04,black)
    for(const y of [1.77,1.85,1.93])box(x,y,26.98,.46,.022,.019,frame)
    box(x+.21,1.07,26.97,.044,.24,.075,white)
  }
  for(let i=0;i<5;i++){
    const x=-13.05-i*1.69
    box(x,1.99,27.7,.089,3.98,1.04,0x314960)
    if(i===4)continue
    for(let j=0;j<4;j++){
      box(x-.84,.22+j*.95,27.7,1.69,.092,1.02,0x9e592c)
      const h=.48+.18*Math.sin(i*8+j*2.4)
      box(x-.84,.27+j*.95+h*.5,27.7,1.23,h,.83,(i+j)%3===0?0x8c8067:0x39474d)
    }
  }
  // Compact mobile service trolley beside the personnel door.
  function trolley(x:number,z:number){
    for(const d of [-.83,.83])for(const side of [-1,1]){
      round(x+d,.29,z+side*.64,.287,.19,0x182029,'z')
      round(x+d,.29,z+side*.66,.153,.21,0x72797b,'z')
    }
    box(x,.52,z,2.62,.26,1.14,frame)
    box(x,.94,z,2.22,.79,1.12,0xafa88e)
    box(x,1.37,z,2.27,.08,1.16,0xddd8bb)
    for(const s of [-1,1]){
      box(x+.33,.99,z+s*.568,1.28,.55,.033,steel)
      for(let i=0;i<12;i++)box(x-.179+i*.092,.99,z+s*.6,.039,.411,.05,black)
      box(x-.78,1.11,z+s*.58,.39,.27,.038,slate)
      box(x-.78,.87,z+s*.585,.39,.08,.04,yellow)
      beam(x-1.12,.55,z+s*.38,x-2.41,.27,z,.069,trim)
    }
    round(x-2.39,.15,z,.14,.078,0x202629,'z')
  }
  trolley(-15.5,22.9)
  trolley(15.91,-15.31)
  // Keep the camera clear of the low service aisles at both sides.
  for(const s of [-1,1]){
    box(s*25.35,.59,5,.36,1.18,47,concrete)
    for(const z of [-4.25,3.68,11.62,19.51]){
      box(s*24.83,.46,z,.72,.92,.86,0x525d62)
      box(s*24.84,.95,z,.72,.12,.77,yellow)
    }
    for(const z of [-1.86,-.52,.82,2.16]){
      box(s*24.73,1.22,z,1.01,2.44,1.31,0x52616b)
      box(s*24.16,1.23,z,.13,2.23,1.19,0x344754)
      for(const h of [.38,1.11,1.83])box(s*24.09,h,z,.06,.06,.86,trim)
    }
  }
  // The open door is one overhead leaf, not a wall of luminous trim.
  box(0,9.11,wall,23.64,.48,.9,frame)
  box(0,8.94,wall-4.44,23.14,.17,8.9,0xb5bdbc)
  for(let i=0;i<7;i++)box(0,8.78,wall-.12-i*1.43,23.14,.17,.11,trim)
  for(let i=-4;i<=4;i++)box(i*2.852,8.71,wall-4.45,.115,.105,8.91,trim)
  for(const s of [-1,1]){
    box(s*11.31,4.4,wall,.19,8.8,.58,white)
    beam(s*11.33,5.35,wall-.12,s*11.33,8.65,wall-3,.149,trim)
    for(let j=0;j<3;j++){
      const x=s*(11.84+j*.72)
      round(x,.58,wall+1.36,.071,1.16,yellow)
      round(x,.92,wall+1.36,.073,.131,black)
      box(x,.031,wall+1.36,.21,.062,.21,steel)
    }
  }
  // Open triangular roof webs and longitudinal purlins.
  for(let i=-17;i<=17;i++)box(i*1.49,11.65,5,.09,.24,48,trim)
  for(let k=0;k<7;k++){
    const z=wall+7.9*k
    for(const y of [9.96,11.49])box(0,y,z,50.7,.165,.23,frame)
    for(let i=0;i<30;i++){
      const x=i*1.69-25.35
      beam(x,i%2?11.49:9.96,z,x+1.69,i%2?9.96:11.49,z,.089,steel)
      if(!(i%2))box(x,10.72,z,.069,1.53,.074,steel)
    }
    if(!k)continue
    for(const x of [-18,-9,0,9,18]){
      box(x,10.32,z-3.24,.028,2.49,.034,black)
      round(x,9.17,z-3.24,.22,.156,frame)
      round(x,9.072,z-3.24,.223,.041,0xfaffff,'y',true)
      if(k<4)glow(x,9.02,z-3.24,2.55,false)
    }
  }
  // Sliding personnel doors, high wired glazing, a bay marking and hose reel.
  for(const s of [-1,1]){
    const x=s*16.7
    box(x,1.2,wall+.35,1.38,2.4,.23,frame)
    box(x,1.14,wall+.486,1.24,2.28,.07,0x87918b)
    box(x+.25,1.61,wall+.535,.372,.742,.06,0x273947)
    box(x-.31,1.06,wall+.56,.37,.058,.117,trim)
    sign(x,2.656,wall+.54,.55,.246,'EXIT','#ffffff','#22775a')
    for(const j of [13.43,15.05]){
      box(s*j,4.024,wall+.36,1.6,1.71,.19,frame)
      for(const d of [-.37,.37])box(s*j+d,4.024,wall+.48,.685,1.57,.054,0x7196a4,.58)
      box(s*j,4.33,wall+.52,1.55,.054,.064,frame)
    }
    round(s*12.46,1.42,wall+.44,.32,.23,0x792f24,'z')
    round(s*12.46,1.42,wall+.606,.249,.13,0xb53e2a,'z')
    box(s*12.7,.75,wall+.51,.052,1.05,.11,0x75251f)
    sign(s*15.1,6.036,wall+.37,3.46,1.76,'03','#36404a','#00000000')
  }
  // Rolling tool chests and storage at the perimeter.
  for(const [x,z] of [[-20,-16.4],[-18.4,-16.6],[-14.4,-17.2],[18,-16.1],[20,-17],[18,19]]){
    const enamel=x===-14.4?0x963329:0x364f64
    box(x,.62,z,1.39,.93,.8,enamel)
    for(const y of [.32,.54,.76,.98]){
      box(x,y,z+.41,1.31,.185,.036,enamel)
      box(x,y+.071,z+.44,1.16,.021,.017,trim)
    }
    box(x,1.115,z,1.44,.065,.84,black)
    for(const a of [-.566,.566])for(const b of [-.31,.31])box(x+a,.096,z+b,.151,.192,.092,black)
  }
  for(const z of [-19,-19.18,-19.36])box(0,.005,z,22.9,.015,.049,trim)
  const stairX=-21.5
  for(const a of [-.52,.52]){
    const x=stairX+a
    beam(x,.13,-9,x,2.22,-12.4,.074,steel)
    beam(x,1.07,-9,x,3.16,-12.4,.048,yellow)
    box(x,1.595,-12.4,.077,3.15,.077,frame)
    box(x,1.595,-13.8,.077,3.15,.077,frame)
    for(const z of [-9,-10.7,-12.4])box(x,.57+(z+9)*(-.61),z,.052,1.019,.052,yellow)
    for(const y of [2.65,3.15])box(x,y,-13.1,.053,.057,1.43,yellow)
    box(x,.17,-11.38,.082,.104,4.96,steel)
  }
  for(let i=0;i<10;i++)box(stairX,.24+i*.213,-9.14-i*.341,1.09,.057,.35,trim)
  box(stairX,2.186,-13.02,1.1,.109,1.62,trim)
  for(const {material,parts} of pipes){
    const mesh=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,24),material,parts.length)
    mesh.name=material instanceof T.MeshBasicMaterial?'Lamps':'Fixtures'
    parts.forEach(({m,c},i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)})
    scene.add(mesh)
  }
  for(const {material,parts} of batches){
    if(material instanceof T.MeshStandardMaterial){
      material.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 bayPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nbayPos=(instanceMatrix*vec4(position,1.)).xyz;')
        shader.fragmentShader='varying vec3 bayPos;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
          float aperture=exp(-.0035*pow(abs(bayPos.z+18.),2.)-.008*bayPos.x*bayPos.x);
          float skirting=smoothstep(-.32,2.8,bayPos.y);
          float top=1.-smoothstep(6.,13.,bayPos.y);
          float pools=pow(.5+.5*cos(bayPos.x*.697),5.)*smoothstep(5.,9.,bayPos.y);
          float ao=.16+.12*skirting+.21*top+aperture*.93+.18*pools;
          float ribs=1.-.17*exp(-12.*abs(fract(bayPos.x*5.)-.5));
          float rails=1.-.29*exp(-7.*abs(fract((bayPos.y+.12)*.5)-.5));
          float weather=.95+.045*sin(bayPos.x*4.+sin(5.*bayPos.z))+.038*cos(bayPos.x*1.78+bayPos.y*.43);
          float backWall=smoothstep(25.,28.,bayPos.z);
          ao*=mix(1.,.49+.19*skirting+.09*top,backWall);
          outgoingLight*=ao*weather*mix(1.,ribs*rails,1.-smoothstep(-18.87,-18.66,bayPos.z));
          #include <opaque_fragment>`)
      }
    }
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),material,parts.length)
    mesh.name=material instanceof T.MeshBasicMaterial?'Light strips':'Steelwork'
    parts.forEach(({m,c},i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)})
    scene.add(mesh)
  }
}

// Project the real scene into the apron. Vary the blur in world coordinates
// so seams, scuffs and lane paint stay fixed during the camera move.
export function apron(){
  const floor=new Reflector(new T.PlaneGeometry(142,111),{
    textureWidth:960,textureHeight:540,multisample:0,clipBias:.001,
    shader:{
      name:'Polished apron',uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null}},
      vertexShader:`
        uniform mat4 textureMatrix;
        varying vec4 mirror;
        varying vec3 world;
        void main(){
          world=(modelMatrix*vec4(position,1.)).xyz;
          mirror=textureMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        }`,
      fragmentShader:`
        varying vec3 world;
        varying vec4 mirror;
        uniform sampler2D tDiffuse;
        float hash(vec2 p){
          vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));
          v+=dot(v,v.yzx+33.33);
          return fract((v.x+v.y)*v.z);
        }
        float noise(vec2 p){
          vec2 q=floor(p),u=fract(p);u=u*u*(3.-2.*u);
          return mix(mix(hash(q),hash(q+vec2(1,0)),u.x),
            mix(hash(q+vec2(0,1)),hash(q+1.),u.x),u.y);
        }
        void main(){
          vec2 p=mat2(.6737,-.739,.739,.6737)*world.xz, uv=mirror.xy/mirror.w;
          float stone=.5*noise(p*2.)+.3*noise(p*6.)+.2*noise(p*22.);
          float grain=noise(p*vec2(23.,53.))-.5;
          float brushed=noise(p*vec2(2.,18.))-.5;
          uv+=vec2(grain*.003,(brushed*.022+grain*.013+(.5-stone)*.037));
          vec3 sky=vec3(0.);
          for(int i=-4;i<=4;i++){
            float t=float(i)/4.;
            sky+=texture2D(tDiffuse,uv+vec2(grain*.003,t*(.019+.04*stone))).rgb*(1.-abs(t)*.75)/5.25;
          }
          vec2 tile=abs(fract((p+.7)/5.+.5)-.5)*5.;
          float seam=smoothstep(.002,.019+fwidth(p.y)*.11,min(tile.x,tile.y));
          float line=min(abs(p.x),abs(abs(p.x)-10.3));
          if(p.y>5.4&&abs(p.x)<4.)line=1.;
          if(abs(p.x)<1.22)line=min(line,abs(p.y-5.4));
          float ochre=(1.-smoothstep(.047,.072,line))*smoothstep(.1,.43,stone+grain*.32);
          float tracks=exp(-125.*pow(abs(abs(p.x+.19*sin(.35*p.y))-1.92),2.));
          float daylight=smoothstep(-2.,19.,-p.y)*(1.-smoothstep(7.,14.,abs(p.x)));
          float edges=smoothstep(0.,3.,min(26.-abs(p.x),19.+p.y));
          float inside=mix(.51,1.,edges);
          float clouds=noise(p*.57)+.32*noise(p*3.6);
          vec3 shell=vec3(.144,.161,.179)*(.67+.28*stone+.20*clouds+.085*grain);
          shell=mix(shell,vec3(.78,.474,.095),ochre*.79);
          shell*=1.-tracks*.24*noise(p*vec2(28.,.8));
          vec3 result=shell*(inside+daylight*2.2)+min(sky,vec3(3.))*(.029+.064*stone);
          vec2 stairs=(p-vec2(-21.5,-11.4))*vec2(1.15,.37);
          vec2 tools=(p-vec2(-19.,-16.5))*vec2(.49,1.45);
          result*=1.-.42*exp(-dot(stairs,stairs))-.49*exp(-dot(tools,tools));
          vec2 cart=(p-vec2(15.9,-15.3))*vec2(.62,1.18);
          vec2 spare=(p-vec2(-15.5,22.9))*vec2(.62,1.18);
          result*=1.-.58*exp(-dot(cart,cart))-.56*exp(-dot(spare,spare));
          result*=1.-.67*smoothstep(24.65,28.2,p.y);
          if(p.y< -19.){
            // The raised door shades the first slabs beyond the threshold.
            float overhang=smoothstep(26.,26.52,-p.y+p.x*.16);
            float taxi=abs(length(vec2(abs(p.x)-16.,p.y+36.))-16.);
            if(p.y< -52.||abs(p.x)>16.)taxi=abs(p.y+52.);
            if(p.y> -36.)taxi=10.;
            float paint=max(ochre*(1.-smoothstep(36.,37.,-p.y)),1.-smoothstep(.09,.11+fwidth(taxi)*.6,taxi));
            vec3 slab=vec3(.46,.45,.424)*(.68+.22*stone+.19*clouds+.048*grain);
            slab*=1.-.16*tracks-.34*smoothstep(7.95,8.1,abs(p.y+52.))*smoothstep(58.,65.,-p.y);
            slab=mix(slab,vec3(.92,.55,.074),paint*.86);
            result=mix(slab*vec3(.33,.4,.49),slab*1.54,overhang);
            result=mix(result,vec3(.64,.65,.66),smoothstep(55.,82.,-p.y)*.23);
          }
          result*=mix(.6,1.,seam)*(1.-.23*exp(-.011*dot(p,p)));
          gl_FragColor=vec4(result,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }
  })
  floor.rotation.set(-Math.PI/2,bayAngle,0,'YXZ')
  floor.position.set(0,0,-26.5).applyAxisAngle(new T.Vector3(0,1,0),bayAngle)
  return floor
}
