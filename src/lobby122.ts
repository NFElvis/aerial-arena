import {unifiedBattle,flight131,teams14,practice15,diversity15,balance15,wargame15,review141} from './missionHost.ts'
// The original hangar remains the front door. Existing buttons keep their
// keyboard focus handlers, map selection, cup identification and audio deck.
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
function option(id:string,name:string,detail:string,icon:string){
  const b=document.createElement('button')
  b.id=id;b.dataset.detail=detail
  b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24">'+icon+'</svg><span>'+name+'</span>'
  return b
}
export function updateLobby(touch:boolean){
  document.body.classList.add('arena122')
  el('gameVersion').replaceChildren(el('flightEdition'))
  el('gameVersion').title=practice15?'苍穹竞技场 · R15C.1 实战练习':diversity15?'苍穹竞技场 · R15C 战术分化':balance15?'苍穹竞技场 · R15B 双机战术':wargame15?'苍穹竞技场 · R15 空战兵棋':review141?'苍穹竞技场 · R14.1 战术复盘':teams14?'苍穹竞技场 · R14 并肩作战':flight131?'苍穹竞技场 · R13.1':unifiedBattle?'苍穹竞技场 · R13 全域空战':'苍穹竞技场 · R12.2'
  el('flightEdition').removeAttribute('title')
  const title=(id:string,name:string,description:string)=>{
    const b=el(id)
    b.querySelector('span')!.textContent=name;b.dataset.detail=description
  }
  title('duelBtn','单机对战','训练对手　 /　 飞行员挑战')
  title('freeBtn','飞行训练','自由飞行　 /　 机动试飞　 /　 靶场')
  title('skyCupBtn','苍穹杯挑战','第一届苍穹杯　 /　 十名参赛选手')
  title('fleetBtn','战机整备','机型　 /　 武器　 /　 涂装')
  el('homeDetail').textContent=el('duelBtn').dataset.detail!
  const team=option('teamBtn','编队对战','自由编队　 /　 双方各 1–3 架','<path d="m12 2 4 9-4-2-4 2zM5 10l4 10-4-2-4 2zm14 0 4 10-4-2-4 2z"/>')
  const boss=option('emberBtn','王牌战','最后一课　 /　 余烬','<path d="M3 5l5 2 4-4 4 4 5-2-2 11-7 5-7-5z"/><path d="m7 10 5 4 5-4m-5-3v7"/>')
  if(unifiedBattle){
    title('duelBtn','自由对战','单挑与编队　 /　 六大战区　 /　 飞行员挑战')
    el('homeDetail').textContent=el('duelBtn').dataset.detail!
    boss.querySelector('span')!.textContent='王牌挑战'
    el('aceHint').closest('p')!.hidden=true
    el('aceRegular').firstChild!.textContent='常驻飞行员 '
    el('aceCompetitive').textContent='特邀飞行员'
    el('watchLive').textContent='表演赛'
    el('watchLive').title='历届程序 · 双机表演赛'
    if(!practice15)el('watchModes').insertAdjacentHTML('afterbegin','<button id="archive13">战斗录像</button>')
  }
  el('duelBtn').after(...(unifiedBattle?[]:[team]),boss,el('freeBtn'),el('fleetBtn'),el('skyCupBtn'),el('watchBtn'))
  el('mapSelectBtn').hidden=true
  el('confirmMenu').hidden=true
  el('fleetPick').hidden=true
  const firstJet=document.createElement('span')
  firstJet.id='missionLeader'
  firstJet.append(el('homeJet'))
  el('fleetPick').before(firstJet)
  const map=el('footerKit')
  map.title='选择地图';map.setAttribute('aria-label','选择地图')
  map.insertAdjacentHTML('beforeend','<span class="mapSwitch">切换地图　›</span>')
  el('aceTitle').textContent='飞行员挑战'
  el('acesBtn').querySelector('b')!.textContent='飞行员挑战'
  el('acesBtn').setAttribute('aria-label','飞行员挑战')
  el('windowStart').textContent='窗口模式　·　鼠标未锁定'
  el('panel').insertAdjacentHTML('beforeend','<section hidden id="practice122"><h2>飞行训练</h2><div id="missionKit"></div>'+
    '<div class="launch122"><button id="soloFree">自由飞行<small id="freeArea"></small></button>'+
    '<button id="highFree">机动试飞<small>云岬 · 1,500 米 · 810 km/h</small></button>'+
    '<button id="trailFree">尾追靶场<small>云岬 · 机炮</small></button>'+
    '<button id="crossFree">交叉靶场<small>云岬 · 导弹</small></button></div>'+
    '<div class="flex"><button id="practiceKit">战机整备</button><button id="practiceMap">选择地图</button></div></section>')
  el('sens').closest('p')!.insertAdjacentHTML('afterend','<p class="row">自由观察灵敏度<input type="range" min=".4" max="2" value="1" step=".05" id="lookGain" aria-label="自由观察灵敏度"></p>')
  for(const key of ['sens','lookGain']){
    const bar=el<HTMLInputElement>(key);bar.min='.4';bar.step='.05'
    const meter=document.createElement('output')
    meter.className='sensRead';bar.after(meter)
    const refresh=()=>meter.textContent=Math.round(+bar.value*100)+'%'
    bar.addEventListener('input',refresh);refresh()
  }
  for(const [key,note] of Object.entries({
    maneuverLook:'开启后，手动俯仰和偏航时鼠标只移动视角。',rawMouse:'绕过系统加速，下次锁定时生效。',
    lowAssist:'近地自动拉起。场地边界返航独立生效。',toggleView:'开关式目标跟踪。',springStick:'松手后虚拟操纵杆回中。'
  })){
    const msg=el(key).closest('.row')?.querySelector('small')
    if(msg)msg.textContent=note
  }
  el('help').querySelectorAll('details').forEach(d=>{
    if(d.querySelector('summary')?.textContent?.includes('飞行提示')){
      d.innerHTML='<summary>飞行模式</summary><p>白圈标记目标方向，尖角指向机头。机动时飞机按实际速度和姿态转向。</p><p>编队与王牌战使用云岬战区、独立驾驶程序与战斗录像。苍穹杯使用首届规则。</p>'
    }
  })
  if(flight131){
    el('toggleView').closest<HTMLElement>('.row')!.hidden=true
    const bind=el('help').querySelector('[data-bind="targetView"]')
    if(bind?.previousSibling&&bind.nextSibling){
      bind.previousSibling.textContent='短按 '
      bind.nextSibling.textContent=bind.nextSibling.textContent!.replace(/^.*?按 $/,' 更换目标，长按开关镜头跟随。按 ')
    }
  }
  if(unifiedBattle){
    for(const item of el('help').querySelectorAll('details p'))if(item.textContent?.includes('编队与王牌战使用云岬'))item.textContent='自由对战支持六个战区。王牌挑战设在云岬群岛。苍穹杯采用首届规则。'
  }
  el('mouseGuide').querySelector('p')!.textContent='白圈指向目标航向。尖角指向机头，橙色代表后半球。'
  for(const [i,b] of el('controlMode').querySelectorAll('label small').entries()){
    b.textContent=[touch?'触控转向和俯仰':'白圈指向 · 自动协调舵面',touch?'触控滚转和俯仰':'鼠标直控滚转和俯仰','摇杆指向 · 自动协调舵面','摇杆直控滚转和俯仰'][i]
  }
  el('controlMode').querySelector('i')?.remove()
  el('touchGuide').querySelectorAll(':scope > p').forEach(node=>node.remove())
  const heading=el('difficulty').querySelector('h2')
  if(heading&&heading.textContent==='开始对战')heading.textContent='单机对战'
  el('help').querySelector('.done')!.textContent='关闭'
  for(const id of ['touchGuide','help'])for(const p of el(id).querySelectorAll(':scope > p')){
    if(!p.querySelector('[id],a,button')&&p.textContent!.length>32)p.remove()
  }
  const log=document.createElement('button')
  log.id='trace121';log.hidden=true;log.textContent=flight131?'导出鼠标飞控记录':'导出白圈记录'
  const quit=document.querySelector('#paused .quit')!
  if(flight131){
    log.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>')
    quit.before(log)
  }else quit.after(log)
}
