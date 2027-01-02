declare const PRACTICE15_EDITION:boolean
const noTake=typeof PRACTICE15_EDITION!=='undefined'&&PRACTICE15_EDITION
declare const R14_EDITION:boolean
const teams14=typeof R14_EDITION!=='undefined'&&R14_EDITION
export const groups=['飞行操控','战斗与视角','通用功能','观战与回放'] as const
// Each binding has a single physical input. The flight and spectator seats
// can share inputs. Group 2 is active in both and must be unique in each.
export const actions={
  dive:['俯冲','KeyW',0],pull:['拉起','KeyS',0],
  bankLeft:['左滚转','KeyA',0],bankRight:['右滚转','KeyD',0],
  yawLeft:['左偏航','KeyQ',0],yawRight:['右偏航','KeyE',0],
  powerUp:['增加油门','WheelUp',0],powerDown:['减少油门','WheelDown',0],
  boost:['加力','ShiftLeft',0],level:['回正','KeyZ',0],
  flaps:['收放机动襟翼','KeyF',0],expert:['切换专家操控','KeyX',0],
  centerAim:['鼠标操纵回中','Mouse1',0],
  fire:['主武器','Mouse0',1],zoom:['放大','Mouse2',1],
  missile:['发射导弹','Space',1],flare:['释放诱饵','KeyG',1],
  cycleStore:['切换挂载','Tab',1],swapPod:['双岚联动开关',teams14?'KeyO':'Digit4',1],
  reload:['装填主武器','KeyR',1],
  look:['自由观察','KeyC',1],camera:['切换驾驶镜头','KeyV',1],
  targetView:['目标视角','KeyT',1],lock:['锁定鼠标','KeyL',1],
  cockpit:['座舱 / 追尾','Digit1',2],map:['双机全局视图','Digit2',3],
  rear:['看向机身','',2],recent:['回看 10 秒','KeyJ',2],
  hide:['隐藏界面','KeyH',2],photo:['拍摄画面','KeyK',2],
  audio:['切换声音','KeyM',2],full:['全屏','KeyN',2],
  pause:['暂停菜单','KeyP',2],
  play:['播放 / 暂停','Space',3],focus:['切换观察对象','Tab',3],
  watchCamera:['选择观战视角','KeyC',3],take:['接管战机','KeyT',3],
  back:['上一帧','ArrowLeft',3],next:['下一帧','ArrowRight',3]
} as const

export type Binding=keyof typeof actions
export type Keymap=Record<Binding,string>
export const ids=(Object.keys(actions) as Binding[]).filter(id=>!noTake||id!=='take')
export const defaults=()=>Object.fromEntries(ids.map(id=>[id,actions[id][1]])) as Keymap
const names:Record<string,string>={
  '':'未绑定',
  Mouse0:'左键',Mouse1:'中键',Mouse2:'右键',Mouse3:'侧键 1',Mouse4:'侧键 2',
  WheelUp:'滚轮↑',WheelDown:'滚轮↓',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',
  Space:'空格',ShiftLeft:'Shift',ControlLeft:'Ctrl',Tab:'Tab',Enter:'回车',
  Minus:'−',Equal:'=',BracketLeft:'[',BracketRight:']',Backslash:'\\',Semicolon:'分号',Quote:"'",
  Backquote:'`',Comma:',',Period:'.',Slash:'/',Home:'Home',End:'End',PageUp:'PgUp',PageDown:'PgDn',
  Delete:'Delete',Insert:'Insert',NumpadAdd:'数字 +',NumpadSubtract:'数字 −',NumpadMultiply:'数字 ×',
  NumpadDivide:'数字 ÷',NumpadDecimal:'数字 .',NumpadEnter:'数字回车'
}
export const normalCode=(code:string)=>code==='ShiftRight'?'ShiftLeft':code==='ControlRight'?'ControlLeft':code
export const keyName=(code:string)=>names[code]??code.replace(/^(Key|Digit)/,'').replace(/^Numpad/,'数字 ')
export const legends=(map:Keymap)=>Object.fromEntries(ids.map(id=>[id,keyName(map[id])])) as Keymap
export const isPower=(id:Binding)=>id==='powerUp'||id==='powerDown'
export function accepts(id:Binding,code:string){
  if(code==='')return id==='rear'
  if(!Object.hasOwn(names,code)&&!/^(Key[A-Z]|Digit[0-9]|Numpad[0-9])$/.test(code))return false
  if(code.startsWith('Wheel'))return isPower(id)
  if(code.startsWith('Mouse'))return actions[id][2]<2&&id!=='lock'
  return true
}
export function bindingFor(keys:Keymap,code:string,watch:boolean){
  const key=normalCode(code)
  if(!key)return
  return ids.find(id=>keys[id]===key&&(actions[id][2]===2||(actions[id][2]===3)===watch))
}
function conflict(map:Keymap,id:Binding){
  const scope=actions[id][2]
  return ids.find(other=>other!==id&&map[other]===map[id]&&
    (scope===2||actions[other][2]===2||(scope===3)===(actions[other][2]===3)))
}
const valid=(map:Keymap)=>ids.every(id=>typeof map[id]==='string'&&accepts(id,map[id])&&!conflict(map,id))
export const saveBindings=(map:Keymap)=>JSON.stringify({...map,layoutVersion:teams14?6:5})
export function fromSaved(raw:string):Keymap{
  const base=defaults()
  if(!raw)return base
  try{
    const data=JSON.parse(raw)
    for(const id of ids)if(Object.hasOwn(data,id))base[id]=data[id]
    // Free 4 for the support call. Preserve an existing O assignment
    // (including a custom pause key), moving only the old pod default.
    if(teams14&&(data.layoutVersion??0)<6&&(!Object.hasOwn(data,'swapPod')||base.swapPod==='Digit4')){
      for(const code of ['KeyO','KeyB','KeyY','BracketRight','BracketLeft','Digit6','Digit7','Digit8','Digit9']){
        base.swapPod=code
        if(!conflict(base,'swapPod'))break
      }
    }
    // Free the former pursuit binding without overwriting a custom R or
    // changing a player's deliberate B assignment in the new layout.
    if((data.layoutVersion??0)<5&&(!Object.hasOwn(data,'reload')||base.reload==='KeyB')){
      base.reload='KeyR'
      if(conflict(base,'reload'))base.reload='KeyB'
    }
    if(!Object.hasOwn(data,'flaps')){
      // Free the old default F only when a move won't displace an edit.
      // An existing F or N assignment must survive a layout upgrade.
      if(base.full==='KeyF'&&!ids.some(id=>id!=='full'&&base[id]==='KeyN'))base.full='KeyN'
      const freeKey=(id:Binding)=>{
        if(!conflict(base,id))return
        for(const key of 'FNUOIYABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'){
          base[id]=(key>='A'?'Key':'Digit')+key
          if(!conflict(base,id))return
        }
      }
      if(!Object.hasOwn(data,'full'))freeKey('full')
      freeKey('flaps')
    }
    if((data.layoutVersion??0)<3){
      // Upgrade defaults only. A previously customised T or V takes
      // precedence, even if it belongs to a different flight action.
      if(base.rear==='KeyV')base.rear=''
      for(const [id,old] of [['camera','Digit3'],['targetView','KeyY']] as const){
        if(Object.hasOwn(data,id)&&data[id]!==old)continue
        base[id]=actions[id][1]
        if(conflict(base,id))base[id]=old
        if(!conflict(base,id))continue
        for(const key of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'){
          base[id]=(key>='A'?'Key':'Digit')+key
          if(!conflict(base,id))break
        }
      }
    }
    // Migrate just the 0.7 W/S pair once. Keep all other user key choices.
    if(!data.layoutVersion&&data.pull==='KeyW'&&data.dive==='KeyS'){
      base.pull='KeyS';base.dive='KeyW'
    }
    for(const id of ['cycleStore','swapPod'] as const){
      if(!Object.hasOwn(data,id)&&conflict(base,id)){
        for(const k of '4567890123ABCDEFGHIJKLMNOPQRSTUVWXYZ'){
          base[id]=k>='A'?'Key'+k:'Digit'+k
          if(!conflict(base,id))break
        }
      }
    }
    // Keep a player's existing middle-button mapping intact on upgrade.
    if(!Object.hasOwn(data,'centerAim')&&conflict(base,'centerAim')){
      for(const key of 'BUIOPKGHFYNMABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'){
        base.centerAim=(key>='A'?'Key':'Digit')+key
        if(!conflict(base,'centerAim'))break
      }
    }
    if(valid(base))return base
  }catch{}
  return defaults()
}
export function rebind(map:Keymap,id:Binding,code:string):{map?:Keymap,swap?:Binding,error?:string}{
  code=normalCode(code)
  if(!accepts(id,code))return {error:code.startsWith('Wheel')?'滚轮只可绑定加减油门':
    code.startsWith('Mouse')?'请为这个操作选择键盘按键':'该键不可用，试试字母、数字或方向键'}
  const next={...map,[id]:code}
  const swap=conflict(next,id)
  if(swap)next[swap]=map[id]
  if(!valid(next))return {error:'按键已占用，无法直接交换。请先给「'+actions[swap!][0]+'」选择空闲按键'}
  return {map:next,swap}
}
