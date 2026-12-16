import * as T from 'three'

type Air = {inside:number; shade:number; humidity:number}
export function glazing(air:Air, moisture=true) {
  const inside=T.MathUtils.clamp(air.inside,0,1)
  const humidity=T.MathUtils.clamp(air.humidity,0,1)
  const shade=T.MathUtils.clamp(air.shade,0,1)
  // Below the cloud boundary clear glass stays clear. Within the bank,
  // the moisture only covers the edge; the pilot's central view stays readable.
  const wet=moisture?T.MathUtils.smoothstep(inside,.07,.68)*T.MathUtils.lerp(.46,1,humidity):0
  return {wet,shade}
}

type Point=[number,number,number]
// The large pilot window follows the actual cockpit bow; this is separate
// from the small glass display pane above the instrument stack.
export function canopyInteriorGeometry(half:Point[]){
  // Close the windshield at the forward sill, behind the instrument
  // panel. Joining the two side rails directly puts a sheet of glass
  // between the pilot and the lower displays when looking down.
  const sill:Point[]=[[0,-.35,-1.21],[.34,-.44,-1.17],[.65,-.635,-1.02],[.752,-.49,-.77]]
  const right=sill.concat(half)
  const loop=right.concat(right.slice(1,-1).reverse().map(([x,y,z]):Point=>[-x,y,z]))
  const bow=new T.CatmullRomCurve3(loop.map(p=>new T.Vector3(...p)),true,'centripetal')
  const positions=[0,.04,-1.05],radial=[0],indices:number[]=[]
  const sides=loop.length*4,rings=8
  for(let ring=1;ring<=rings;ring++){
    const f=ring/rings
    for(let j=0;j<sides;j++){
      const p=bow.getPoint(j/sides)
      const x=p.x*f,y=.04+(p.y-.04)*f,z=-1.05+(p.z+1.05)*f*f
      // Bow the lower windshield out along each sightline, leaving
      // clearance behind the canted screens without moving the arch.
      const shoulder=T.MathUtils.smoothstep(y/z,.06,.22)
        *(1-T.MathUtils.smoothstep(Math.abs(x/z),1.08,1.4))
      const depth=1+shoulder*Math.max(0,.92/-z-1)
      positions.push(x*depth,y*depth,z*depth)
      radial.push(f)
      const k=1+(ring-1)*sides+j,n=1+(ring-1)*sides+(j+1)%sides
      if(ring===1)indices.push(0,k,n)
      else indices.push(k-sides,k,n,k-sides,n,n-sides)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('glassRadius',new T.Float32BufferAttribute(radial,1))
  g.setIndex(indices);g.computeBoundingSphere();return g
}

export function makeCanopyGlass(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.FrontSide,
    uniforms:{wet:{value:0},shade:{value:0},time:{value:0},look:{value:new T.Vector2()}},
    vertexShader:`
      varying vec2 aperture;
      varying float radial;
      attribute float glassRadius;
      void main(){
        aperture=position.xy;radial=glassRadius;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 aperture;
      varying float radial;
      uniform float wet,shade,time;
      uniform vec2 look;
      float hash(vec2 p){
        vec3 q=fract(vec3(p.xyx)*.1031);
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      void main(){
        vec2 uv=vec2(aperture.x/.687,(aperture.y+.44)/1.0);
        float edge=smoothstep(.54,1.03,radial)*(.72+.28*smoothstep(.1,.78,uv.y));
        float gradient=clamp(.54+uv.x*.13+look.x*.29-uv.y*.3,0.,1.);
        float reflection=pow(edge,2.1)*(.018+.051*(1.-shade)*gradient);
        vec2 flow=vec2(uv.x*32.,uv.y*68.+time*1.7);
        vec2 id=floor(flow), f=fract(flow)-.5;
        float r=hash(id);
        float fleck=(1.-smoothstep(.045,.32,length(f*vec2(1.85,.62))))*step(.53,r);
        float deposits=wet*edge*(.078+.108*fleck);
        // Faint return from the sill near the edge of the canopy.
        // The central line of sight always remains clear.
        vec2 q=vec2(abs(uv.x+.12*look.x),uv.y+.05*look.y);
        float rail=abs(q.y-.63+.72*(q.x-.55)*(q.x-.55)+.22*(q.x-.55));
        float bounce=(1.-smoothstep(.003,.027,rail))*smoothstep(.47,.88,q.x)*.077;
        float glare=reflection+bounce*(1.-shade);
        vec3 color=mix(vec3(.104,.121,.157),vec3(.82,.83,.87),clamp(wet*.70+glare*7.,0.,.83));
        gl_FragColor=vec4(color,.005+glare+deposits);
        #include <colorspace_fragment>
      }`
  })
}
