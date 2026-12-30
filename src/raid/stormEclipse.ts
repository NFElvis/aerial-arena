import * as T from 'three'
import {playStart} from '../approaches.ts'
import {cloudDensity} from '../weather.ts'

// Compose one bearing per match. The player's starting course determines
// the part of the horizon we light. Never rotate the sun to follow a camera.
// Search nearby openings in the actual cloud field at setup only.
export function eclipseBearing(seed:number){
  const a=playStart('coast',seed)[0],best=new T.Vector3(),v=new T.Vector3()
  let bestCost=Infinity
  for(const offset of [.36,-.36,.49,-.49,.24,-.24]){
    const yaw=a.yaw-offset
    for(const elev of [.164,.115,.226]){
      v.set(-Math.sin(yaw),elev,-Math.cos(yaw)).normalize()
      let cost=Math.abs(elev-.164)*70+Math.abs(Math.abs(offset)-.36)*20
      for(let k=720;k<12200;k+=100){
        const y=a.y+k*v.y
        if(y<980)continue
        if(y>2260)break
        cost+=100*cloudDensity('coast',a.x+k*v.x,y,a.z+k*v.z,0)
        if(cost>bestCost)break
      }
      if(cost<bestCost){bestCost=cost;best.copy(v)}
    }
  }
  return best
}

// Near, fly-through weather is drawn by Atmosphere at its original depth.
// This is the distant upper deck, its rain curtains and the eclipse seen
// through a clearing. No screen-space veil is drawn over aircraft or HUD.
export const eclipseSky=`
float r3Corona(vec2 p,float t){
 float phi=atan(p.y,p.x),r=length(p);
 vec2 a=normalize(p+vec2(.0001));
 float filament=textureLod(noiseTex,a*.49+r*.011+t*.0006,1.).r;
 float flame=textureLod(noiseTex,a*1.37+r*.015-t*.0011,.6).r;
 return .35+1.6*filament*flame+.18*sin(6.*phi+.64)*sin(3.*phi-.54);
}
vec3 r3Sun(vec3 base,vec3 ray,float dusk,float clouds,float edge){
 vec3 right=normalize(vec3(sun.z,0.,-sun.x));
 vec3 up=cross(sun,right);
 float radius=.049;
 vec2 p=vec2(dot(ray,right),dot(ray,up))/radius;
 float d=length(p);
 float fringe=max(.0,d-1.);
 float pin=smoothstep(.52,.98,dusk);
 float corona=r3Corona(p,tm);
 float fire=exp(-fringe*3.8)+.33*exp(-fringe*.91);
 // The last arc contracts towards totality. A small, uneven rim remains.
 vec2 shift=vec2(.28,-.078)*pow(1.-dusk,1.8)+vec2(.009,-.003);
 float limb=length(p-shift);
 float mask=1.-smoothstep(.96,1.02,limb);
 float bead=exp(-abs(limb-1.)*20.)*pow(max(0.,dot(normalize(p+vec2(.0001)),vec2(-.91,.418))),36.);
 vec3 light=mix(vec3(1.,.64,.18),vec3(1.,.29,.052),dusk);
 vec3 disc=vec3(1.4,1.04,.54)*(1.-smoothstep(.978,1.026,d));
 vec3 ghost=vec3(.009,.008,.021)+light*(.006+.022*pow(min(1.,limb),4.));
 vec3 jets=light*fire*corona*(.89+.55*pin);
 jets+=light*.26*exp(-fringe*1.55)*smoothstep(.48,.66,edge);
 jets+=vec3(1.35,1.07,.71)*exp(-abs(d-1.)*29.)*(1.+.26*corona);
 vec3 outputLight=mix(base+disc+jets,ghost,mask);
 outputLight+=vec3(1.7,1.23,.83)*bead*(1.-.76*pin);
 return mix(outputLight,base,clouds*.3);
}
vec3 r3Sky(vec3 ray){
 float dusk=raidWeather.y,blue=1.-abs(2.*dusk-1.);
 float alt=asin(clamp(ray.y,-1.,1.));
 float az=atan(ray.x,ray.z);
 float beam=rqFacing(ray);
 vec2 dir=normalize(ray.xz+vec2(.000001));
 vec2 axis=normalize(sun.xz);
 float facing=max(0.,dot(axis,dir));
 float hi=max(0.,alt);
 vec3 low=rqHorizon(ray),zenith=mix(vec3(.014,.041,.095),vec3(.023,.014,.056),dusk);
 vec3 gold=mix(vec3(1.,.61,.205),vec3(1.,.22,.046),dusk);
 vec3 col=mix(low,zenith,1.-exp(-hi*6.5));
 float wheel=atan(dir.x*axis.y-dir.y*axis.x,dot(dir,axis));
 // Preserve a crisp, small-scale cloud profile over the horizon. The
 // photograph supplies only the relief, not the original midday colour.
 vec2 uv=vec2(.628+wheel*.159154943,.448+hi*.339+.094*(1.-exp(-hi*12.)));
 vec3 relief=textureLod(sky,uv,.11).rgb;
 float ridge=dot(relief,vec3(.37,.55,.08));
 float high=1.-smoothstep(.16,.57,hi);
 float cumulus=smoothstep(.13,.63,ridge+.14*(relief.r-relief.b))*high;
 float glow=pow(facing,3.2)*(.22+.78*(1.-blue*.53));
 col+=gold*glow*(.33*pow(beam,13.)+.79*pow(beam,137.));
 vec3 cl=vec3(.155,.16,.26)*(.57+.46*ridge)+
   gold*(.32+.68*glow)*smoothstep(.32,.93,ridge);
 col=mix(col,cl,.88*cumulus);
 // Two weather scales. The bank's scalloped edge stays far beyond the island
 // while a higher, wind-sheared anvil crosses the open zenith.
 vec2 dome=ray.xz/(.52+.8*max(0.,ray.y));
 vec2 st=dome*.54+cameraPosition.xz*.000009-tm*vec2(.00076,.00026);
 float nw=texture2D(noiseTex,st).r;
 vec2 fold=st*2.51+nw*.125;
 float fine=texture2D(noiseTex,fold).r;
 float wisps=texture2D(noiseTex,fold*3.22+fine*.036).r;
 float n=.54*nw+.31*fine+.15*wisps;
 float column=texture2D(noiseTex,dir*vec2(.31,.23)+vec2(hi*.025,-tm*.00081)).r;
 float shoulder=.118+.55*(column-.42)+.058*sin(3.*az+1.4);
 float layer=hi-shoulder+.55*(n-.45)+.061*dusk;
 float gap=1.-smoothstep(.923,.999,beam);
 float wall=smoothstep(-.042,.057,layer)*smoothstep(.015,.084,hi);
 float roof=smoothstep(.323,.605,n+.05*dusk);
 float cloud=clamp((.71*wall+.66*roof)*(.30+.70*gap),0.,1.);
 float lip=exp(-abs(layer)*24.);
 float furrow=texture2D(noiseTex,st+.021*axis).r;
 float side=clamp(.42+3.45*(nw-furrow)+.64*(wisps-.45),0.,1.);
 vec3 lead=mix(vec3(.022,.045,.092),vec3(.054,.032,.095),dusk);
 lead+=blue*vec3(.007,.022,.047);
 vec3 shade=lead*(.45+.78*side+.62*wisps+.18*nw);
 shade+=vec3(.056,.085,.117)*side*(.39+fine);
 shade+=gold*(.17+.89*glow)*(.14+.86*side)*(.16+.87*lip)*exp(-hi*2.55);
 col=mix(col,shade,cloud*.932);
 col+=gold*(.125+.69*glow)*lip*smoothstep(.003,.12,hi)*(.19+.81*side)*gap;
 // Crepuscular shafts converge on the same sun, independent of camera roll.
 vec3 tangent=ray-sun*beam;
 float shine=textureLod(noiseTex,normalize(tangent.xz+vec2(.0001))*.85+tm*.00044,1.4).r;
 col+=gold*pow(beam,5.)*max(0.,shine-.33)*.35*(1.-cloud);
 vec2 rainUV=dir*.93+vec2(hi*.11,hi*.044-tm*.00047);
 float streaks=texture2D(noiseTex,rainUV*2.73).r;
 float veil=smoothstep(.48,.62,column)*(.28+.62*streaks);
 veil*=1.-smoothstep(.04,.245,hi);
 col=mix(col,vec3(.041,.066,.127)*(.71+.5*streaks),veil*gap);
 // The high anvil turns almost featureless blue-black towards the zenith.
 // Fade out the fine billows before they look like a flat tiled ceiling.
 col=mix(col,zenith*(.72+.74*nw),.79*smoothstep(.49,1.43,hi));
 col=mix(low,col,smoothstep(-.027,.044,alt));
 // Distant, localized lightning. Angular stamps repeat around the horizon,
 // not across screen space. Only one discharge envelope can light a sector.
 if(raidWeather.z>.001){
   float delta=az-raidWeather.w;
   float sector=mod(delta+1.0472,2.0944)-1.0472;
   vec2 q=vec2(sector,alt-.171);
   float pool=exp(-14.*dot(q,q));
   vec2 mark=q*vec2(2.4,2.8)+.5;
   float bolt=texture2D(raidFork,clamp(mark,0.,1.)).a;
   float arc=bolt*smoothstep(-.008,.031,alt)*(1.-smoothstep(.238,.361,alt));
   vec3 electric=vec3(.43,.66,1.);
   col+=(electric*pool*(.32+.62*side)*(1.-.58*cloud)+vec3(.94,.98,1.)*arc*3.4)*raidWeather.z;
 }
 if(beam>.883)col=r3Sun(col,ray,dusk,cloud,side);
 return col;
}
`
