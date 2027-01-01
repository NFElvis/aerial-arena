import {fleet} from '../fleet.ts'
import {contactId,wingSlot} from './formation.ts'
import {formatRadioLine} from './coop.ts'
import {captain14,requestLife14} from './team14.ts'
import type {Raid} from './types.ts'

const words=['','一','二','三']
const training14=new Map([
  ['初训报到，紧跟在后','紧跟在后'],['导弹用尽，机炮支援','机炮支援'],
  ['高度过低，拉起！','拉起！'],['有导弹！我先躲了','有导弹！'],
  ['跟丢目标，正在搜寻','正在搜寻'],['靠太近了，让开点','靠太近了'],
  ['收到掩护，尽力跟上','尽力跟上'],['收到分进，略微侧偏','收到分进']
])
export function unit14(s:Raid,i:number){
  if(!s.network&&!i)return '余烬'
  const seat=words[wingSlot(s.config,i)]
  return s.network?(s.sides![i]?'蓝':'红')+seat:seat+'号'
}
const ally=(s:Raid,i:number,j:number)=>s.sides?s.sides[i]===s.sides[j]:(i>0)===(j>0)

// Rebuild rows from this frame, including after a seek or a change of side.
// Only a received radio packet speaks for another aircraft. Never infer a
// reply from the current formation order, a countdown or a target switch.
export function wingRows14(s:Raid,id:number,radio=true){
  const lead=captain14(s,id)
  const crew=s.p.map((_,j)=>j).filter(j=>ally(s,id,j))
  if(crew.length<=1)return []
  return crew.map(i=>{
    const a=s.p[i],alive=a.life>0,seat=wingSlot(s.config,i)
    const hot=alive&&s.projectiles.some(q=>q.kind==='chaser'&&q.target===i&&!q.passed)
    const box=alive&&radio?s.requests?.[i]:undefined
    const msg=alive&&radio?s.comms?.[i]:undefined
    const time=msg?.sentAt??msg?.tick??-Infinity
    const reply=msg&&s.tick>=time&&s.tick-time<120?formatRadioLine(msg):''
    const target=box&&s.tick>=box.tick&&s.tick-box.tick<requestLife14?
      s.p.findIndex((p,j)=>p.life>0&&!ally(s,id,j)&&contactId(s.config,j)===box.targetId):-1
    const help=!!box&&box.kind==='help'&&s.tick>=box.tick&&s.tick-box.tick<requestLife14
    const request=help?'求援':box?.kind==='focus'&&target>=0?'集火 '+unit14(s,target):''
    const name=(s.sides?.[i]===0?s.config.redRoster:s.config.roster)?.[seat-1]?.name
    const display=name&&!['玩家','初训僚机','内置标杆'].includes(name)?name:fleet[a.jet].name
    return {i,unit:unit14(s,i),name:display,own:i===id,leader:i===lead,successor:i===lead&&seat>1,
      health:Math.ceil(a.life),hot,request,help,reply}
  })
}

export function wingBox14(w:number,h:number){
  const compact=w<910||h<530
  const row=compact?15:26
  const width=compact?Math.min(203,Math.max(118,w-286)):Math.min(256,w*.241)
  return {x:compact?6:14,y:compact?1:11,width,row,compact}
}

export function drawWing14(c:CanvasRenderingContext2D,s:Raid,id:number,pilot:boolean,score:boolean,radio:boolean){
  const rows=wingRows14(s,id,radio)
  const {x,y,width:w,row,compact}=wingBox14(innerWidth,innerHeight)
  const ink=s.sides?.[id]===0?'#ffa089':'#9aeaff',gold='#ffdf92'
  c.save()
  c.textBaseline='middle';c.textAlign='left'
  let offset=0
  for(const t of rows){
    if(!score&&!t.request&&!t.reply)continue
    const top=y+row*offset++,cy=top+(row-1)/2
    const signal=t.request&&!t.help?'请'+t.request:t.request||t.reply
    const alert=t.hot||t.help,lit=signal||t.own
    const color=alert?'#ff927c':t.request?gold:t.reply?'#96ffdc':ink
    const active=t.health>0
    const height=row-(compact?0:2)
    c.fillStyle=alert?'#351c23d6':lit?'#091a2cce':'#0816279e'
    c.fillRect(x,top,w,height)
    c.fillStyle=active?color:'#79848f'
    c.fillRect(x,top,lit?3:1,height)
    const draw=(value:string,dx:number,space:number,fill:string,strong=false)=>{
      c.font=(strong?'700 ':'500 ')+(compact?11:12)+'px "Microsoft YaHei",system-ui'
      c.fillStyle=fill
      if(space>22&&c.measureText(value).width>space){
        while(value.length>1&&c.measureText(value+'…').width>space)value=value.slice(0,-1)
        value+='…'
      }
      c.fillText(value,x+dx,cy,space)
    }
    const short=w<170,role=t.successor?'新长机':t.leader?'长机':''
    const health=t.health?(t.hot?'!':'')+t.health+'%':'出局'
    const textAt=t.leader?(short?59:compact?87:103):t.own?(short?47:compact?55:62):compact?39:49
    const hp=short?26:compact?37:42
    draw(t.unit,compact?6:9,compact?23:27,active?ink:'#97a4b3',true)
    if(t.own&&!short){
      const start=compact?32:39,box=compact?13:16
      c.fillStyle=ink;c.fillRect(x+start,cy-box/2,box,box)
      draw(pilot?'我':'镜',start+(compact?1:2),box-2,'#071824',true)
    }
    if(role)draw(role,short?32:compact?49:60,short?24:compact?34:39,gold,true)
    const open=Math.max(20,w-textAt-hp-5)
    const message=signal||(t.hot?'来弹':t.name)
    // Keep one intact clause for the longer built-in training calls.
    // Do not change the meaning of a pilot's arbitrary radio message.
    const brief=signal&&message.length*(compact?11:12)>open?training14.get(message)??message:message
    if(active)draw(brief,textAt,open,signal?color:'#dbe9f3',!!signal)
    draw(health,w-hp,hp-3,!active?'#9eaab8':alert||t.health<28?'#ff927c':ink,true)
    if(!compact&&active){
      c.fillStyle='#57708470';c.fillRect(x+4,top+height-2,w-4,2)
      c.fillStyle=color;c.fillRect(x+4,top+height-2,(w-4)*t.health/100,2)
    }
  }
  c.restore()
}
