import * as T from 'three'
import {inflateSync} from 'three/addons/libs/fflate.module.js'
import {reflectionInputs,type Radiance} from './radiance.ts'
import {bakeView,bellows,pedalFace,pedalMount,stickPivot} from './cabinDimensions.ts'
import type {Airframe} from './fleet.ts'

declare const CABIN_MESH:string
declare const CABIN_STICK:string
declare const CABIN_KITS:Record<Airframe,string>
declare const CABIN_PEDALS:{data:string;ends:number[]}
declare const CABIN_BAKE:string

// The entire bow, sill, instrument cases and even recessed fasteners
// are one indexed mesh. No object construction per switch or per frame.
export function cabinGeometry(encoded=CABIN_MESH){
  const binary=atob(encoded),packed=new Uint8Array(binary.length)
  for(let i=0;i<binary.length;i++)packed[i]=binary.charCodeAt(i)
  const bytes=inflateSync(packed)
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
  const n=view.getUint32(0,true),len=view.getUint32(4,true)
  if(n>65535||bytes.length!==8+n*16+len*2)throw Error('Invalid cockpit mesh')
  const base=bytes.byteOffset+8
  const p=new Int16Array(bytes.buffer,base,3*n)
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.BufferAttribute(Float32Array.from(p,v=>v*.00005),3))
  geom.setAttribute('normal',new T.BufferAttribute(new Int8Array(bytes.buffer,base+6*n,n*3),3,true))
  const coat=new T.InterleavedBuffer(new Uint8Array(bytes.buffer,base+9*n,n*6),6)
  geom.setAttribute('paint',new T.InterleavedBufferAttribute(coat,3,0,true))
  geom.setAttribute('finish',new T.InterleavedBufferAttribute(coat,3,3,true))
  geom.setAttribute('visibility',new T.BufferAttribute(new Uint8Array(bytes.buffer,base+15*n,n),1,true))
  geom.setAttribute('joint',new T.Uint8BufferAttribute(n*2,2,true))
  geom.setIndex(new T.BufferAttribute(new Uint16Array(bytes.buffer,base+16*n,len),1))
  geom.computeBoundingSphere()
  return geom
}

// Zero is reserved for the fixed shell and its eye-space ambient map.
// On the column the pedestal stays still and the gaiter bends progressively.
export function stickGeometry(encoded=CABIN_STICK){
  const g=cabinGeometry(encoded)
  const {position,joint}=g.attributes
  for(let i=0;i<position.count;i++){
    const w=T.MathUtils.smoothstep(position.getY(i)-stickPivot[1],...bellows)
    joint.setX(i,(1+254*w)/255)
  }
  g.boundingSphere!.radius+=.112
  return g
}

export function trimGeometry(id:Airframe,encoded=CABIN_KITS[id]){
  const g=cabinGeometry(encoded)
  // These interchangeable fittings have their own vertex occlusion.
  // Skip the fixed shell's projected map without applying any deflection.
  for(let i=0;i<g.attributes.joint.count;i++)g.attributes.joint.setX(i,1/255)
  return g
}

export function pedalGeometry(encoded=CABIN_PEDALS){
  const g=cabinGeometry(encoded.data)
  const [front,rear]=encoded.ends
  const tag=g.attributes.joint
  for(let i=0;i<tag.count;i++)tag.setXY(i,1/255,i<front?1/3:i<rear?2/3:1)
  g.boundingSphere!.radius+=pedalMount.travel*1.2
  return g
}

// Mip-filtered graphite grain, longer brush marks and occasional scratches.
// Project in cabin coordinates so texture stays fixed when the pilot turns.
function finishTile(){
  const size=256,bytes=new Uint8Array(size*size*4)
  let seed=0x5377d
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  for(let y=0;y<size;y++){
    const streak=random()
    for(let x=0;x<size;x++){
      const p=(y*size+x)*4
      bytes[p]=255*random()
      bytes[p+1]=255*(streak*.64+random()*.36)
      bytes[p+2]=255*random()
      bytes[p+3]=255
    }
  }
  for(let i=0;i<130;i++){
    const x=random()*size,y=random()*size,len=2+random()**3*48
    const t=(random()-.5)*Math.PI*(i%3===0?1:.14)
    for(let j=0;j<len;j++){
      const px=Math.floor(x+j*Math.cos(t))&255,py=Math.floor(y+j*Math.sin(t))&255
      bytes[(py*size+px)*4+3]=255-Math.sin(j*Math.PI/len)*(90+random()*165)
    }
  }
  const t=new T.DataTexture(bytes,size,size)
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.minFilter=T.LinearMipMapLinearFilter;t.magFilter=T.LinearFilter
  t.generateMipmaps=true;t.needsUpdate=true
  return t
}

export function cabinMaterial(light:Radiance,ready?:()=>void){
  const active={value:0}
  const texture=new T.TextureLoader().load(CABIN_BAKE,()=>{
    active.value=1
    ready?.()
  })
  const {scale,width,height}=bakeView
  return new T.ShaderMaterial({
    uniforms:{...light.uniforms,grain:{value:finishTile()},enamel:{value:new T.Color(1,1,1)},
      stickPose:{value:new T.Matrix3()},pivot:{value:new T.Vector3(...stickPivot)},
      suspension:{value:new T.Vector4(pedalMount.y,pedalMount.front,pedalMount.rear,pedalMount.length)},
      pedal:{value:new T.Vector3()},
      lightMapEye:{value:texture},activeBake:active,projectionScale:{value:new T.Vector2(scale/width,scale/height)}},
    vertexShader:`
      attribute vec3 paint,finish;
      attribute float visibility;
      attribute vec2 joint;
      uniform vec4 suspension;
      uniform vec3 pedal;
      uniform mat3 stickPose;
      uniform vec3 pivot;
      varying vec3 vPos,vView,vN,vPaint,vFinish,localSun;
      uniform vec3 lightVector;
      varying vec2 vOcc;
      void main(){
        vPos=position;
        vec3 p=position;
        vN=normal;
        if(joint.y>.1){
          float side=sign(position.x);
          if(joint.y>.9){
            p.yz+=vec2(pedal.y,side*pedal.z);
          }else{
            vec2 axle=vec2(suspension.x,joint.y<.5?suspension.y:suspension.z);
            float s=-side*pedal.x,c=1.-pedal.y/suspension.w;
            mat2 turn=mat2(c,s,-s,c);
            p.yz=axle+turn*(position.yz-axle);
            vN.yz=turn*normal.yz;
          }
        }else if(joint.x>0.){
          float bend=max(0.,(joint.x*255.-1.)/254.);
          p=mix(p,pivot+stickPose*(p-pivot),bend);
          vN=mix(normal,stickPose*normal,bend);
        }
        vec4 v=modelViewMatrix*vec4(p,1.);
        vView=-v.xyz*mat3(modelViewMatrix);
        localSun=lightVector*mat3(modelMatrix);
        vFinish=finish;vPaint=paint*paint;vOcc=vec2(visibility,1.-step(.001,joint.x));
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:reflectionInputs+`
      varying vec3 vPos,vView,vN,vPaint,vFinish,localSun;
      varying vec2 vOcc;
      uniform mat4 modelMatrix;
      uniform sampler2D grain,lightMapEye;
      uniform vec2 projectionScale;
      uniform float activeBake;
      uniform vec3 enamel;
      uniform vec3 pedal;
      void main(){
        vec3 n=normalize(vN);
        vec3 eye=normalize(vView);
        float edge=1.-clamp(dot(n,eye),0.,1.);
        vec2 pp=vPos.xy*projectionScale/max(.16,-vPos.z);
        float useMap=(1.-smoothstep(.464,.5,max(abs(pp.x),abs(pp.y))))
          *smoothstep(.25,.42,-vPos.z)*activeBake*vOcc.y;
        vec3 bake=texture2D(lightMapEye,.5+pp).rgb;
        float contact=mix(vOcc.x,bake.r,useMap);
        float sky=mix(vOcc.x,bake.g,useMap);
        // Below the eye map, move a soft shadow over the heel mat with
        // each suspended pedal. Keep clear of the centre pedestal.
        if(vOcc.y>.5&&vPos.y<-.818&&vPos.z<-.38){
          vec2 d=abs(vec2(abs(vPos.x)-${pedalFace.x},vPos.z+${-pedalFace.z}+.007-sign(vPos.x)*pedal.z));
          float gap=1.-smoothstep(.0,.062,max(d.x-.059,d.y-.025));
          contact*=1.-.75*gap;sky*=1.-.65*gap;
        }
        float cover=.052+.948*contact*contact;
        vec2 uv=(vPos.xy+vPos.z*vec2(-.38,.71))*3.45;
        vec4 fine=texture2D(grain,uv);
        vec4 mottling=texture2D(grain,uv*.166+vec2(0.,.213));
        vec4 stains=texture2D(grain,uv*.025+vec2(.05,.114));
        // Bare metal keeps long brush marks. The paint is stippled and
        // only reveals the substrate on small portions of raised lips.
        float machined=smoothstep(.6,.83,vFinish.y);
        float wear=smoothstep(.31,.85,bake.b)*useMap*vFinish.z;
        wear*=smoothstep(.36,.73,mottling.g*.45+fine.g*.24+stains.b*.31);
        float scratches=(1.-fine.a)*vFinish.z;
        float chip=clamp(wear+scratches*.47,0.,.91);
        float rough=clamp(vFinish.x+.17*(fine.r-.5)+.25*(mottling.b-.5)-chip*.49,.19,.99);
        float alloy=mix(vFinish.y,.92,chip);
        float graininess=.97+(fine.r-.5)*.52+(fine.g-.5)*(.11+.33*machined)+(mottling.b-.5)*.23+(stains.b-.5)*.25;
        vec3 pigment=vPaint*graininess*mix(enamel,vec3(1.),alloy);
        pigment=mix(pigment,vec3(.42,.38,.31),chip*.89);
        // Perturb the normal in the fixed seat frame. The mip chain
        // flattens the grain naturally when the projected area shrinks.
        vec3 relief=vec3(fine.r-.5,mix(fine.b,fine.g,machined)-.5,mottling.r-.5);
        n=normalize(n+(relief-n*dot(n,relief))*(.09+.055*alloy));
        vec3 worldN=mat3(modelMatrix)*n;
        vec3 reflected=reflect(-eye,n);
        vec3 reflectDir=mat3(modelMatrix)*reflected;
        float up=clamp(.5+worldN.y*.5,0.,1.);
        vec3 dome=mix(bounceTint,zenithTint,up);
        vec3 indirect=(mix(vec3(.4,.392,.375),dome,.39)+.31*up)*skyStrength*(.28+.72*sky);
        float facing=max(0.,dot(lightVector,worldN));
        // Project the bow and the brow onto the panel along the sunlight.
        // This shadow moves in a bank, with no second shadow-map pass.
        float hood=smoothstep(-.34,-.21,vPos.y);
        float rise=max(.01,localSun.y);
        float dz=(-.24-vPos.y)/rise;
        float under=1.-smoothstep(-.863,-.804,vPos.z+dz*localSun.z);
        float reach=(-.63-vPos.z)/max(.035,localSun.z);
        vec2 ray=(vPos.xy+reach*localSun.xy)/vec2(.75,.439);
        float bow=1.-smoothstep(.057,.165,abs(length(ray)-1.));
        bow*=smoothstep(.0,.12,localSun.z)*step(0.,reach);
        float exposure=(1.-.88*under*(1.-hood))*(1.-.87*bow);
        exposure*=smoothstep(-.42,.15,localSun.y);
        float key=facing+max(0.,localSun.y)*.05;
        float crown=smoothstep(.04,.24,vPos.y);
        // A setting sun rakes one side of the arch. The front flange
        // itself is mostly shaded by the return above it.
        float flank=smoothstep(-.6,.38,localSun.x*vPos.x+.46*localSun.z);
        float rimKey=mix(.51,1.,flank);
        float reflectance=1.-crown*.37;
        exposure*=mix(.57,1.,sky);
        vec3 paintLight=pigment*(indirect*rimKey+directTint*key*1.62*exposure)*cover*reflectance;
        float polish=(1.-rough)*(1.-rough);
        vec3 reflection=environmentBand(reflectDir,.062+.49*rough);
        float spec=pow(max(0.,dot(lightVector,reflectDir)),mix(245.,7.,rough*rough));
        // A face looking into the dark seat should not mirror the sky.
        // Narrow upward-facing chamfers still catch a strip of daylight.
        float window=smoothstep(-.08-.3*rough,.16+.25*rough,reflected.y+.28*abs(reflected.x));
        float fresnel=.037+.47*pow(edge,4.);
        vec3 specular=reflection*mix(vec3(fresnel),pigment*.84+vec3(fresnel),alloy)
          *polish*cover*rimKey*mix(.16,1.37,window);
        specular+=directTint*spec*polish*(.085+alloy*1.34)*exposure*cover;
        // Low light bounces up from the panel, restrained enough to keep
        // the canopy black in silhouette against a bright cloud deck.
        vec3 foot=vec3(.0016,.00138,.0011)*(1.-hood)*cover;
        gl_FragColor=vec4(paintLight+specular+foot,1.);
        #include <colorspace_fragment>
      }`
  })
}
