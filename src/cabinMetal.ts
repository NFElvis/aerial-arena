import * as T from 'three'
import {inflateSync} from 'three/addons/libs/fflate.module.js'
import {reflectionInputs,type Radiance} from './radiance.ts'
import {bakeView} from './cabinDimensions.ts'

declare const CABIN_MESH:string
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
  geom.setIndex(new T.BufferAttribute(new Uint16Array(bytes.buffer,base+16*n,len),1))
  geom.computeBoundingSphere()
  return geom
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
      lightMapEye:{value:texture},activeBake:active,projectionScale:{value:new T.Vector2(scale/width,scale/height)}},
    vertexShader:`
      attribute vec3 paint,finish;
      attribute float visibility;
      varying vec3 vPos,vView,vN,vPaint,vFinish,localSun;
      uniform vec3 lightVector;
      varying float vOcc;
      void main(){
        vPos=position;
        vec4 v=modelViewMatrix*vec4(position,1.);
        vView=-v.xyz; vN=normalMatrix*normal;
        localSun=lightVector*mat3(modelMatrix);
        vFinish=finish;vPaint=paint*paint;vOcc=visibility;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:reflectionInputs+`
      varying vec3 vPos,vView,vN,vPaint,vFinish,localSun;
      varying float vOcc;
      uniform sampler2D grain,lightMapEye;
      uniform vec2 projectionScale;
      uniform float activeBake;
      uniform vec3 enamel;
      void main(){
        vec3 n=normalize(vN);
        vec3 eye=normalize(vView);
        vec3 worldN=normalize(n*mat3(viewMatrix));
        vec3 viewRay=normalize(eye*mat3(viewMatrix));
        vec3 reflectDir=reflect(-viewRay,worldN);
        float edge=1.-clamp(dot(n,eye),0.,1.);
        vec2 pp=vPos.xy*projectionScale/max(.16,-vPos.z);
        float useMap=(1.-smoothstep(.464,.5,max(abs(pp.x),abs(pp.y))))
          *smoothstep(.25,.42,-vPos.z)*activeBake;
        vec3 bake=texture2D(lightMapEye,.5+pp).rgb;
        float contact=mix(vOcc,bake.r,useMap);
        float sky=mix(vOcc,bake.g,useMap);
        float cover=.075+.925*contact*contact;
        vec2 uv=(vPos.xy+vPos.z*vec2(-.38,.71))*3.45;
        vec4 fine=texture2D(grain,uv);
        vec4 mottling=texture2D(grain,uv*.166+vec2(0.,.213));
        vec4 stains=texture2D(grain,uv*.025+vec2(.05,.114));
        float wear=smoothstep(.21,.78,bake.b)*useMap*vFinish.z;
        wear*=smoothstep(.07,.73,mottling.g*.45+fine.g*.24+stains.b*.31);
        float scratches=(1.-fine.a)*vFinish.z;
        float chip=clamp(wear+scratches*.34,0.,.88);
        float rough=clamp(vFinish.x+.12*(fine.r-.5)+.21*(mottling.b-.5)-chip*.41,.19,.98);
        float alloy=mix(vFinish.y,.92,chip);
        float graininess=.91+(fine.r-.5)*.43+(fine.g-.5)*.12+(mottling.b-.5)*.27+(stains.b-.5)*.27;
        vec3 pigment=vPaint*graininess*mix(enamel,vec3(1.),alloy);
        pigment=mix(pigment,vec3(.34,.31,.25),chip*.89);
        float up=clamp(.5+worldN.y*.5,0.,1.);
        vec3 dome=mix(bounceTint,zenithTint,up);
        vec3 indirect=(mix(vec3(.375,.379,.39),dome,.47)+.26*up)*skyStrength*(.22+.78*sky);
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
        float key=facing+max(0.,localSun.y)*.078;
        float crown=smoothstep(.04,.24,vPos.y);
        // A setting sun rakes one side of the arch. The front flange
        // itself is mostly shaded by the return above it.
        float flank=smoothstep(-.6,.38,localSun.x*vPos.x+.46*localSun.z);
        float rimKey=mix(.51,1.,flank);
        float reflectance=1.-crown*.37;
        exposure*=mix(.57,1.,sky);
        vec3 paintLight=pigment*(indirect*rimKey+directTint*key*2.08*exposure)*cover*reflectance;
        float polish=(1.-rough)*(1.-rough);
        vec3 reflection=environmentBand(reflectDir,.062+.49*rough);
        float spec=pow(max(0.,dot(lightVector,reflectDir)),mix(245.,7.,rough*rough));
        float fresnel=.043+.45*pow(edge,4.);
        vec3 specular=reflection*mix(vec3(fresnel),pigment*.68+vec3(fresnel),alloy)*polish*cover*rimKey;
        specular+=directTint*spec*polish*(.11+alloy*1.39)*exposure;
        // Low light bounces up from the panel, restrained enough to keep
        // the canopy black in silhouette against a bright cloud deck.
        vec3 foot=vec3(.0025,.0022,.0021)*(1.-hood)*cover;
        gl_FragColor=vec4(paintLight+specular+foot,1.);
        #include <colorspace_fragment>
      }`
  })
}
