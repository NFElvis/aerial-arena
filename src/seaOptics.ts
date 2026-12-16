// Optical parameters only. Ocean level, wave mesh, shore profiles and collision
// all stay where they were. Angles and incident/reflected energy are linear.
import {arenaIds} from './catalog.ts'

export const seaReflectance=.02037 // ((1.333 - 1) / (1.333 + 1))²
const sea = {
  coast:   {calm:.072,wind:.088,tint:[1,.89,.71],sun:1.36},
  canyon:  {calm:.088,wind:.053,tint:[1,.76,.53],sun:.93},
  fjord:   {calm:.057,wind:.061,tint:[.65,.78,1],sun:.32},
  city:    {calm:.045,wind:.064,tint:[1,.61,.43],sun:.49},
  caldera: {calm:.079,wind:.074,tint:[1,.65,.43],sun:.72},
  pillars: {calm:.065,wind:.050,tint:[.86,.93,.70],sun:.89}
} satisfies Record<typeof arenaIds[number],{calm:number;wind:number;tint:number[];sun:number}>

const opticsGLSL=arenaIds.map((map,i)=>{
  const {calm,wind,tint,sun}=sea[map]
  const pack=[calm,wind,sun].map(x=>x.toFixed(4))
  return `if(biome==${i}){ micro=vec3(${pack}); sunTint=vec3(${tint.map(x=>x.toFixed(3))}); }`
}).join('\n ')

export function dielectricReflectance(mu:number){
  const c=Math.max(0,Math.min(1,mu))
  return seaReflectance+(1-seaReflectance)*(1-c)**5
}

export const seaOptics=`
float seaFresnel(float mu){
 float edge=1.-clamp(mu,0.,1.);
 float quad=edge*edge;
 return ${seaReflectance}+(1.-${seaReflectance})*quad*quad*edge;
}
float seaSmith(float mu,float alpha2){
 return 2.*mu/max(.0001,mu+sqrt(alpha2+(1.-alpha2)*mu*mu));
}
vec3 seaGlint(vec3 N,vec3 V,vec3 L,float wind,float subPixel,float occluded){
 float eye=max(.015,dot(N,V));
 float light=max(.0,dot(N,L));
 if(light<=.0)return vec3(0.);
 vec3 H=normalize(V+L);
 float nh=max(.0,dot(N,H));
 float vh=max(.0,dot(V,H));
 vec3 micro=vec3(.070,.073,1.);
 vec3 sunTint=vec3(1.,.89,.71);
 ${opticsGLSL}
 // Add unresolved slope variance to the microfacet width, rather than
 // turning distant sparkles into a hard white band or letting them alias.
 float alpha2=pow(micro.x+micro.y*wind,2.)+.023*subPixel;
 float denom=1.+(alpha2-1.)*nh*nh;
 float distribution=alpha2/(3.141593*denom*denom);
 float shape=seaSmith(eye,alpha2)*seaSmith(light,alpha2);
 float energy=micro.z*distribution*shape*seaFresnel(vh)/max(.06,4.*eye);
 // The sun reflection is a component of the HDR scene, not a white decal.
 return sunTint*(.58*energy/(1.+.84*energy))*(1.-.96*occluded);
}
`
