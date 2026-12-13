import {create,clone,step,HZ,clamp,type Match,type Plane} from './core.ts'
import {configure,type Selection,type Arena} from './catalog.ts'
import {SkyCursor} from './steering.ts'

// A virtual pilot uses the same direction cursor and control limits as the player.
// The spline is a series of aim points. It never moves the airframe directly.
const routes:Record<Arena,number[][]>={
  canyon:[
    [3950,130,495],[3500,62,427],[2830,40,301],[2260,128,198],[1500,35,157],
    [670,-160,95],[180,-117,75],[-400,132,138],[-1100,212,231],[-1850,-78,300],
    [-2330,-220,485],[-2680,-157,773],[-3400,125,1160],[-4500,290,1390]
  ],
  fjord:[
    [3950,-36,852],[3500,20,739],[2580,-60,628],[1830,-170,516],[1100,-144,378],
    [460,125,234],[-350,235,130],[-1160,68,83],[-1590,-131,112],[-2080,-247,298],
    [-2500,-188,663],[-2950,-70,918],[-3750,556,1514],[-4550,850,1820]
  ],
  city:[
    [3950,169,538],[3500,71,421],[2750,-148,317],[2090,-246,209],[1430,-279,117],
    [780,-146,91],[213,68,78],[-475,174,92],[-960,144,162],[-1550,-86,267],
    [-2010,-172,389],[-2660,-48,748],[-3240,234,992],[-4500,799,1150]
  ],
  pillars:[
    [3950,70,664],[3500,136,575],[2820,92,470],[2170,146,365],
    [1690,-45,288],[1220,-130,221],[750,-258,170],[215,-385,124],
    [-280,-320,153],[-825,-90,197],[-1230,110,189],[-1770,282,245],
    [-2080,227,315],[-2560,-102,438],[-3140,-337,641],[-4500,50,1200]
  ],
  caldera:[
    [3950,269,925],[3500,120,830],[2620,-230,715],[1600,-631,532],[920,-436,363],
    [300,46,289],[-360,312,321],[-960,154,305],[-1570,117,391],[-2170,307,641],
    [-2730,631,862],[-3600,1310,1485],[-4500,1410,1580]
  ],
  coast:[
  [3950,-60,244],[3500,-180,154],[2760,-340,67],[2220,-422,47],
  [1830,-400,32],[940,95,27],[560,272,38],[195,300,56],
  [-200,195,48],[-970,-209,29],[-1440,-339,44],[-1790,-350,49],
  [-2110,-311,78],[-2520,-132,315],[-3110,20,693],[-4500,780,1140]
  ]
}
export const routeNames:Record<Arena,string[]>={
  coast:['灯塔','掠海','穿桥','翻滚'],canyon:['入谷','绕柱','贴地','跃升'],
  fjord:['雪线','山口','掠冰','翻滚'],city:['进港','沿江','夜航','跃升'],
  pillars:['入谷','石门','绕峰','出峡'],caldera:['环礁','黑沙','火山','翻滚']
}
const routeTitles={tour:'低空试飞',skim:'超低空',cloud:'穿云试飞',speed:'高速试飞'}
export type FlightRoute=keyof typeof routeTitles
export function flightRoute(input?:string|null):FlightRoute{
  return input==='speed'||input==='cloud'||input==='skim'?input:'tour'
}
function itinerary(frames:Match[],route:FlightRoute,chapters:number[]){
  const [keys,labels]=route==='speed'
    ?[['run','pull','reverse','roll','climb'],['冲刺','拉起','反向','翻滚','跃升']]
    :route==='cloud'
      ?[['boost','cloud','climb','turn'],['加力','穿云','出云','急转']]
      :[['light','sea','bridge','roll'],routeNames[frames[0].p[0].map]]
  return {frames,route,title:routeTitles[route],keys,labels,chapters,high:route==='cloud',skim:route==='skim'}
}
function line(gates:number[][],z:number,k:number){
  const i=gates.findIndex(p=>p[0]<=z)
  if(i<1)return gates[i===0?0:gates.length-1][k]
  const [a,b,c,d]=[gates[i-2]||gates[i-1],gates[i-1],gates[i],gates[i+1]||gates[i]]
  const l=b[0]-c[0],f=(b[0]-z)/l
  const m=l*(c[k]-a[k])/(a[0]-c[0])
  const n=l*(d[k]-b[k])/(b[0]-d[0])
  return b[k]+f*(m+f*(3*(c[k]-b[k])-2*m-n+f*(2*(b[k]-c[k])+m+n)))
}
function point(d:SkyCursor,a:Plane,gates=routes[a.map]){
  const lead=clamp(-a.vz*.64,113,240)
  const x=line(gates,a.z-lead,1)-a.x,y=line(gates,a.z-lead,2)-a.y
  d.active=true
  d.yaw=Math.atan2(-x,lead)
  d.pitch=Math.atan2(y,Math.hypot(x,lead))
}
// Extra low passes for the two courses with a continuous clear channel.
// Each point is a request to the normal cursor pilot. Takeover, collisions
// and the recorded model state stay compatible with the ordinary tours.
const passes:Partial<Record<Arena,number[][]>>={
  coast:[
    [3950,-60,172],[3500,-180,111],[2830,-333,39],[2180,-421,18],
    [1730,-380,13],[990,60,11],[590,244,16],[190,302,25],
    [-190,194,18],[-980,-218,12],[-1440,-325,18],[-1790,-340,27],
    [-2110,-311,72],[-2520,-132,315],[-3110,20,693],[-4500,780,1140]
  ],
  canyon:[
    [3950,130,302],[3500,62,231],[2810,28,121],[2220,35,47],[1720,127,25],
    [1310,192,23],[842,164,22],[540,87,21],[-80,-165,22],[-590,-312,27],
    [-1010,-322,37],[-1450,-212,47],[-1740,-159,133],
    [-2280,-178,403],[-2680,-157,773],[-3400,125,1160],[-4500,290,1390]
  ]
}
export function coastTour(options?:Selection,low=false){
  const config=configure(options)
  const s=create(true,92,config),a=s.p[0],d=new SkyCursor()
  const skim=low&&!!passes[config.map]
  const gates=skim?passes[config.map]!:routes[config.map]
  const [,x,y]=gates[1]
  Object.assign(a,{x,y,z:3500,yaw:config.map==='coast'?.234:0,pitch:-.15,speed:222,throttle:.25})
  const frames=[clone(s)]
  let rollAt=0
  for(let i=0;i<30*HZ;i++){
    if(!rollAt&&a.z< -2190)rollAt=i
    if(!rollAt)point(d,a,gates)
    else {
      const t=(i-rollAt)/HZ
      d.yaw=-.42-1.8*clamp((t-1.18)/1.66,0,1)
      d.pitch=.67-.78*clamp((t-.69)/1.71,0,1)
      if(a.map!=='coast'){
        const tall=a.map==='fjord'||a.map==='caldera'||a.map==='pillars'
        d.pitch=(tall?1.03:.83)-(tall?.79:.86)*clamp((t-1.3)/1.84,0,1)
        d.yaw=(a.map==='city'?1:-1)*(.34+1.54*clamp((t-1.64)/1.86,0,1))
      }
    }
    step(s,[{...d.guide(a),lowAssist:skim?false:undefined,thrust:.24,boost:!rollAt&&a.z< -555,roll:rollAt&&i===rollAt?1:0},{}])
    frames.push(clone(s))
  }
  const before=(z:number)=>frames.findIndex(f=>f.p[0].z<=z)
  return itinerary(frames,skim?'skim':'tour',[0,before(1380),before(-620),before(-1990)])
}

// Use normal flight controls throughout so the pilot can take over at any frame.
export function cloudTour(options?:Selection){
  const config=configure(options),s=create(true,92,config),a=s.p[0],d=new SkyCursor()
  const gates=[
    [4800,-990,990],[4000,-890,1200],[3370,-730,1330],[2560,-521,1480],
    [1850,-405,1510],[1200,-260,1830],[450,120,2280],[-310,415,2490],
    [-980,313,2510],[-1540,-184,2260],[-2250,-682,1810],[-3200,-1120,1120]
  ]
  Object.assign(a,{x:-890,y:1200,z:4000,yaw:-.20,pitch:.21,speed:244,throttle:.52})
  const frames=[clone(s)]
  for(let i=0;i<30*HZ;i++){
    const time=i/HZ
    if(time<17)point(d,a,gates)
    else{
      d.yaw=.85+Math.min(3.75,(time-17)*.49)
      d.pitch=-.53+.97*clamp((time-17)/4,0,1)-.59*clamp((time-23)/6,0,1)
    }
    step(s,[{...d.guide(a),thrust:.6,boost:time<4.2||time>17.45&&time<21.35||time>25.8},{}])
    frames.push(clone(s))
  }
  return itinerary(frames,'cloud',[0,6*HZ,11*HZ,18*HZ])
}

// A straight acceleration through humid air, an uphill break and reversal,
// a rolling descent and a climbing return. No forced cloud or camera cues.
export function speedTour(options?:Selection){
  const s=create(true,113,configure(options)),a=s.p[0],cursor=new SkyCursor()
  Object.assign(a,{x:a.map==='pillars'?-4480:48,y:864,z:3640,yaw:-.02,pitch:-.075,speed:194,throttle:.33,lever:.33})
  const frames=[clone(s)]
  cursor.active=true
  for(let i=0;i<30*HZ;i++){
    const t=i/HZ
    if(t<4.1){
      cursor.yaw=-.02;cursor.pitch=-.075
    }else if(t<7.18){
      cursor.yaw=-1.68;cursor.pitch=.42
    }else if(t<11.6){
      cursor.yaw=.714;cursor.pitch=.035
    }else if(t<16.1){
      cursor.yaw=.24;cursor.pitch=-.183
    }else if(t<20.6){
      cursor.yaw=-2.24;cursor.pitch=.418
    }else if(t<24.5){
      cursor.yaw=-3.23;cursor.pitch=.14
    }else{
      cursor.yaw=-4.42;cursor.pitch=-.35
    }
    const boost=t<2.97||t>4.14&&t<5.95||t>13.12&&t<15.5||t>16.2&&t<17.87||t>25
    step(s,[{...cursor.guide(a),thrust:t>6&&t<12?.02:.83,boost,roll:i===12*HZ?-1:0},{}])
    frames.push(clone(s))
  }
  return itinerary(frames,'speed',[0,4*HZ,7*HZ,12*HZ,16*HZ])
}

export function flyTour(route:FlightRoute,config:Selection){
  if(route==='speed')return speedTour(config)
  if(route==='cloud')return cloudTour(config)
  return coastTour(config,route==='skim')
}
