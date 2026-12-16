import {Vector3 as V} from 'three'
import type {Plane} from './core.ts'
import {ground,obstacle} from './terrain.ts'
import {climateBands} from './weather.ts'

export type CloudMedium='air'|'dust'|'spray'
export type Puff=(p:V,diameter:number,r:number,g:number,b:number,a:number)=>void
export const filmRandom=(n:number)=>{const x=Math.sin(n*162.757+1.74)*7441.392;return x-Math.floor(x)}
const smooth=(t:number)=>{const u=Math.min(1,Math.max(0,t));return u*u*(3-2*u)}
const tau=Math.PI*2
type SurfaceFields=Pick<Plane,'map'|'x'|'y'|'z'|'crashed'>

export function breakupMedium(a:SurfaceFields):CloudMedium{
  if(!a.crashed)return 'air'
  const tide=a.map==='coast'||a.map==='city'||a.map==='fjord'||a.map==='caldera'
  return tide&&a.y<7&&ground(a.x,a.z,a.map)<.4&&!obstacle(a.x,a.y,a.z,a.map)?'spray':'dust'
}

// Stateless layers sampled with fixed launch offsets. The wind that moves
// the map's clouds also carries the dissipating residue; existing aircraft,
// detached panel and score histories are not changed.
export function filmPuffs(a:Plane,age:number,seed:number,p:V,emit:Puff,thermal=false){
  if(age<=0||age>5)return
  const medium=breakupMedium(a),surface=medium!=='air',wet=medium==='spray'
  const [wx,wz]=climateBands[a.map].wind
  for(let j=0;j<56;j++){
    const key=seed+j*23
    const roll=filmRandom(key),mix=filmRandom(key+17)
    const birth=(j%4===0?.03:.22)*roll,h=age-birth
    if(h<=0)continue
    const gust=1-Math.exp(-h*(surface?3.8:3.1))
    const angle=j*2.399963+mix*.41,push=surface?5+16*mix:4+12*mix
    const drift=surface?.023*gust:.094*(1-Math.exp(-h*2.15))
    const shear=.39+.46*mix
    // Adjacent cells roll at different rates, while the less dense upper
    // veil carries farther downwind. Story time, not screen time, drives both.
    const curl=surface?angle:angle+.49*Math.sin(angle*2.2+h*.85)*gust
    p.set(a.x+a.vx*drift+Math.cos(curl)*push*gust+wx*h*shear,
      a.y+(surface?0:a.vy*drift)+(surface?1+mix*3.6:mix*13-4)*gust+(wet?7:5)*h,
      a.z+a.vz*drift+Math.sin(curl)*push*gust+wz*h*shear)
    // The surface skirt hugs the contact point; another stratum rises and
    // thins. The photographed white spray is not an orange fireball.
    if(wet)p.y=Math.max(1,p.y-(1-mix)*h*h*2.7)
    const sharp=wet&&j%4===0
    const diameter=(3+5*filmRandom(key+53))+(sharp?14:19)*gust+7*h
    const opacity=smooth(h/(sharp?.09:.20))*(1-smooth(h/(sharp?1.18:surface?2.7:4.25)))
      *(sharp?.36:surface?.24:.27)*(.74+roll*.58)
    if(wet)emit(p,diameter,.64+mix*.13,.73+mix*.12,.80+mix*.1,opacity)
    else if(surface){
      const beige=a.map==='canyon'||a.map==='caldera'
      emit(p,diameter,(beige?.34:.26)+.1*mix,(beige?.23:.25)+.07*mix,.20+.06*mix,opacity)
    }else{
      const soot=.096+mix*.085
      const inner=thermal&&j%8===1?separationHeat(h):0
      emit(p,diameter,soot*1.06+.35*inner,soot*.98+.08*inner,soot*.92+.018*inner,opacity)
    }
  }
}

// No second full-screen flash after the recorded point of contact.
export function residualHeat(age:number){
  return smooth(age/.057)*(1-smooth(age/.34))
}

// Small afterglows at the fracture edges: warm for the first few frames of
// separation, but bounded and distinct from the recorded impact flare.
export function separationHeat(age:number){
  return .53*smooth(age/.065)*(1-smooth(age/.78))
}
