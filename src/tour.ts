import {create,clone,step,HZ,clamp,angle,EDGE,CEILING,type Match,type Plane} from './core.ts'
import {configure,type Selection,type Arena} from './catalog.ts'
import {SkyCursor} from './steering.ts'
import {FlightControls} from './controls.ts'
import {energyTour,type TurnTrace} from './energyTour.ts'
import {trimStart} from './aero.ts'
import {boundaryState} from './boundary.ts'
import {climateBands,flyThroughX} from './weather.ts'
import {applyWear,durability,type Component} from './damage.ts'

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
    [3950,-659,533],[3500,-574,440],[2750,-526,348],[2090,-429,272],[1430,-282,192],
    [780,-116,115],[213,67,87],[-475,188,73],[-960,92,91],[-1550,-201,152],
    [-2010,-406,283],[-2660,-644,584],[-3240,-826,938],[-4500,-1080,1400]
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
  fjord:['雪线','山口','掠冰','翻滚'],city:['西口进港','中环海旁','湾仔海角','东口跃升'],
  pillars:['入谷','石门','绕峰','出峡'],caldera:['环礁','黑沙','火山','翻滚']
}
const faultTitles={intact:'隼影 · 完好对照',leftWing:'隼影 · 左翼失效',rightWing:'隼影 · 右翼失效',
  powerLoss:'隼影 · 动力失效',tailLoss:'隼影 · 尾翼重损',hullLoss:'隼影 · 机身重损'}
const faults:Record<keyof typeof faultTitles,Component|null>={
  intact:null,leftWing:'port',rightWing:'starboard',powerLoss:'engine',tailLoss:'tail',hullLoss:'hull'
}
const routeTitles={...faultTitles,energy:'高速急转 · 180°',tour:'低空试飞',skim:'超低空',cloud:'穿云试飞',speed:'高速试飞',handling:'操控对照',
  pedals:'座舱 · 脚蹬联动',flaps:'隼影 · 襟翼取舍',
  handoff:'隼影 · 键鼠交接',clock:'隼影 · 下半圈转向',diagonal:'隼影 · 高速斜拉',
  tracking:'隼影 · 鼠标试飞',power:'隼影 · 满油门试飞',ridge:'隼影 · 雪峰试飞',bank:'隼影 · 连续转向',survey:'高空俯冲',edge:'高速回场',boundary:'隼影 · 空域边界',loop:'垂直回环'}
export type FlightRoute=keyof typeof routeTitles
export function flightRoute(input?:string|null):FlightRoute{
  return input&&Object.hasOwn(routeTitles,input)?input as FlightRoute:'tour'
}
function itinerary(frames:Match[],route:FlightRoute,chapters:number[],comparison?:string[],trace?:TurnTrace){
  const [keys,labels]=Object.hasOwn(faults,route)
    ?[['start','boost','bank','pull'],['平飞','加力','滚转','拉起']]
    :route==='boundary'
    ?[['notice','turn','outside','inside'],['预警','转向提示','越界','回场']]
    :route==='edge'
    ?[['out','auto','release','inside'],['冲出','返航','交还','回场']]
    :route==='loop'
    ?[['pull','top','down','level'],['拉起','倒飞','下冲','改平']]
    :route==='survey'
    ?[['high','drop','recover'],['高空','俯冲','改平']]
    :route==='ridge'
    ?[['start','rise','pass','level'],['对准雪峰','低空辅助','越过山脊','收稳']]
    :route==='energy'&&chapters.length===5
    ?[['start','entry','quarter','half','recover'],['同速入弯','首秒抢角','转过 90°','新版出弯','出弯对比']]
    :route==='energy'
    ?[['start','quarter','half','recover'],['同速入弯','转过 90°','新版出弯','出弯对比']]
    :route==='flaps'
    ?[['start','turn','half','cost'],['入弯','前两秒','半圈','持续掉速']]
    :route==='power'
    ?[['eight','reverse','pull','stop'],['高速跟踪','连续反打','大坡度转弯','松手收稳']]
    :route==='handoff'
    ?[['turn','cross','keys','quick'],['横拉下压','倒飞反打','键鼠交接','高速连打']]
    :route==='diagonal'
    ?[['five','seven','reverse'],['直拉五点','直拉七点','中途反打']]
    :route==='clock'
    ?[['five','clockwise','counter'],['直拉五点','五点转七点','七点转五点']]
    :route==='tracking'
    ?[['sweep','diagonal','reverse','fine'],['横拉','斜下拉','连续反打','微调']]
    :route==='bank'
    ?[['right','recover','left','cross'],['右转接下拉','拉平','左转接下拉','越过倒飞']]
    :route==='handling'
    ?[['reverse','fine','roll','level','dive'],['反向','微调','翻滚','拉起','右转下压']]
    :route==='pedals'
    ?[['start','left','right','return'],['居中','左踏板','右踏板','回中']]
    :route==='speed'
    ?[['run','pull','reverse','roll','climb'],['冲刺','拉起','反向','翻滚','跃升']]
    :route==='cloud'
      ?[['boost','cloud','climb','turn'],['加力','穿云','出云','急转']]
      :[['light','sea','bridge','roll'],routeNames[frames[0].p[0].map]]
  return {frames,route,title:routeTitles[route],keys,labels,chapters,comparison,trace,high:route==='cloud',skim:route==='skim'}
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
  const layer=climateBands[a.map]
  const offset=layer.base+.38*layer.depth-1466.4,dx=flyThroughX[a.map]+486
  for(const gate of gates){gate[2]+=offset;gate[1]+=dx}
  Object.assign(a,{x:-890+dx,y:1200+offset,z:4000,yaw:-.20,pitch:.21,speed:244,throttle:.52})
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
  Object.assign(a,{x:a.map==='pillars'?-4480:48,y:a.map==='canyon'?972:864,z:3640,yaw:-.02,pitch:-.075,speed:194,throttle:.33,lever:.33})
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

// Relative mouse travel in a 1280 × 720 window. Each gesture spans nine
// simulation steps. The same timeline drives the replay and the input label.
const drags=[
  [30,250,0],[210,250,100],[375,0,-100],
  [510,160,0],[552,-320,0],[594,320,0],[636,-320,0],[678,320,0],
  [870,-40,0],[930,20,0]
] as const
const bankDrags=[
  [30,250,0],[72,0,320],[240,0,-210],[318,0,-110],
  [420,-250,0],[462,0,290],[471,145,0]
] as const
export function trackingCue(tick:number,bank=false){
  const drag=(bank?bankDrags:drags).find(([start])=>tick>start&&tick<=start+9)
  if(!drag)return tick<31?'平飞':'鼠标静止'
  const [,x,y]=drag
  return y>0?(x?'右下斜拉':'向下拉'):y<0?'向上拉':x>0?'向右拉':'向左拉'
}
const weave=4*HZ,reverse=weave+30,pull=reverse+5*72+60,release=pull+12
export function powerCue(tick:number){
  if(tick<=weave)return '满油门 · 画八字'
  if(tick>pull&&tick<=release)return '向右大拉'
  if(tick>reverse&&tick<=reverse+5*72){
    const n=tick-reverse-1
    if(n%72<9)return Math.floor(n/72)%2?'向左反打':'向右拉'
  }
  return '鼠标静止'
}
// Frame numbers are fixed simulation ticks. All chapters share one flight,
// including the kinetic state at key release and the speed gained in a dive.
type Gesture=[number,number,number,number,string,('dive'|'pull'|'level')?]
const handoffInputs:Gesture[]=[
  [30,9,250,0,'向右横拉'],[74,9,0,210,'横拉后下压'],
  [198,9,-360,0,'向左横拉'],[240,9,0,300,'深压机头'],[273,9,510,-215,'右上反打'],
  [436,9,-260,0,'向左横拉'],[460,42,0,0,'W 下压','dive'],[502,5,140,-40,'松开 W · 鼠标向右'],
  [625,48,0,0,'S 拉起','pull'],[673,5,-110,-107,'松开 S · 鼠标向左'],
  [775,9,240,0,'向右横拉'],[820,9,-425,0,'向左反打'],[860,9,350,0,'再向右反打']
]
// A single uninterrupted flight. The second drag crosses the remaining
// offset of the ring after the nose has moved, not the original pixel span.
const diagonalY=160*Math.sqrt(3)
const clockInputs:Gesture[]=[
  [30,9,160,diagonalY,'直拉五点'],[185,146,0,0,'Z 回正','level'],
  [390,9,160,diagonalY,'拉向五点'],[430,9,-230,0,'横移至七点'],[565,146,0,0,'Z 回正','level'],
  [750,9,-160,diagonalY,'拉向七点'],[790,9,230,0,'横移至五点'],[925,146,0,0,'Z 回正','level']
]
// Reproduce the troublesome medium throw at full throttle. No teleport or
// reset between chapters. Takeover inherits all surface travel and momentum.
const mediumY=85*Math.sqrt(3)
const diagonalInputs:Gesture[]=[
  [30,9,85,mediumY,'直拉五点'],[174,106,0,0,'Z 回正','level'],
  [330,9,-85,mediumY,'直拉七点'],[474,106,0,0,'Z 回正','level'],
  [630,9,100,185,'直拉五点'],[673,9,-210,-163,'左上反打']
]
export function diagonalCue(tick:number){return gestureCue(diagonalInputs,tick)}
function gestureCue(inputs:Gesture[],tick:number){
  for(let i=inputs.length-1;i>=0;i--){
    const [start,duration,,,label,key]=inputs[i]
    if(tick<=start)continue
    if(tick<=start+duration)return label
    if(!key&&tick<=start+46)return label+(label.startsWith('松开')?'':' · 鼠标已停')
    return '鼠标静止'
  }
  return '平飞'
}
export function handoffCue(tick:number){return gestureCue(handoffInputs,tick)}
export function clockCue(tick:number,rollVelocity:number){
  const label=gestureCue(clockInputs,tick)
  // A left bank just after passing inverted may still be rolling right.
  // Display the measured direction rather than inferring it from bank.
  if(Math.abs(rollVelocity)<.12)return label
  return label+(rollVelocity>0?' · 顺时针':' · 逆时针')
}
function gestureTour(route:'handoff'|'clock'|'diagonal'){
  const s=create(true,92,{map:'coast',physics:'realistic',blue:{jet:'falcon'}})
  const a=s.p[0],c=new FlightControls()
  const clock=route==='clock',high=route==='diagonal'
  const inputs=high?diagonalInputs:clock?clockInputs:handoffInputs
  a.y=high?1850:clock?2450:2250;a.z=high?3590:clock?3220:2375;a.speed=high?1000/3.6:clock?185:175
  c.lever=a.throttle=a.lever=clock?0:1
  trimStart(a)
  const frames=[clone(s)]
  while(s.tick<(high?15:clock?18:17)*HZ){
    const action=inputs.find(([start,duration])=>s.tick>=start&&s.tick<start+duration)
    if(action){
      const [,duration,dx,dy,,key]=action
      if(key)c.down(key,false)
      else c.pointer(a,dx/duration,dy/duration,720,1,0,false,true,1280)
    }
    step(s,[c.steer(a,false,[0,0]),{}])
    if(action?.[5]&&s.tick===action[0]+action[1])c.keys.delete(action[5])
    frames.push(clone(s))
  }
  return itinerary(frames,route,high?[0,300,600]:clock?[0,360,720]:[0,186,420,762])
}

// One short flight through the same controls as the full-power benchmarks.
// Only the initial trim is authored. Every frame can become live practice.
// Two independent mouse sweeps. Only the flight with flaps deployed goes
// into the replay. Taking over drops the comparison immediately.
function flapTour(){
  const runs=[true,false].map(flaps=>{
    const s=create(true,0,{map:'coast',physics:'realistic',blue:{jet:'falcon'}})
    const a=s.p[0],c=new FlightControls()
    c.cursor.wide=false // Same 61.6° command as the recorded flap comparison.
    Object.assign(a,{x:0,y:1000,z:1370,yaw:0,speed:540/3.6,throttle:1,lever:1})
    c.lever=1
    trimStart(a)
    let turn=0
    return {s,a,advance(){
      const before=Math.atan2(a.vx,-a.vz)
      c.pointer(a,60,0,720,1,0,false,true,1280)
      step(s,[{...c.steer(a,false,[0,0]),flaps},{}])
      turn+=angle(Math.atan2(a.vx,-a.vz)-before)*180/Math.PI
      return turn
    }}
  })
  const [open,closed]=runs
  const frames=[clone(open.s)],comparison=['同速入弯  ·  对比收起襟翼']
  for(let i=0;i<14*HZ;i++){
    const delta=open.advance()-closed.advance()
    const diff=Math.round((open.a.speed-closed.a.speed)*3.6)
    comparison.push('比收起时'+(delta>=0?'多转 ':'少转 ')+Math.abs(delta).toFixed(1)+'°  ·  '+(diff>0?'+':'')+diff+' km/h')
    frames.push(clone(open.s))
  }
  return itinerary(frames,'flaps',[0,2*HZ,6*HZ,11*HZ],comparison)
}
function powerTour(){
  const s=create(true,92,{map:'coast',physics:'realistic',blue:{jet:'falcon'}})
  const a=s.p[0],controls=new FlightControls()
  // Approach the bridge from farther out. Finishing above the channel
  // leaves a clear, hands-off run after takeover at the very last frame.
  a.z=4070
  a.speed=1000/3.6
  controls.lever=a.throttle=a.lever=1
  trimStart(a)
  const frames=[clone(s)]
  let x=0,y=0
  while(s.tick<release+5*HZ){
    const i=s.tick,leg=i-reverse
    let dx=0,dy=0
    if(i<weave){
      const phase=2*Math.PI*(i+1)/weave
      const nx=80*Math.sin(phase),ny=30*Math.sin(2*phase)
      dx=nx-x;dy=ny-y;x=nx;y=ny
    }else if(leg>=0&&leg<5*72&&leg%72<9){
      dx=(leg<9?160:Math.floor(leg/72)%2?-320:320)/9
    }else if(i>=pull&&i<release)dx=48
    controls.pointer(a,dx,dy,720,1,0,false,true,1280)
    step(s,[controls.steer(a,false,[0,0]),{}])
    frames.push(clone(s))
  }
  return itinerary(frames,'power',[0,reverse,pull,release+2*HZ])
}
// Reproduce a fast vertical drag facing the snow ridge. As with other
// tours, switching to live input keeps the current plane and destination.
function ridgeTour(){
  const s=create(true,0,{map:'fjord',physics:'realistic',blue:{jet:'falcon'}})
  const a=s.p[0],controls=new FlightControls()
  a.yaw=-Math.PI/3
  a.speed=1000/3.6
  controls.lever=a.throttle=a.lever=1
  trimStart(a)
  const frames=[clone(s)]
  let previous=0
  while(s.tick<21*HZ){
    let dy=0
    if(s.tick<15*HZ){
      const y=170*Math.sin(Math.PI*s.tick/5)
      dy=y-previous
      previous=y
    }else if(s.tick<16.25*HZ)dy=7
    controls.pointer(a,0,dy,720,1,0,false,true,1280)
    step(s,[controls.steer(a,false,[0,0]),{}])
    frames.push(clone(s))
  }
  return itinerary(frames,'ridge',[0,5*HZ,10*HZ,15*HZ])
}
function trackingTour(route:'tracking'|'bank'){
  const s=create(true,92,{map:'coast',physics:'realistic',blue:{jet:'falcon'}})
  const bank=route==='bank'
  if(bank){
    s.p[0].y=1550
    trimStart(s.p[0])
  }
  const frames=[clone(s)],controls=new FlightControls()
  while(s.tick<(bank?12:17)*HZ){
    const a=s.p[0]
    const drag=(bank?bankDrags:drags).find(([start])=>s.tick>=start&&s.tick<start+9)
    if(drag)controls.pointer(a,drag[1]/9,drag[2]/9,720,1,0,false,true,1280)
    step(s,[controls.steer(a,false,[0,0]),{}])
    frames.push(clone(s))
  }
  return itinerary(frames,route,bank?[0,4*HZ,7*HZ,471]:[0,3*HZ,8*HZ,14*HZ])
}

// The same physical inputs drive both takes. Never interpolate between models
// or replace the pose to hit a cinematic mark. Each frame can be taken over.
export function handlingTour(options:Selection){
  const s=create(true,92,{...options,map:'coast'}),a=s.p[0],c=new FlightControls()
  const frames=[clone(s)]
  for(let i=0;i<23*HZ;i++){
    const t=i-HZ
    let dx=0,dy=0
    if(t>=0&&t<9)dx=60
    if(t>=30&&t<39)dx=-90
    if(i===5*HZ){dx=12;dy=-10}
    if(i===6*HZ){dx=-12;dy=10}
    // Give the slowest heavy airframe time to finish the full roll before
    // the keyboard takes over. Then reproduce a right sweep followed by down.
    if(i===11.5*HZ)c.down('pull',false)
    if(i===11.5*HZ+26)c.keys.delete('pull')
    if(i===12.5*HZ)c.down('level',false)
    if(i===16*HZ)c.keys.delete('level')
    if(i>=16*HZ&&i<16*HZ+9)dx=250/9
    if(i>=17.5*HZ&&i<17.5*HZ+9)dy=450/9
    c.pointer(a,dx,dy,720,1,0,false,true,1280)
    step(s,[{...c.steer(a,false,[0,0]),roll:i===7*HZ?1:0},{}])
    frames.push(clone(s))
  }
  const clip=itinerary(frames,'handling',[0,5*HZ,7*HZ,11.5*HZ,16*HZ])
  clip.title=options.physics==='realistic'?'拟真飞行':'经典飞行'
  return clip
}

// Reproducible steep view over the central channel on all six courses.
// Set only the initial descent. Every sample thereafter is playable.
function surveyTour(config:Selection){
  const s=create(true,92,config),a=s.p[0],slope=-.94
  Object.assign(a,{x:0,y:3550,z:2320,speed:244,throttle:0})
  if(a.realistic)trimStart(a)
  a.pitch+=slope
  a.vy=a.speed*Math.sin(slope)
  a.vz=-a.speed*Math.cos(slope)
  const frames=[clone(s)]
  for(let tick=0;tick<11*HZ;tick++){
    step(s,[{level:tick>=5*HZ,lever:0},{}])
    frames.push(clone(s))
  }
  return itinerary(frames,'survey',[0,2*HZ,5*HZ])
}

// Oblique approach in level flight, with only the normal return assist.
function boundaryTour(){
  const s=create(true,92,{physics:'realistic',map:'coast',blue:{jet:'falcon'}}),a=s.p[0]
  Object.assign(a,{x:1600,z:-3150,y:1300,yaw:.36,speed:1000/3.6,throttle:1,lever:1})
  trimStart(a)
  const frames=[clone(s)],marks:number[]=[]
  for(let tick=0;tick<36*HZ;tick++){
    step(s,[{lever:1},{}])
    frames.push(clone(s))
    const b=boundaryState(a)
    if([b.approaching,b.urgent,b.outside,!b.outside][marks.length])marks.push(s.tick)
    if(marks.length===4&&s.tick>=marks[3]+2*HZ)break
  }
  return itinerary(frames,'boundary',marks)
}

// These two manoeuvres start over the same open channel at full throttle.
// Detect chapters from observed events so the player can take over exactly
// at hand-back even when a different airframe changes the timing.
function manoeuvre(route:'loop'|'edge',config:Selection){
  const s=create(true,92,{...config,map:'coast'}),a=s.p[0],loop=route==='loop'
  Object.assign(a,{z:loop?1370:400-EDGE,y:loop?820:CEILING-220,speed:loop?250:380,throttle:1,lever:1})
  if(a.realistic)trimStart(a)
  else a.vz=-a.speed
  if(!loop){
    a.pitch+=.38
    a.vy=a.speed*Math.sin(.38)
    a.vz=-a.speed*Math.cos(.38)
  }
  const frames=[clone(s)],marks=[0]
  let arc=0
  for(let tick=0;tick<36*HZ;tick++){
    const prev=Math.atan2(a.vy,-a.vz)
    const pull=loop&&marks.length<4
    step(s,[{lever:1,bodyAxes:pull,up:pull?1:0,level:marks.length===4},{}])
    frames.push(clone(s))
    if(loop){
      arc+=angle(Math.atan2(a.vy,-a.vz)-prev)
      if(pull&&arc>=[0,Math.PI,1.5*Math.PI,2*Math.PI][marks.length])marks.push(s.tick)
    }else{
      const returning=a.returnTurn||a.returnDive
      if(marks.length===1&&returning||marks.length===2&&!returning||
        marks.length===3&&Math.hypot(a.x,a.z)<=EDGE&&a.y<=CEILING)marks.push(s.tick)
    }
    if(marks.length===4&&s.tick>=marks[3]+2*HZ)break
  }
  return itinerary(frames,route,marks)
}

// A clean and five fault-injected A-01s run the exact same controls. Start
// with a single worn component, then use the normal simulation from tick 0.
// On takeover no script can impose another failure or repair the airframe.
function componentTour(route:keyof typeof faults){
  const s=create(true,92,{physics:'realistic',map:'coast',blue:{jet:'falcon'}})
  const a=s.p[0],part=faults[route]
  a.y=1520
  a.throttle=a.lever=1
  trimStart(a)
  if(part)applyWear(a,{[part]:durability[part]})
  const frames=[clone(s)]
  for(let i=0;i<12*HZ;i++){
    const t=i/HZ
    step(s,[{lever:1,boost:t>=2&&t<5,bankKey:t>=5&&t<5.5?1:0,
      level:t>=6&&t<8,bodyAxes:t>=8&&t<9,up:t>=8&&t<9?1:0},{}])
    frames.push(clone(s))
  }
  return itinerary(frames,route,[0,2*HZ,5*HZ,8*HZ])
}

// A short inspection replay using normal player commands. The cockpit
// reads exactly the same states as a live flight or a saved recording.
function pedalTour(config:Selection){
  const s=create(true,92,config)
  const frames=[clone(s)]
  for(let tick=0;tick<8*HZ;tick++){
    const t=tick/HZ
    const rudder=t<1?0:t<2.5?-1:t<3.5?0:t<5?1:t<5.75?0:t<6.5?-.55:0
    step(s,[{rudder,bodyAxes:true},{}])
    frames.push(clone(s))
  }
  return itinerary(frames,'pedals',[0,HZ,3.5*HZ,6.5*HZ])
}

export function flyTour(route:FlightRoute,config:Selection,simulate?:typeof step){
  if(route==='energy'){
    if(!simulate||simulate===step)throw Error('急转对照需要试飞版')
    const {frames,chapters,comparison,trace}=energyTour(config,simulate)
    return itinerary(frames,route,chapters,comparison,trace)
  }
  if(route==='flaps')return flapTour()
  if(route==='pedals')return pedalTour(config)
  if(route==='boundary')return boundaryTour()
  if(route==='ridge')return ridgeTour()
  if(route==='power')return powerTour()
  if(route==='handoff'||route==='clock'||route==='diagonal')return gestureTour(route)
  if(route==='tracking'||route==='bank')return trackingTour(route)
  if(Object.hasOwn(faults,route))return componentTour(route as keyof typeof faults)
  if(route==='loop'||route==='edge')return manoeuvre(route,config)
  if(route==='survey')return surveyTour(config)
  if(route==='handling')return handlingTour(config)
  config={...config,physics:undefined}
  if(route==='speed')return speedTour(config)
  if(route==='cloud')return cloudTour(config)
  return coastTour(config,route==='skim')
}
