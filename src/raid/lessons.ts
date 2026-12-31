import type {RaidEvent} from './types.ts'

// The reel number and the event tick are editorial marks only. The build
// replays the whole tape and verifies the real event, target and takeover seat.
export const lessons={
  surge:{reel:8,at:313,seat:1,type:'maneuver',detail:'斜掠突进',title:'突进',tip:'看蓝白尾焰，留一轮火力给它的出口。'},
  hook:{reel:8,at:1951,seat:2,type:'maneuver',detail:'矢量回锋',title:'回锋',tip:'机头先转，航迹还在往前。横切炮线，等它回正。'},
  talon:{reel:8,at:2021,seat:2,type:'warning',detail:'鹞击预转',title:'鹞击',tip:'橙弧指向来敌。直飞就横切，已在急转就别急着拉平。'},
  cobra:{reel:6,at:9343,seat:1,type:'maneuver',detail:'眼镜蛇反咬',title:'反咬',tip:'别从他机腹下冲过去。减小速度差，向侧上方错开。'},
  shoulder:{reel:8,at:840,seat:1,type:'launch',detail:'越肩霜刃',title:'越肩',tip:'看导弹出舱后掉头。拉开角度，等它逼近再放诱饵。'},
  salvo:{reel:1,at:2484,seat:2,type:'launch',detail:'赤潮齐射',title:'赤潮',tip:'开舱就横切，点火后再判断是否需要诱饵。'},
  pass:{reel:0,at:4214,seat:1,type:'launch',detail:'贯星电磁炮',title:'贯星',tip:'瞄点固定后立刻拉离。躲过第一发，转回来打散热口。'}
} as const
export type LessonKind=keyof typeof lessons
export type Lesson=typeof lessons[LessonKind]
export function matchesLesson(e:RaidEvent,l:Lesson){
  return e.tick===l.at&&e.actor===0&&e.target===l.seat&&e.type===l.type&&e.detail===l.detail
}
export function lessonStart(k:LessonKind){
  return lessons[k].at-({surge:133,hook:109,talon:123,cobra:152,shoulder:159,salvo:191,pass:183})[k]
}
// The film starts early to establish the geometry. Taking the controls
// instead branches at the actual start of the move or warning. Earlier
// input would change the attacker's choice and erase the exercise.
export function lessonControl(k:LessonKind,events:readonly RaidEvent[]){
  const l=lessons[k]
  if(l.type!=='launch')return l.at
  const weapon=k==='pass'?'lance':k==='shoulder'?'frost':'salvo'
  const e=events.find(e=>e.type==='warning'&&e.actor===0&&e.target===l.seat&&e.weapon===weapon&&e.tick+(e.value??0)===l.at)
  if(!e)throw Error('试炼缺少起手预警 '+l.detail)
  return e.tick
}
export function lessonEnd(k:LessonKind){
  return lessons[k].at+({surge:151,hook:265,talon:168,cobra:210,shoulder:148,salvo:301,pass:165})[k]
}
