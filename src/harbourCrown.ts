import type {Building} from './regions.ts'

// Adapted to the six existing combat quays from the Z4 "飞越维港" art study
// (dot/archive-2026-12-18 a0b8f55). Only the visual language crosses over.
// Metres, lots, roof heights and navigation references belong to 暮湾新城.
const bank=7, exchange=8, terraces=9, lantern=10, ribbon=11
const landmarks=new Map<number,number>([
  // West bank. The diamond, steel fins and a shallow stacked terrace
  // have different widths and heights even in silhouette.
    [-740,296,bank],[-1332,740,exchange],[-1184,740,lantern],
    [-740,1480,terraces],[-740,-148,ribbon],[-1184,296,terraces],
    [-1036,592,lantern],[-888,888,exchange],
    // East bank skyline, seen against the sunset on the inbound course.
    [592,-592,bank],[592,-444,exchange],[592,-296,lantern],
    [592,-1036,ribbon],[592,-1776,terraces],[1480,-1184,bank],
    [1332,-740,exchange],[1332,-592,exchange],[1184,-444,terraces],
    [1480,-296,lantern],[1628,-740,ribbon]
].map(([x,z,f]):[number,number]=>[x*16000+z,f]))
export function frontage(b:Building){
  return landmarks.get(b.x*16000+b.z)??(b.h>168&&b.kind===6?terraces:b.kind)
}

// Tangent-space distances in metres. Normalize to a screen pixel only at
// the last step. Both the flight view and the water mirror sample these
// same fixtures; the latter uses its own lower-resolution filter width.
export const crownLights=`
float mullionAA(float pos,float radius,float pixel){
  return (1.-smoothstep(max(0.,radius-.5*pixel),radius+.54*pixel,abs(pos)))*min(1.,2.14*radius/pixel);
}
vec3 harbourTrim(float family,float height,float y,float side,float width,vec2 footprint){
  float edge=abs(.5*width-abs(side));
  float u=side/width+.5, v=y/height;
  float top=height-y;
  vec3 gold=vec3(2.3,1.13,.32);
  vec3 shell=vec3(1.32,1.79,2.23);
  vec3 blue=vec3(.056,1.26,2.33);
  vec3 col=vec3(0.);
  if(family==7.){
    // Four heights give the backlit folded truss a triangular cap.
    float course=height*.192;
    float t=abs(fract((y-8.)/(2.*course))-.5)*2.;
    float edgeX=abs(u-t)*width;
    float otherX=abs(1.-u-t)*width;
    float strand=mix(min(edgeX,otherX),edgeX,step(.745,v));
    float pitch=footprint.x+footprint.y*(width/course);
    float bars=mullionAA(strand,1.12,pitch)+.11*exp(-.28*strand);
    float joint=abs(fract((y-8.)/course+.5)-.5)*course;
    float level=mullionAA(joint,.51,footprint.y);
    float fin=mullionAA(edge-1.6,1.15,footprint.x);
    float topTip=smoothstep(.77,.96,v);
    col+=mix(shell,vec3(.45,1.51,2.85),step(.5,u)*topTip)*(.66*bars+.68*fin+.21*level);
    col+=shell*mullionAA(top-1.7,1.45,footprint.y);
  }else if(family==8.){
    float cap=smoothstep(.77,.95,v);
    float rib=(abs(fract(u*10.+.5)-.5)*width*.1);
    float blade=mullionAA(edge-width*.105,.94,footprint.x);
    float sil=exp(-.17*abs(edge-width*.105));
    float head=mullionAA(top-3.,2.27,footprint.y);
    float port=abs(fract((y-6.)/(height*.22)+.5)-.5)*height*.22;
    col+=mix(blue,shell,.46)*(blade*.77+sil*.13)*smoothstep(.07,.27,v);
    col+=shell*(mullionAA(rib,.74,footprint.x)*cap*.66+head*.69);
    col+=blue*(.58*mullionAA(port,.86,footprint.y)+.24*exp(-.1*abs(top-8.)));
  }else if(family==9.){
    float ledge=min(abs(top-.135*height),min(abs(top-.067*height),abs(top-2.)));
    col+=gold*(.66*mullionAA(ledge,1.06,footprint.y)+.14*exp(-.22*ledge));
    col+=gold*.4*mullionAA(abs(edge-3.8),.68,footprint.x)*smoothstep(.27,.82,v);
  }else if(family==10.){
    float flare=smoothstep(.72,.99,v);
    float blade=mullionAA(edge-1.7,1.36,footprint.x);
    float fins=abs(fract(8.*u+.5)-.5)*width/8.;
    col+=gold*(blade*(.42+.52*flare)+(.05+.94*flare)*mullionAA(fins,1.,footprint.x));
    col+=gold*(.18*flare+.56*mullionAA(top-2.65,1.96,footprint.y));
  }else if(family==11.){
    float sweep=top+.32*side, ring=abs(fract(sweep/41.+.5)-.5)*41.;
    vec3 trim=mix(vec3(.95,.36,.54),shell,smoothstep(.07,.96,v));
    col+=trim*(.58*mullionAA(ring,1.08,footprint.y+.31*footprint.x)+.11*exp(-.21*ring));
    col+=trim*(.79*mullionAA(top-2.2,1.66,footprint.y)+.51*mullionAA(edge-2.5,.92,footprint.x));
  }
  return col*smoothstep(8.,17.,y)*.75;
}
`

// Keep every structural fixture inside the original lot. Cap the roof
// setback at 2.1 m; all emergency red beacons stay at collision height.
export const sculptTop=`
  if(code.x>=7.){
    float t=local.y+.5;
    vec2 extent=span.xz;
    vec2 retreat=vec2(0.);
    if(code.x==7.){
      float gate=smoothstep(.78,1.,t);
      local.x-=gate*max(local.x,0.)*min(.078,4.2/extent.x);
      local.z-=gate*min(local.z,0.)*min(.078,4.2/extent.y);
    }else if(code.x==8.){
      retreat=vec2(2.1*smoothstep(.81,1.,t));
    }else if(code.x==9.){
      retreat=vec2(1.08*step(.865,t)+1.01*step(.933,t));
    }else if(code.x==10.){
      retreat=vec2(1.35,2.1)*smoothstep(.90,1.,t);
    }else{
      retreat=vec2(.9,1.82)*smoothstep(.79,1.,t);
    }
    local.xz*=1.-2.*retreat/extent;
  }
`
