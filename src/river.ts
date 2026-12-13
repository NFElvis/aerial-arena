// Meandering channel in the valley floor. Keep the same centreline in the
// river material and in the forest scatter so there are no trees in water.
export function creek(z:number){
  return -101-245*Math.cos(z*.00183)+62*Math.sin(z*.00383)
}
export const creekPaint=`
uniform sampler2D groundTex,sky;
void main(){
  vec3 d=v-cameraPosition;
  float l=length(d);
  vec2 q=v.xz;
  vec3 relief=texture2D(shelf,q/24000.+.5).rgb;
  float wet=texture2D(noiseTex,q*.0014).r;
  float hills=texture2D(noiseTex,q*.00039).r;
  vec2 wind=vec2(.043,.079)*tm;
  float grain=texture2D(noiseTex,q*.022).r;
  float bed=-101.-245.*cos(v.z*.00183)+62.*sin(v.z*.00383);
  float off=v.x-bed+41.*(wet-.48)+13.*(grain-.5);
  float reach=28.+36.*hills+12.*sin(v.z*.01);
  float shore=abs(off)-reach;
  vec3 forest=texture2D(groundTex,q/169.+vec2(hills,wet)*.25).rgb;
  vec3 leaf=texture2D(groundTex,(q+3.*grain)/39.).rgb;
  float drift=smoothstep(.19,.78,grain*.49+.51*wet);
  vec3 woodland=mix(forest,leaf,.37)*mix(vec3(.37,.75,.58),vec3(.95,1.24,.68),drift);
  woodland*=.38+.73*hills+.57*grain;
  vec3 gravel=mix(vec3(.078,.097,.077),vec3(.33,.293,.197),drift)*(.55+grain);
  vec3 col=mix(gravel,woodland,smoothstep(1.,23.,shore+13.*(grain-.5)));
  if(shore<2.){
    float ripples=texture2D(noiseTex,q*vec2(.021,.009)+wind*.52).r;
    float white=texture2D(noiseTex,q*vec2(.027,.046)+wind).r;
    vec3 viewRay=normalize(d);
    vec3 n=normalize(vec3((ripples-.5)*.37,1.,(white-.5)*.27));
    vec3 ray=reflect(viewRay,n);
    float edge=pow(1.-clamp(dot(-viewRay,n),0.,1.),3.);
    vec3 blue=mix(vec3(.019,.154,.143),vec3(.102,.338,.253),smoothstep(-40.,0.,shore));
    vec3 water=mix(blue,vec3(.29,.47,.47)*(.43+.62*wet),.64*edge);
    water+=vec3(.87,.75,.61)*pow(max(dot(ray,sun),0.),190.);
    float foam=(1.-smoothstep(1.,7.,abs(shore+2.)))*smoothstep(.32,.68,ripples+.39*(white-.5));
    col=mix(col,mix(water,vec3(.59,.71,.62),foam*.52),1.-smoothstep(-.8,.8,shore));
  }
  col*=mix(vec3(.33,.51,.61),vec3(1.23,1.05,.79),relief.g)*(1.-.41*relief.b);
  gl_FragColor=vec4(haze(col*shadows(),d),1.);
  #include <colorspace_fragment>
}
`
