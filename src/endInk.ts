import * as T from 'three'

// Allocated on the first combat preflight, missile hit or terminal close-up.
// A dense wake and an overlapping impact must fit the same batch.
const cap=512

class InkLayer {
  points:T.Points
  xyz=new Float32Array(cap*3)
  rgba=new Float32Array(cap*4)
  diam=new Float32Array(cap)
  brush=new Float32Array(cap*2)
  geom=new T.BufferGeometry()
  mat:T.ShaderMaterial
  used=0
  constructor(scene:T.Scene,add:boolean,front:boolean){
    const g=this.geom
    for(const [k,a,n] of [['position',this.xyz,3],['colour',this.rgba,4],['diameter',this.diam,1],['brushShape',this.brush,2]] as const)
      g.setAttribute(k,new T.BufferAttribute(a,n).setUsage(T.DynamicDrawUsage))
    const mat=this.mat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:add?T.AdditiveBlending:T.NormalBlending,
      uniforms:{px:{value:1}},defines:{...(front?{FOREGROUND:1}:{}),...(add?{ADD_INK:1}:{})},
      vertexShader:`
        attribute vec4 colour;
        attribute float diameter;
        attribute vec2 brushShape;
        varying vec2 brush; varying float nearPart;
        uniform float px;
        varying vec4 tint;
        varying float phase;
        void main(){
          vec4 q=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*q;
          float depth=projectionMatrix[3][3]>.5?1.:max(1.,-q.z);
          gl_PointSize=clamp(diameter*px/depth,1.5,brushShape.x>=9.?512.:318.);
          tint=colour; phase=diameter; brush=brushShape;
          nearPart=1.-smoothstep(68.,104.,length(q.xyz));
        }`,
      fragmentShader:`
        varying vec4 tint; varying float phase; varying vec2 brush; varying float nearPart;
        float rand(vec2 p){return fract(sin(dot(p,vec2(14.21,47.33)))*746.251);}
        float n(vec2 p){
          vec2 i=floor(p),f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(rand(i),rand(i+vec2(1,0)),f.x),mix(rand(i+vec2(0,1)),rand(i+vec2(1,1)),f.x),f.y);
        }
        void main(){
          vec2 d=gl_PointCoord*2.-1.;float r=dot(d,d);if(r>1.)discard;
          {
            float c=cos(brush.y),s=sin(brush.y);
            vec2 uv=vec2(c*d.x+s*d.y,-s*d.x+c*d.y);
            // Optical age and the puff's own grain drive these two brushes.
            // Neither changes shape just because the camera has moved.
            float seed=brush.x>4.5?fract(brush.x)*35.:
              (brush.x>2.5&&brush.x<3.5?5.38+fract(brush.x)*1.37:phase*.93);
            float q=n(uv*4.2+seed)*.61+n(uv*10.0-seed)*.24+n(uv*21.+seed)*.15;
            float x=uv.x;
            float curve=uv.y+.21*sin(3.6*x+seed)*(.5+x*.32);
            float shape=abs(curve)/max(.16,(.52-.28*x));
            float teardrop=sqrt(x*x*.87+shape*shape);
            if(brush.x>=9.){
              // A rolling pocket of fuel. Each parcel has a fixed seed,
              // evolving surface, projected aspect and thermal age. Its
              // perimeter cools into the same soot that carries it away.
              float age=tint.g;
              vec2 p=vec2(uv.x,uv.y*tint.b);
              vec2 flow=p*(2.66-.79*age)+vec2(seed,17.3-seed+age*.95);
              vec2 fold=vec2(n(flow),n(flow+vec2(6.11,-3.51)))-.5;
              flow+=.95*fold+vec2(age*.45,.48*q);
              float a=n(flow*1.49);
              float b=n(flow*3.16+a*.71+age);
              float c=n(flow*6.72+b*.91-age*.76);
              float grain=.48*a+.29*b+.15*c+.08*q;
              float edge=length(p+fold*.24)+.49*(grain-.5)+.11*(c-.5);
              float mask=(1.-smoothstep(.63,.92,edge))*(1.-smoothstep(.69,1.,r));
              float cell=1.-smoothstep(.02,.19,abs(a-.53+.18*(c-.5)));
              float fuel=tint.r+.57*(.53-edge)+.85*(.5-grain)+.23*cell+.21*(c-.53);
              vec3 charred=mix(vec3(.009,.007,.009),vec3(.127,.116,.111),
                 clamp(.24+.49*grain-.30*p.y+.89*fold.x,0.,1.));
              vec3 fire=mix(charred,vec3(.43,.028,.004),smoothstep(.15,.52,fuel));
              fire=mix(fire,vec3(1.16,.158,.008),smoothstep(.48,.76,fuel));
              fire=mix(fire,vec3(1.56,.56,.046),smoothstep(.75,.98,fuel));
              fire=mix(fire,vec3(1.85,1.14,.56),smoothstep(.95,1.27,fuel));
              gl_FragColor=vec4(fire,tint.a*mask*(.84+.16*c));
            }else if(brush.x>=7.5){
              float hot=exp(-6.4*r)*(1.-smoothstep(.54,.99,r));
              gl_FragColor=vec4(tint.rgb,tint.a*hot);
            }else if(brush.x>=7.){
              float streak=abs(uv.y)/(.017+.029*(uv.x+1.));
              float live=smoothstep(-1.,.67,uv.x)*(1.-smoothstep(.63,.99,uv.x));
              gl_FragColor=vec4(tint.rgb,tint.a*live*(1.-smoothstep(.12,1.,streak)));
            }else if(brush.x>=6.){
              // Narrow hot folds that ride an existing wake. Break the tip
              // into fine strands rather than shedding whole round puffs.
              float f=smoothstep(-.93,.91,x);
              float y=uv.y+.044*sin(3.86*x+seed)+.29*(q-.5);
              float curl=n(vec2(x*2.37+seed,y*8.32-q*.73));
              float fil=n(vec2(x*3.11-seed,y*15.2+q));
              float width=.63-.41*f+.47*(curl-.51)+.35*(q-.51);
              float shape=1.-smoothstep(.34,1.11,abs(y)/max(.05,width));
              float skirt=smoothstep(-.99,-.42,x)*(1.-smoothstep(.37,.97,x));
              float glow=clamp(.17+.68*curl+.37*fil-.37*f-.39*abs(y),.0,1.);
              vec3 fire=mix(vec3(.34,.044,.012),vec3(1.,tint.g,.026),smoothstep(.13,.57,glow));
              fire=mix(fire,vec3(1.,.78,.4),smoothstep(.53,.92,glow));
              gl_FragColor=vec4(fire,tint.a*shape*skirt*(.73+.27*q));
            }else if(brush.x>4.5){
              // An advected soot core is denser in the curled middle.
              // Preserve continuous density where the ragged edges overlap.
              float billow=uv.y+.11*sin(x*3.0+seed)+.12*(q-.5);
              float profile=length(vec2(x*.93,billow*1.77));
              float veil=1.-smoothstep(.25,.94,profile+(q-.48)*.34);
              float pocket=smoothstep(.17,.73,q)*.49+.51;
              vec3 coal=tint.rgb*(.51+.78*q+.38*abs(billow));
              gl_FragColor=vec4(coal,tint.a*veil*pocket);
            }else if(brush.x>3.5){
              // Thin, tapering hot splinters, not the round glow particles.
              float taper=.09*(.67-.58*uv.x);
              float ray=(1.-smoothstep(taper*.29,taper,abs(uv.y)))
                 *(1.-smoothstep(.24,.97,abs(uv.x)))*smoothstep(-1.,-.18,uv.x);
              gl_FragColor=vec4(tint.rgb+vec3(.07,.22,.24)*ray,tint.a*ray);
            }else if(brush.x>2.5){
              // A hot fold has charcoal in its troughs, low red on the shoulder
              // and a tiny pale centre inside, rather than a white uniform ellipse.
              float twist=.10*sin(x*5.2+seed);
              vec2 p=vec2(x,uv.y+twist);
              float belly=.78-length((p-vec2(-.10,.02))*vec2(.98,1.10));
              float high=.49-length((p-vec2(.27,-.29))*vec2(1.18,1.));
              float hooked=.42-length((p-vec2(.30,.35))*vec2(.99,1.31));
              float shell=max(belly,max(high,hooked));
              float bulge=sqrt(max(0.,shell*1.28));
              vec2 contour=p*3.24+vec2(seed,seed*.72)+bulge*vec2(.43,.59);
              float surface=n(contour);
              float curl=n(contour*2.33+vec2(surface,-q));
              float rough=.66*surface+.34*curl;
              float bound=shell+(rough-.51)*.64;
              float mask=smoothstep(-.105,.13,bound)*(1.-smoothstep(.70,1.,r));
              float bevel=n(contour+vec2(.26,-.23))-surface;
              float bright=smoothstep(-.06,.20,bevel);
              float shade=smoothstep(.02,.22,-bevel);
              float fold=n(contour*4.25+vec2(curl,-surface));
              float strands=(1.-smoothstep(.025,.105,abs(fold-.50)))*smoothstep(.34,.64,rough);
              vec2 crinkle=contour*5.37+vec2(curl+.7*fold,surface-.6*curl);
              float wisp=n(crinkle+vec2(.28,.89)*fract(brush.x));
              float coolSkin=smoothstep(.37,.79,1.-fold)*smoothstep(.29,.71,1.-wisp);
              float heat=.60*bulge+.67*rough+.19*bright-.33*shade+.13*strands
                 +.24*(wisp-.45)-.33*coolSkin;
              float rim=smoothstep(-.1,.43,bound);
              float orange=smoothstep(.30,.87,heat);
              float white=smoothstep(.81,1.23,heat)*smoothstep(.09,.43,bound)
                *(1.-smoothstep(.12,.22,tint.b));
              vec3 cool=mix(vec3(.31,.058,.019),vec3(.12,.026,.017),shade);
              vec3 fire=mix(cool,vec3(1.,tint.g,.033),orange)*( .48+.52*rim);
              fire=mix(fire,vec3(1.,.93,.71),white);
              fire+=vec3(.10,.061,.014)*strands*orange;
              fire*=.79+.26*wisp;
              fire=mix(fire,vec3(.117,.048,.022),coolSkin*(1.-white)*.66);
              mask*=smoothstep(-.19,.05,bound+(wisp-.52)*.21);
              gl_FragColor=vec4(fire,mask*tint.a*(.83+.17*rough));
            }else if(brush.x>1.5){
              float slip=length(vec2(x*.89,(uv.y+.17*sin(4.*x+seed))*1.64));
              float film=1.-smoothstep(.29,.97,slip+(q-.48)*.55);
              film*=smoothstep(.15,.81,q)*1.31;
              gl_FragColor=vec4(tint.rgb*(.74+.46*q-.13*uv.y),tint.a*film);
            }else{
              float body=(1.-smoothstep(.33,.93,teardrop+(q-.48)*.58))*(.33+.67*q);
              float ridge=pow(max(0.,1.-shape),2.6)*max(0.,1.-abs(x))*smoothstep(.26,.71,q);
              gl_FragColor=vec4(tint.rgb+vec3(.08,.30,.13)*ridge,tint.a*body);
            }

          }
          // Blend after the irregular mask. Applying this to the
          // unmasked sprite opacity makes wispy edges darker at midrange.
          #ifdef FOREGROUND
            gl_FragColor.a*=nearPart;
            // Match the shoulder of the atmospheric composite before
            // presenting the near ink to the display's colour space.
            vec3 c=gl_FragColor.rgb;
            vec3 excess=max(c-.67,vec3(0.));
            c=min(c,vec3(.67))+excess/(1.+2.45*excess);
            gl_FragColor.rgb=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,.943);
            #include <colorspace_fragment>
          #else
            float amount=gl_FragColor.a;
            gl_FragColor.a=amount*(1.-nearPart);
            #ifndef ADD_INK
              gl_FragColor.a/=max(1.-nearPart*amount,.000001);
            #endif
          #endif
        }`
    })
    const points=new T.Points(g,mat);points.frustumCulled=false;points.renderOrder=add?6:5
    points.visible=false
    if(front)points.layers.set(1)
    this.points=points
    scene.add(points)
  }
  add(p:T.Vector3,size:number,r:number,g:number,b:number,a:number,shape=0,theta=0){
    if(this.used>=cap||a<=.001)return
    const i=this.used++
    this.xyz[i*3]=p.x;this.xyz[i*3+1]=p.y;this.xyz[i*3+2]=p.z
    this.diam[i]=size;this.brush[i*2]=shape;this.brush[i*2+1]=theta
    this.rgba[i*4]=r;this.rgba[i*4+1]=g;this.rgba[i*4+2]=b;this.rgba[i*4+3]=a
  }
  flush(px:number){
    this.points.visible=this.used>0
    if(!this.used)return
    this.mat.uniforms.px.value=px
    for(const a of Object.values(this.geom.attributes)){
      if(!(a instanceof T.BufferAttribute))continue
      a.clearUpdateRanges()
      a.addUpdateRange(0,a.itemSize*this.used)
      a.needsUpdate=true
    }
    this.geom.setDrawRange(0,this.used);this.used=0
  }
}


// Translucent strokes have no depth of their own in the world colour pass.
// A cloud kilometres behind a jet could therefore erase its exhaust at a
// horizon crossing. Use the existing depth-preserving foreground pass, like
// native exhaust, for nearby ink only. Distant particles stay in the world.
// In the transition band preserve the composited alpha of the pair.
export class EndInk {
  private warmGeneration=-1
  private back:InkLayer[]
  private front:InkLayer[]
  camera:T.Camera
  px=0;height=0
  constructor(scene:T.Scene,camera:T.Camera){
    this.back=[new InkLayer(scene,false,false),new InkLayer(scene,true,false)]
    this.front=[new InkLayer(scene,false,true),new InkLayer(scene,true,true)]
    this.camera=camera
  }
  // Use actual materials and both output contexts, but no draw, clear,
  // render-target readback, or visibility changes to the live particle batches.
  warm(renderer:T.WebGLRenderer,scene:T.Scene,world:T.WebGLRenderTarget,generation:number){
    if(this.warmGeneration===generation||renderer.getContext().isContextLost())return
    const previous=renderer.getRenderTarget()
    const face=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel()
    const camera=new T.PerspectiveCamera()
    try{
      for(const [layers,target,mask] of [[this.back,world,0],[this.front,null,1]] as const){
        const group=new T.Group()
        for(const layer of layers)
          group.add(new T.Points(layer.geom,layer.mat))
        camera.layers.set(mask)
        renderer.setRenderTarget(target)
        // Three selects the render-target colour/tone-mapping variant
        // synchronously in compileAsync; readiness polls afterwards.
        void renderer.compileAsync(group,camera,scene).catch(()=>{})
      }
      this.warmGeneration=generation
    }finally{
      renderer.setRenderTarget(previous,face,mip)
    }
  }
  start(camera:T.Camera,px:number,height:number){
    this.camera=camera;this.px=px;this.height=height
    return this
  }
  private lay=(i:number)=>(p:T.Vector3,d:number,r:number,g:number,b:number,a:number,form:number,turn:number)=>{
    const r2=this.camera.position.distanceToSquared(p)
    if(r2>68*68)this.back[i].add(p,d,r,g,b,a,form,turn)
    if(r2<104*104)this.front[i].add(p,d,r,g,b,a,form,turn)
  }
  smoke=this.lay(0)
  light=this.lay(1)
  flush(){
    for(const layer of this.back)layer.flush(this.px)
    for(const layer of this.front)layer.flush(this.px)
    return this.front.some(layer=>layer.points.visible)
  }
}
