import {Vector4} from 'three'
import {exterior} from './outerShape.ts'
import {fleet,type Airframe} from './fleet.ts'

// Same program for all five bodies. Protect the canopy footprint, including
// the painted deck visible through the glass. No time or camera dependence.
export function wearBounds(id:Airframe){
  const [z,w,l]=exterior[id].glass
  return new Vector4(z,w,2.7*l,fleet[id].tip)
}

export const wearInputs=`
uniform vec4 wear;
uniform float shellDamage;
uniform vec4 wearBounds;
uniform vec4 breaches[5];
float paintHash(vec2 p){
  vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));
  h+=dot(h,h.yzx+19.19);
  return fract((h.x+h.y)*h.z);
}
float paintNoise(vec2 p){
  vec2 k=floor(p),u=fract(p);
  u=u*u*(3.-2.*u);
  return mix(mix(paintHash(k),paintHash(k+vec2(1,0)),u.x),
             mix(paintHash(k+vec2(0,1)),paintHash(k+vec2(1)),u.x),u.y);
}
// A narrow origin and a softer deposit carried aft across the panel.
float smudge(vec2 p,vec2 halfSize){
  p/=halfSize;
  p.y*=p.y<0.?1.72:.66;
  p.x/=1.+max(0.,p.y)*.18;
  return max(0.,1.-dot(p,p));
}`

export const surfaceWear=`
float soot=0.,bare=0.;
if(dot(wear,vec4(1.))+shellDamage>0.){
  vec3 q=panelPoint;
  vec2 p=q.xz+q.y*vec2(.22,-.41);
  float span=abs(q.x)/wearBounds.w;
  float fin=max(smoothstep(4.3,6.7,q.z)*smoothstep(1.7,3.2,abs(q.x)),
                smoothstep(.78,1.72,q.y)*smoothstep(1.,3.,q.z));
  float wing=smoothstep(.285,.51,span);
  float aft=smoothstep(1.45,3.7,q.z);
  float centerWear=mix(shellDamage,wear.z,aft);
  float loss=mix(mix(centerWear,q.x<0.?wear.x:wear.y,wing),wear.w,fin);
  vec2 deck=vec2(q.x,(q.z-wearBounds.x))/wearBounds.yz;
  float outside=smoothstep(1.,1.55,dot(deck,deck));
  float broad=paintNoise(p*vec2(1.72,.98));
  float grain=paintNoise(p*vec2(13.,7.)+broad);
  float flecks=paintNoise(p*vec2(34.,22.));
  vec2 edge=p+vec2(broad-.5,grain-.5)*.52;
  float hull=max(smudge(edge-vec2(-.76,-1.96),vec2(.77,1.87)),
                 smudge(edge-vec2(.94,-.37),vec2(.91,2.12)));
  float heat=smudge(vec2(abs(edge.x)-.93,edge.y-3.95),vec2(1.22,2.58));
  float root=smudge(vec2(abs(edge.x)/wearBounds.w-.61,edge.y-1.6),vec2(.285,1.98));
  float tail=smudge(vec2(abs(edge.x)-2.38,edge.y-5.12),vec2(1.94,2.16));
  float spot=mix(mix(mix(hull,heat,aft),root,wing),tail,fin);
  float patchy=.57*broad+.31*grain+.12*flecks;
  float deposit=smoothstep(.41,1.17,spot*.74+patchy+.35*loss);
  soot=loss*outside*(.16+.77*deposit);
  // Expose small broken areas of metal only at the most damaged spots.
  float detail=1.-smoothstep(.028,.112,length(fwidth(p)));
  bare=outside*smoothstep(.36,.96,loss)*smoothstep(.45,.92,spot)*
       smoothstep(.57,.76,.36*grain+.64*flecks)*detail;
  // Char travels aft from the actual breach. Work in undeformed skin
  // coordinates so a line on a hinged part follows the hinge on rewind.
  float burn=0.,lip=0.;
  for(int i=0;i<5;i++){
    vec4 hit=breaches[i];
    if(hit.w<=0.)continue;
    vec3 v=(q-hit.xyz)/hit.w;
    float aftTrail=clamp(v.z,0.,2.);
    float r=length(vec3(v.xy/(1.+.17*aftTrail),v.z*(v.z<0.?1.48:.46)));
    float fracture=r+.31*(grain-.5)+.42*(broad-.5);
    burn=max(burn,1.-smoothstep(.42,1.22,fracture));
    lip=max(lip,smoothstep(.45,.56,fracture)*(1.-smoothstep(.62,.86,fracture)));
  }
  soot=max(soot,outside*burn*.94);
  bare=max(bare,outside*detail*lip*smoothstep(.33,.76,flecks));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.025,.019,.015)+.018*grain,soot);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.26,.245,.22)*(.51+.45*grain),bare);
}`
