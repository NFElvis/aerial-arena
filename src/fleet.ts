// Fictional arcade aircraft. All multipliers are relative to the original
// A-01. Player, bot and replay branches run the same fixed-timestep controls.
export const fleet={
  falcon:{
    code:'A-01',name:'隼影',role:'均衡型',design:'双发 · 双垂尾',color:'#ff9054',
    note:'中速跟转，在 300～600 米稳住炮线。遇轻机留速度，遇快机切内圈。',
    top:322,power:1,thrust:1,drain:22,charge:9,yaw:1,pitch:1,roll:1,response:1,grip:1,drag:1,low:0,voice:1,
    distance:1,tip:6.48,trailZ:3.39
  },
  wisp:{
    code:'F-12',name:'飞萤',role:'轻巧型',design:'单发 · 鸭翼',color:'#9ebeff',
    note:'低速抢内圈最灵巧。交会前减速咬尾，错过后别追着快机爬升。',
    top:286,power:.86,thrust:.86,drain:24,charge:10.5,yaw:1.062,pitch:1,roll:1.19,response:1.31,grip:1.25,drag:1.54,low:5,voice:1.26,
    distance:.91,tip:6.04,trailZ:3.38
  },
  volt:{
    code:'V-28',name:'逐电',role:'高速型',design:'双发 · 三角翼',color:'#ffc657',
    note:'加力冲刺最快。高速穿过交点，拉开后再回攻。硬跟小圈会用光速度。',
    top:383,power:1.34,thrust:1.31,drain:29,charge:8,yaw:1.027,pitch:1.015,roll:.94,response:.88,grip:.87,drag:.84,low:0,voice:1.12,
    distance:1.08,tip:6.93,trailZ:5.16
  },
  orca:{
    code:'H-36',name:'苍鲸',role:'重型',design:'宽翼 · 双尾撑',color:'#c5ced9',
    note:'宽翼保速，持续加力最久。提前压坡走长弯，别在窄谷里频繁换边。',
    top:309,power:.79,thrust:.93,drain:15,charge:7.4,yaw:1.01,pitch:1.01,roll:.75,response:.74,grip:.75,drag:.54,low:8,voice:.74,
    distance:1.18,tip:8.68,trailZ:2.34
  },
  raven:{
    code:'X-09',name:'逆翎',role:'特技型',design:'前掠翼 · 外倾双尾',color:'#c3a4ff',
    note:'反向滚转最快，短促拉杆能抢到射角。连续重拉会失去优势，记得松杆再反打。',
    top:328,power:1.08,thrust:1.03,drain:26,charge:9.6,yaw:1.01,pitch:1.25,roll:1.52,response:1.17,grip:1.08,drag:1.52,low:-4,voice:1.19,
    distance:1.035,tip:7.43,trailZ:-1.55
  }
}
export type Airframe=keyof typeof fleet
export const jetIds=Object.keys(fleet) as Airframe[]
export const jetName=(id:Airframe)=>fleet[id].code+' '+fleet[id].name
export const rollTicks=(id:Airframe)=>Math.round(50/fleet[id].roll)
export const response=(id:Airframe,speed:number,mouse:boolean)=>
  ((mouse?.142:.12)-.035*Math.max(0,Math.min(1,(speed-115)/194)))*fleet[id].response
