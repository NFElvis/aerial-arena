import * as T from 'three'
import {type RaidRound} from './types.ts'
import {storeLength} from '../airframe.ts'
import {motorLight,plume} from '../missileExhaust.ts'

const V=T.Vector3
const cap=2600
// Each layer is one draw, with a deterministic, soft edge. No particles
// integrate on render frames, so reversal and 1/4 speed keep their timing.
export class Puffs extends T.Points<T.BufferGeometry,T.ShaderMaterial>{
  private countUsed=0
  constructor(hot:boolean){
    const g=new T.BufferGeometry()
    for(const [name,n] of [['position',3],['radius',1],['tone',4]] as const)
      g.setAttribute(name,new T.BufferAttribute(new Float32Array(cap*n),n).setUsage(T.DynamicDrawUsage))
    const m=new T.ShaderMaterial({
      uniforms:{focus:{value:1}},transparent:true,depthWrite:false,toneMapped:false,
      blending:hot?T.AdditiveBlending:T.NormalBlending,defines:hot?{HOT:1}:{},
      vertexShader:`
        attribute float radius;
        attribute vec4 tone;
        uniform float focus;
        varying vec4 ink;
        varying float phase;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          ink=tone;
          phase=radius*.09;
          gl_PointSize=clamp(radius*focus/max(1.,-p.z),1.6,280.);
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        varying vec4 ink;
        varying float phase;
        float hash(vec2 s){return fract(sin(dot(vec2(17.62,8.43),s))*3216.32);}
        float noise(vec2 s){
          vec2 p=floor(s),u=fract(s);
          u=u*u*(3.-2.*u);
          return mix(mix(hash(p),hash(p+vec2(1,0)),u.x),
             mix(hash(p+vec2(0,1)),hash(p+vec2(1,1)),u.x),u.y);
        }
        void main(){
          vec2 d=gl_PointCoord*2.-1.;
          float r=dot(d,d);
          if(r>1.)discard;
          #ifdef HOT
            float w=pow(1.-sqrt(r),2.65);
            gl_FragColor=vec4(ink.rgb+vec3(.16,.24,.20)*w,ink.a*w);
          #else
            vec2 uv=d*3.8+phase;
            float grain=noise(uv)*.6+noise(uv*2.71)*.3+noise(uv*6.1)*.1;
            float w=1.-smoothstep(.02,1.,r+.63*(.42-grain));
            gl_FragColor=vec4(ink.rgb*(.71+.56*grain-.15*d.y),ink.a*w);
          #endif
        }`
    })
    super(g,m)
    this.frustumCulled=false
    this.renderOrder=hot?10:4
  }
  addPoint(p:T.Vector3,d:number,r:number,g:number,b:number,a:number){
    if(this.countUsed===cap||a<.002)return
    const k=this.countUsed++,attrs=this.geometry.attributes
    attrs.position.setXYZ(k,p.x,p.y,p.z)
    attrs.radius.setX(k,d)
    attrs.tone.setXYZW(k,r,g,b,a)
  }
  flush(px:number){
    this.material.uniforms.focus.value=px
    this.visible=this.countUsed>0
    this.geometry.setDrawRange(0,this.countUsed)
    if(this.visible)for(const a of Object.values(this.geometry.attributes)){
      if(!(a instanceof T.BufferAttribute))continue
      a.clearUpdateRanges()
      a.addUpdateRange(0,this.countUsed*a.itemSize)
      a.needsUpdate=true
    }
    this.countUsed=0
  }
}

const ribbons=32*64
type Sample={tick:number,p:T.Vector3}
// The two missiles on a twin rail have independent burn histories. The
// ribbon ends at the last *powered* sample, never at an inferred target.
export class Trails extends T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>{
  private paths=new Map<number,{life:number,width:number,samples:Sample[],frost:boolean}>()
  private side=new V()
  private dir=new V()
  constructor(){
    const g=new T.BufferGeometry()
    const index:number[]=[]
    for(let i=0;i<6*ribbons;i+=6)index.push(i,i+1,i+3,i+1,i+4,i+3,i+1,i+2,i+4,i+2,i+5,i+4)
    g.setIndex(index)
    for(const [k,n] of [['position',3],['color',4]] as const)
      g.setAttribute(k,new T.BufferAttribute(new Float32Array(6*ribbons*n),n).setUsage(T.DynamicDrawUsage))
    super(g,new T.MeshBasicMaterial({transparent:true,vertexColors:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,toneMapped:false}))
    this.renderOrder=3
    this.frustumCulled=false
  }
  reset(){this.paths.clear()}
  record(r:RaidRound,tick:number,frost=false){
    const type=r.card
    if(!type||tick===r.born||!motorLight(type,tick-r.born,(r as {engineOn?:boolean}).engineOn))return
    let path=this.paths.get(r.id)
    if(!path){
      path={...plume[type],samples:[],frost}
      if(frost){path.life=63;path.width=1.08}
      this.paths.set(r.id,path)
    }
    const p=new V(r.x,r.y,r.z).addScaledVector(this.dir.set(r.dx,r.dy,r.dz),-storeLength(type)*1.54)
    path.samples.push({tick,p})
    if(path.samples.length>path.life+1)path.samples.shift()
  }
  draw(cam:T.Camera,tick:number,haze:Puffs){
    let used=0
    const {position,color}=this.geometry.attributes
    const side=this.side,dir=this.dir
    for(const [id,{samples,life,width,frost}] of this.paths){
      if(tick-samples.at(-1)!.tick>life){this.paths.delete(id);continue}
      for(let i=1;i<samples.length&&used<ribbons*6;i++){
        const a=samples[i-1],b=samples[i]
        if(b.tick!==a.tick+1||tick-b.tick>life||b.tick>tick)continue
        dir.subVectors(b.p,a.p)
        const dist=side.subVectors(cam.position,b.p).length()
        side.cross(dir).normalize()
        for(let j=0;j<2;j++){
          const {p,tick:t}=j?b:a,age=Math.min(1,(tick-t)/life)
          const w=(.48+.73*Math.min(3,dist*.0016)+age*3.2)*width
          const fade=(1-age)*((frost?.76:.54)+.09*Math.sin(t*.188))
          // Only the fresh, still heated wake takes the warm tone. Old
          // smoke decays into the same bluish haze as the storm layer.
          const glow=frost?Math.exp(-age*9):0
          const r=frost?.75+.25*glow:.72,g=frost?.80-.29*glow:.76,blue=frost?.87-.60*glow:.81
          for(const sign of [-1,0,1]){
            const k=w*sign
            position.setXYZ(used,p.x+side.x*k,p.y+side.y*k+age*.85,p.z+side.z*k)
            color.setXYZW(used++,r,g,blue,sign?0:fade)
          }
          if(!j)haze.addPoint(p,w*2.2,r,g,blue-.02,fade*.54)
        }
      }
    }
    this.visible=used>0
    this.geometry.setDrawRange(0,used*2)
    if(used)for(const v of [position,color]){
      if(!(v instanceof T.BufferAttribute))continue
      v.clearUpdateRanges();v.addUpdateRange(0,used*v.itemSize);v.needsUpdate=true
    }
  }
}
