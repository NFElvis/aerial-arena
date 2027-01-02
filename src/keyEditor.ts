import {practice15,flight131} from './missionHost.ts'
import {actions,bindingFor,defaults,groups,ids,isPower,keyName,rebind,type Binding,type Keymap} from './bindings.ts'
import {padFlareChord} from './gamepad.ts'

const byId=(id:string)=>document.getElementById(id)!
const button=(id:string)=>byId(id) as HTMLButtonElement
const padBindings=[
  ['转向 / 专家滚转','左摇杆 ↔'],['俯冲 / 拉起','左摇杆 ↕'],
  ['偏航微调机头','LB / RB'],['按住回正，松开继续专家操控','LB + RB'],
  ['减速 / 加速','LT / RT'],['推满后加力','深按 RT'],
  ['主武器','按住 A'],['发射导弹','B'],
  ['收放机动襟翼','↓'],['主武器装填','↑'],
  ['切换挂载组','X 或 →'],['双岚联动开关','←'],
  ['目标提示','短按 Y'],['目标视角','长按 Y'],
  ['释放诱饵',padFlareChord],['暂停 / 继续','Start']
]

export function keyEditor(onApply:(map:Keymap)=>void,back:()=>void){
  let draft:Keymap,tab=0
  let capture:Binding|undefined,proposal:Keymap|undefined
  const tabs=byId('bindGroups'),list=byId('bindList'),note=byId('bindStatus')
  const swap=button('swapKeys'),cancel=button('cancelBind')
  const chord=byId('bindChord'),held=new Map<string,Binding>()
  function chordLabel(){
    const sample=[draft.targetView,draft.pull,draft.bankRight].map(keyName).join(' + ')
    const names=[...held].map(([code,id])=>keyName(code)+' '+actions[id][0])
    chord.textContent=names.length?'收到 '+names.length+' 键　'+names.join('  /  '):'组合测试　同时按 '+sample+'，检查是否收到三个键'
  }
  const tip='选择一项，再按新键。Esc 取消录入，保存后生效。'

  function render(message=tip){
    const pad=tab===groups.length
    held.clear();chord.hidden=pad||!!capture||!!proposal
    chordLabel()
    note.textContent=pad?'标准手柄键位固定。单挑时短按 Y 只提示，长按约 0.22 秒观察可见对手。':message
    note.classList.toggle('listening',!!capture||!!proposal)
    swap.hidden=!proposal
    cancel.hidden=!proposal&&!capture
    button('saveKeys').hidden=button('resetKeys').hidden=pad
    button('saveKeys').disabled=!!proposal||!!capture
    for(const [i,b] of Array.from(tabs.children).entries())b.setAttribute('aria-pressed',String(i===tab))
    list.replaceChildren()
    if(pad){
      byId('bindHelp').textContent='菜单用左摇杆或十字键移动，A 确认，B 返回，LB / RB 翻页。驾驶前请选择手柄普通或手柄专家。'
      for(const [name,key] of padBindings){
        const row=document.createElement('div'),value=document.createElement('kbd')
        // The pad can scroll through the guide without adding keyboard stops.
        row.tabIndex=-1
        value.textContent=key
        row.append(name,value)
        list.append(row)
      }
      return
    }
    for(const id of ids){
      const [title,base,group]=actions[id]
      const name=flight131&&id==='targetView'?'换目标 / 长按跟随':title
      if(group!==tab)continue
      const b=document.createElement('button')
      const caption=document.createElement('span'),key=document.createElement('kbd')
      b.dataset.action=id
      b.setAttribute('aria-pressed',String(capture===id))
      b.classList.toggle('custom',draft[id]!==base)
      b.title='默认按键 '+keyName(base)
      caption.textContent=name
      key.textContent=capture===id?'请按键…':keyName(draft[id])
      b.setAttribute('aria-label',name+' '+key.textContent)
      b.append(caption,key)
      b.onclick=()=>{
        capture=id;proposal=undefined
        const devices=isPower(id)?'按下键盘键、点击鼠标或滚动滚轮':group<2&&id!=='lock'?'按键或点击鼠标键':'按下键盘按键'
        render('「'+name+'」'+devices+'，Esc 取消')
        list.querySelector<HTMLButtonElement>('[data-action='+id+']')?.focus({preventScroll:true})
      }
      list.append(b)
    }
    byId('bindHelp').textContent=[
      '拉起朝座舱顶，俯冲朝机腹。想反转俯仰，点「拉起」后按当前俯冲键，选择交换。',
      '可绑定左键、中键、右键或鼠标侧键。锁定鼠标需要键盘按键。',
      '通用功能在驾驶和观战中均可用。Esc 始终可暂停和释放鼠标。',
      '观战与驾驶允许使用相同键位。回放中可以逐帧查看。'
    ][tab]
  }
  function clear(){capture=undefined;proposal=undefined}
  function abort(){clear();render()}
  function accept(code:string){
    if(!capture)return
    const id=capture
    const result=rebind(draft,id,code)
    if(!result.map){render(result.error);return}
    clear()
    if(result.swap){
      proposal=result.map
      render(keyName(code)+' 已用于「'+actions[result.swap][0]+'」，与「'+actions[id][0]+'」交换？')
      return
    }
    draft=result.map
    render('「'+actions[id][0]+'」已设为 '+keyName(draft[id])+'，保存后生效')
    list.querySelector<HTMLButtonElement>('[data-action='+id+']')?.focus({preventScroll:true})
  }
  for(const [i,title] of [...groups,'手柄'].entries()){
    const b=document.createElement('button')
    b.textContent=title
    b.onclick=()=>{tab=i;abort()}
    tabs.append(b)
  }
  swap.onclick=()=>{
    if(!proposal)return
    draft=proposal;clear();render('已交换两个键位，保存后生效')
  }
  cancel.onclick=abort
  button('resetKeys').onclick=()=>{draft=defaults();clear();render('所有分组已恢复默认，保存后生效')}
  button('saveKeys').onclick=()=>onApply(draft)
  button('backKeys').onclick=back
  const area=byId('bindings')
  window.addEventListener('keyup',e=>{
    // Leave the last full combination on screen until the next press.
    held.delete(e.code)
  })
  window.addEventListener('blur',()=>held.clear())
  area.addEventListener('contextmenu',e=>e.preventDefault())
  area.addEventListener('auxclick',e=>e.preventDefault())
  area.addEventListener('pointerdown',e=>{
    if(!capture||e.pointerType!=='mouse')return
    const button=(e.target as Element).closest('button')
    if(button&&button.dataset.action!==capture)return
    e.preventDefault()
    accept('Mouse'+e.button)
  })
  area.addEventListener('wheel',e=>{
    if(!capture||!e.deltaY)return
    e.preventDefault()
    accept(e.deltaY<0?'WheelUp':'WheelDown')
  },{passive:false})
  return {
    open(map:Keymap,pad=false){
      draft={...map};tab=pad?groups.length:0;abort()
    },
    key(e:KeyboardEvent){
      if(tab===groups.length)return false
      if(!capture&&!proposal){
        const id=bindingFor(draft,e.code,false)
        if(!id||e.altKey||e.ctrlKey||e.metaKey||e.code==='Enter'||e.code==='Space')return false
        held.set(e.code,id);chordLabel()
        return true
      }
      if(e.code==='Escape'){abort();return true}
      if(!capture)return false
      if(!e.repeat)accept(e.code)
      return true
    }
  }
}

export function updateGuide(map:Keymap,k:Keymap){
  const guide=byId('guideKeys')
  guide.replaceChildren()
  for(const el of document.querySelectorAll<HTMLElement>('[data-bind]'))el.textContent=k[el.dataset.bind as Binding]
  const custom=ids.filter(id=>map[id]!==actions[id][1]).length
  byId('keySummary').textContent=custom?'自定义 · '+custom+' 项':'默认键位'
  byId('lockMouse').querySelector('kbd')!.textContent=k.lock
  byId('lockMouse').setAttribute('aria-keyshortcuts',k.lock)
  byId('mapBtn').title='双机全局视图 / 返回 ('+k.map+')'
  byId('hideUI').title='隐藏界面 ('+k.hide+') · 再按一次或点画面恢复'
  byId('hideUI').setAttribute('aria-keyshortcuts',k.hide)
  byId('full').title='全屏 ('+k.full+')'
  byId('previewKit').title=practice15?'观看这套配置的对战':'直接观看这套配置的对战，随时按 '+k.take+' 接管'
  for(const el of document.querySelectorAll<HTMLElement>('.sound'))el.title='切换声音 ('+k.audio+')'
  const items=[
    ['俯冲 / 拉起',k.dive+' / '+k.pull],['左右滚转',k.bankLeft+' / '+k.bankRight],
    ['偏航微调机头',k.yawLeft+' / '+k.yawRight],
    ['增加 / 减少油门',k.powerUp+' / '+k.powerDown],['推满加力 / 回正',k.boost+' / '+k.level],
    ['收放机动襟翼',k.flaps],['鼠标操纵回中',k.centerAim],
    ['主武器 / 装填',k.fire+' / '+k.reload],['锁定后发射导弹',k.missile],
    ['换组 / 双岚联动',k.cycleStore+' / '+k.swapPod],
    ['放大',k.zoom],['释放诱饵',k.flare],
    [flight131?'换目标 / 长按跟随':'目标视角',k.targetView],
    ['环视 / 切镜头',k.look+' / '+k.camera],['座舱 / 追尾',k.cockpit],
    ['专家操控 / 锁鼠',k.expert+' / '+k.lock],['暂停菜单','Esc / '+k.pause],
    ['拍照',k.photo],['全屏 / 隐藏界面',k.full+' / '+k.hide],
    ['切换声音',k.audio],['回看 10 秒',k.recent],
    practice15?['观战换机',k.focus]:['观战换机 / 接管',k.focus+' / '+k.take],['视角选单 / 双机全局',k.watchCamera+' / '+k.map],
    ['回放播放 / 暂停',k.play],['回放逐帧',k.back+' / '+k.next]
  ]
  for(const [title,value] of items){
    const row=document.createElement('div'),keys=document.createElement('span')
    keys.textContent=value
    row.append(title,keys);guide.append(row)
  }
}
