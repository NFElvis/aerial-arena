import type {Action,Observation} from './core.ts'
import {aimRequest} from './aero.ts'
import {specials} from './payload.ts'

// Only these errors are attributable to submitted code. Host errors (including
// inability to initialise the VM) are handled separately by the referee.
export class PilotError extends Error{
  kind:'program'|'action'
  constructor(kind:'program'|'action',message:string){
    super(message)
    this.kind=kind
  }
}
const axes=['right','up','thrust','roll','bankKey','rudder']
const switches=['bodyAxes','boost','flaps','fire','manual','level','lowAssist','missile','flare','reload','pod']
const cap=(x:number)=>Math.max(-1,Math.min(1,x))
function invalid(message:string):never{throw new PilotError('action',message)}
function read(out:Record<string,unknown>,strict:boolean,recorded:boolean):Action{
  if(!out||typeof out!=='object'||Array.isArray(out))invalid('pilot 应返回一个操作对象')
  const clean:Record<string,number|boolean|string>={}
  for(const [k,x] of Object.entries(out)){
    if(axes.includes(k)||recorded&&(k==='cursorX'||k==='cursorY')){
      if(typeof x!=='number'||!Number.isFinite(x)||recorded&&Math.abs(x)>1)invalid(k+' 的类型或范围不正确')
      clean[k]=strict?cap(x):x
    }else if(switches.includes(k)){
      if(typeof x!=='boolean')invalid(k+' 的类型不正确')
      clean[k]=x
    }else if(k==='select'){
      if(strict&&!recorded&&x===null)continue
      const card=specials.find(m=>m===x)
      if(!card)invalid('select 必须是有效的挂载编号')
      clean.select=card
    }else if(strict&&(recorded||k!=='pointer'))invalid('未知的操作字段 '+k.slice(0,40))
  }
  return clean as Action
}

export function decodeAction(raw:string,view:Observation,contest:boolean){
  if(!raw||raw.length>1024||!raw.startsWith('{'))invalid('pilot 应返回一个操作对象（最多 1024 个字符）')
  let out
  try{out=JSON.parse(raw)}catch{invalid('操作对象无法解析')}
  const command=read(out,contest,false)
  if(Object.hasOwn(out,'pointer')&&!(contest&&out.pointer===null)){
    const p=out.pointer
    if(!p||!Number.isFinite(p.right)||!Number.isFinite(p.up))invalid('pointer 需要有限的 right 和 up')
    if(command.manual||command.bodyAxes)invalid('pointer 不能与手动轴同时使用')
    if(view.self.realistic)Object.assign(command,aimRequest(view.self,cap(p.right),cap(p.up),true))
  }
  return command
}
export function recordedAction(input:Record<string,unknown>){
  const a=read(input,true,true)
  if((a.cursorX===undefined)!==(a.cursorY===undefined)||a.cursorX!==undefined&&(a.manual||a.bodyAxes))
    invalid('录像指向操作无效')
  return a
}
