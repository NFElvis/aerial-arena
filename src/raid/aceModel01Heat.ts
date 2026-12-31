import type {RaidPlane} from './types.ts'

// XF-01. The spray bars and flame holders sit behind the sliding nozzle.
// Keep the darker metal legible until reheat genuinely engages.
export const relicChamber=`
  uniform float heat,clock;
  varying vec2 aperture;
  void main(){
    float r=length(aperture);
    float a=atan(aperture.y,aperture.x+.0001);
    float hot=smoothstep(.68,1.3,heat);
    float lip=smoothstep(.94,.99,r);
    float nozzle=.5+.5*cos(18.*a);
    float bars=pow(nozzle,13.)*smoothstep(.23,.51,r);
    float vane=sin(a*36.+1.15*r);
    float burner=exp(-abs(r-.68)*24.)+.69*exp(-abs(r-.38)*29.);
    float halo=.088+.409*smoothstep(.17,.53,r)*(1.-smoothstep(.69,1.,r));
    float eddies=.82+.15*vane+.16*sin(a*9.+11.*r+clock*2.2);
    float pulse=heat*(.54*burner+halo)*eddies*(1.-.6*bars);
    vec3 forge=vec3(1.52,.205,.036)*pulse+vec3(.71,.46,.133)*pulse*pulse;
    vec3 bloom=vec3(1.79,.73,.237)*(.56+halo)+vec3(.81,.95,1.49)*(1.-smoothstep(.06,.6,r));
    vec3 color=vec3(.022,.019,.02)+forge+hot*hot*bloom*eddies;
    color*=1.-.72*lip;
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

// The shot's dwell time varies. Open the panels from the shot clock,
// close them from the remaining vent time, and avoid a time-of-day pulse.
export function radiatorTravel(a:RaidPlane){
  if(!a.vent||!a.life)return 0
  const r=a.arsenal
  const age=r?.kind==='lance'&&r.fired?r.age-r.charge:Infinity
  const k=Math.max(0,Math.min(1,(age+1)/12,a.vent/19))
  return k*k*(3-2*k)
}

// Match the volume and entry coordinates of exhaust() in airflow.ts.
// The inner jet converges at each shock cell. Its outer mixing layer has
// a rounder, warmer contour that fades to transparency with distance.
export const relicExhaust=`
  varying vec3 origin,entry;
  uniform float heat,clock,boost;
  void main(){
    vec3 d=normalize(entry-origin);
    vec3 edge=mix(vec3(-.76,-.76,0.),vec3(.76,.76,1.),step(vec3(0.),d));
    vec3 exitAt=(edge-entry)/mix(d,vec3(.00001),lessThan(abs(d),vec3(.00001)));
    float span=min(exitAt.z,min(exitAt.x,exitAt.y));
    if(span<=.001)discard;
    float across=length(d.xy);
    float dl=span/16.;
    vec3 light=vec3(0.);
    float boostMix=smoothstep(.14,.87,boost);
    for(int i=0;i<16;i++){
      vec3 p=entry+d*(dl*(float(i)+.5));
      float z=p.z;
      float u=z*(21.+7.*boost+6.*z)-.124*sin(clock*12.);
      float jet=sin(z*43.-15.*clock+p.y*7.)+.57*sin(z*61.-31.*clock+p.x*11.);
      p.xy+=z*z*.049*vec2(sin(z*19.-clock*6.),cos(z*17.-clock*5.));
      float radius=.487*(1.-.11*z-.33*z*z)*(1.+.042*jet+.048*sin(u));
      float r=length(p.xy)/max(.04,radius);
      float layer=smoothstep(.44,.82,r)*(1.-smoothstep(.85,1.19,r));
      float core=exp(-r*r*2.97);
      float throat=exp(-z*9.);
      float fade=1.-smoothstep(.1,1.,z+.036*jet);
      float phase=abs(cos(u*.5+.071*jet));
      float cell=1.-smoothstep(.07,.48,phase+.38*r);
      float caustic=cell*core;
      vec3 boundary=mix(vec3(.31,.32,.55),vec3(1.,.356,.125),throat);
      vec3 flow=mix(vec3(.445,.46,.719),vec3(1.145,.556,.301),throat);
      float smear=1.+.135*jet;
      vec3 gas=flow*core*(.571+throat)+boundary*layer*(.237+throat*.52);
      gas+=vec3(1.29,.871,.587)*caustic*boostMix*across;
      light+=gas*smear*fade*dl;
    }
    float scale=mix(.64,1.17,across);
    vec3 energy=light*heat*(.69+boostMix*.31)*scale;
    gl_FragColor=vec4(energy,1.);
    #ifdef TONE_MAPPING
      gl_FragColor.rgb=.876*pow(max(energy,vec3(0.)),vec3(.87));
    #endif
  }`
