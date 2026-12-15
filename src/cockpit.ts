import * as T from 'three'
import type {Match,Slot,Plane} from './core.ts'
import {glazing,makeCanopyGlass,canopyInteriorGeometry} from './realismGlass.ts'
import {canopyRail,combiner} from './cabinDimensions.ts'
import {cabinGeometry,cabinMaterial} from './cabinMetal.ts'
import {CabinDisplays} from './cabinDisplays.ts'
import {Radiance} from './radiance.ts'

export function opticalPane(){
  const points=[new T.Vector3(0,.042,-1.042-.276*.042),...combiner.map(p=>new T.Vector3(...p))]
  const geom=new T.BufferGeometry().setFromPoints(points)
  const radius=points.map((p,i)=>i===0?0:1)
  geom.setAttribute('radius',new T.Float32BufferAttribute(radius,1))
  geom.setIndex(combiner.flatMap((p,i)=>[0,1+((i+1)%combiner.length),i+1]))
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 p;
      varying float border;
      attribute float radius;
      void main(){
        p=position.xy;border=1.-radius;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      varying float border;
      void main(){
        // Polished outer bevel with the second faint reflection of the
        // far surface. Both follow the canted physical glass in side view.
        float d=border*.334;
        float soft=max(.00075,fwidth(d)*.65);
        float rim=1.-smoothstep(.0002,.0024+soft,d);
        float inner=1.-smoothstep(.0001,.0018+soft,abs(d-.0054));
        float edge=1.-smoothstep(.0017,.0086,d);
        float gleam=smoothstep(.18,.34,p.y-.18*p.x);
        float reflectance=.105+.065*gleam;
        vec3 tint=mix(vec3(.026,.031,.044),vec3(.225,.215,.25),gleam*.28);
        vec3 color=mix(tint,vec3(.006,.008,.015),edge);
        color=mix(color,mix(vec3(.54,.60,.63),vec3(1.,.975,.85),gleam),max(rim,inner*.61));
        gl_FragColor=vec4(color,reflectance+rim*.31+inner*.21+edge*.19);
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(geom,mat)
  mesh.renderOrder=3
  return mesh
}

const enamel:Record<Plane['jet'],[number,number,number]>={
  falcon:[.92,.98,1.08],wisp:[1.11,1.1,1.06],volt:[1.1,.95,.82],
  orca:[.96,.945,.77],raven:[.81,.82,1.04]
}

// The eye is at the origin. Keep the interior in the aircraft's reference
// frame when the camera looks around. Parallax is real geometry throughout.
export class Cockpit extends T.Group{
  readonly displays=new CabinDisplays()
  private glass=makeCanopyGlass()
  private surface:T.ShaderMaterial
  private airframe?:Plane['jet']
  constructor(light=new Radiance(),ready?:()=>void){
    super()
    this.surface=cabinMaterial(light,ready)
    const shell=new T.Mesh(cabinGeometry(),this.surface)
    const window=new T.Mesh(canopyInteriorGeometry(canopyRail),this.glass)
    window.renderOrder=2
    this.add(shell,this.displays.mesh,window,opticalPane())
  }
  update(s:Match,id:Slot,history:Match[],angles:[number,number],stable:boolean,
         air:{inside:number;shade:number;humidity:number},time:number,moisture:boolean,
         moving:boolean,relief?:Float32Array){
    const a=s.p[id],finish=glazing(air,moisture),uniforms=this.glass.uniforms
    uniforms.wet.value=finish.wet;uniforms.shade.value=finish.shade
    uniforms.time.value=time;uniforms.look.value.set(...angles)
    if(this.airframe!==a.jet){
      this.airframe=a.jet
      this.surface.uniforms.enamel.value.setRGB(...enamel[a.jet])
    }
    this.rotation.set(angles[1],-angles[0],0,'XYZ')
    this.position.set(stable?0:-.013*a.turn,stable?0:.009*a.lift,stable?0:-.024*a.surge)
    this.displays.update(s,id,history,moving,relief)
  }
}
