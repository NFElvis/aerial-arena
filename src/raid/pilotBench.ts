import {pilotPicker,preset,practiceCommand,practiceKit,withTeam} from './pilots13.ts'
import {isOpponent,type Opponent} from '../challengers.ts'
import type {Kit} from '../catalog.ts'
import {diversity15,balance15,wargame15,review141,teams14,unifiedBattle,missions,flightLayer} from '../missionHost.ts'
import {validatePilotSource,openBrowserPilot,sandboxSupported,type SandboxPilot} from 'arena:raid-sandbox'
import {benchIndex,worldIndex} from './formation.ts'
import {recommendation141,training141,type Weapons141} from './armament141.ts'
import {guns,missiles} from '../e8/weapons.ts'
import {BRAIN} from '../contestRules.ts'
import {buildAiPromptTemplate} from './coop.ts'
import {flightGuide} from './flightGuide.ts'
import {rookiePilot} from './rookiePilot.ts'
import {senseRaid} from './sim.ts'
import type {Raid,RaidConfig,RaidInput} from './types.ts'

declare const R10_SAMPLE_PILOT:string
declare const R15_LANCE:string
declare const R15C_PASS:string
declare const R15B_HOOK:string,R15B_RIDGE:string
function teamPilot(id?:string){
  if(diversity15&&id==='pass15c')return R15C_PASS
  if(balance15&&id==='hook15b')return R15B_HOOK
  if(balance15&&id==='ridge15b')return R15B_RIDGE
  if(wargame15&&id==='brace15')return R15_LANCE.replace("const tactic='press'","const tactic='brace'")
  if(wargame15&&id==='press15')return R15_LANCE
}

export type DriverMode='preset'|'rookie'|'benchmark'|'custom'
export type CustomScript={id:string,name:string,source:string,updatedAt:number}
export type SeatAssignment={mode:DriverMode,scriptId?:string}
export type RuntimeErrorRecord={seat:number,name:string,tick:number,message:string}

type SavedBench={scripts:CustomScript[],seats:SeatAssignment[]}

declare const R12_EDITION:boolean
declare const R11_EDITION:boolean
const modern=typeof R11_EDITION!=='undefined'&&R11_EDITION
const STORAGE_KEY=modern?'aa1.raid.pilots.v2':'aa1.raid.pilots.v1'
const DEFAULT_SKELETON=`// R10 自定义僚机最小模板，可按「复制给 AI 的指南」让大模型帮你重写
function pilot(v) {
  const a = v.self, b = v.other, r = v.target
  const low = Math.min(v.clearance, a.y - v.terrainAhead) < 225 || v.obstacleAhead
  const flare = v.incomingTime !== null && v.incomingTime < 0.65
  if (low) return { up: 1, thrust: 1, flare, radio: { intent: 'evade', tag: '低空拉起' } }
  if (v.incomingTime !== null && v.incomingTime < 1.35) {
    return { right: a.bank > 0 ? -1 : 1, up: 0.38 - a.pitch, thrust: 1, flare, radio: { intent: 'evade', tag: '闪避来弹中' } }
  }
  if (!v.visible) {
    if (v.allySight) {
      const s = v.allySight, dx = s.x - a.x, dy = s.y - a.y, dz = s.z - a.z
      const yaw = Math.atan2(Math.sin(a.yaw - Math.atan2(-dx, -dz)), Math.cos(a.yaw - Math.atan2(-dx, -dz)))
      const up = Math.atan2(dy, Math.hypot(dx, dz)) - a.pitch
      return { pointer: { right: yaw * 1.4, up: up * 1.4 }, thrust: 0.85, radio: { intent: 'flank', tag: '数据链包抄' } }
    }
    return { right: v.lastSeen ? r.right : 0.35, up: 0.08 - a.pitch, thrust: 0.7, radio: { intent: 'regroup', tag: '索敌中' } }
  }
  const lead = a.gun === 'laser' ? 0 : r.range / 1500
  const dx = b.x - a.x + b.vx * lead, dy = b.y - a.y + b.vy * lead, dz = b.z - a.z + b.vz * lead
  const yaw = Math.atan2(Math.sin(a.yaw - Math.atan2(-dx, -dz)), Math.cos(a.yaw - Math.atan2(-dx, -dz)))
  const up = Math.atan2(dy, Math.hypot(dx, dz)) - a.pitch
  return {
    pointer: { right: yaw * 1.5, up: up * 1.5 },
    thrust: 0.8,
    boost: r.range > 1200 && a.boost > 25,
    fire: r.range < 1050 && Math.hypot(yaw, up) < 0.08,
    missile: v.locked && r.range < 1900 && r.range > 180,
    flare,
    radio: v.boss && v.boss.ventTicks > 0 ? { intent: 'vent', focus: 'engine', tag: '散热窗口，补火！' } : { intent: 'engage', focus: 'boss', tag: '正在接敌' }
  }
}
`

const sampleSource=()=>typeof R10_SAMPLE_PILOT==='string'&&R10_SAMPLE_PILOT.trim()?R10_SAMPLE_PILOT:DEFAULT_SKELETON

function defaultBench():SavedBench{
  return {
    scripts:[{id:'sample-coop',name:teams14?'雁阵':modern?'通用编队':'我的 AI 僚机',source:modern?sampleSource():DEFAULT_SKELETON,updatedAt:Date.now()}],
    seats:[{mode:'benchmark'},{mode:'rookie'},{mode:'rookie'},{mode:'benchmark'},{mode:'benchmark'},{mode:'benchmark'}]
  }
}

function loadBench():SavedBench{
  try{
    const raw=JSON.parse(localStorage.getItem(STORAGE_KEY)??'null') as Partial<SavedBench>|null
    if(!raw||!Array.isArray(raw.scripts)||!Array.isArray(raw.seats))return defaultBench()
    const scripts=raw.scripts.filter(s=>s&&typeof s.id==='string'&&typeof s.name==='string'&&typeof s.source==='string')
    const base=defaultBench()
    const list=scripts.length?scripts:base.scripts
    const seats=[0,1,2,3,4,5].map(i=>{
      const x=raw.seats?.[i]
      if(!x||!['rookie','benchmark','custom'].includes(x.mode)&&!(unifiedBattle&&x.mode==='preset'&&preset(x.scriptId)))return base.seats[i]
      if(x.mode==='custom'&&!list.some(s=>s.id===x.scriptId))return base.seats[i]
      return {mode:x.mode,...(x.scriptId?{scriptId:x.scriptId}:{})}
    })
    return {scripts:list,seats}
  }catch{return defaultBench()}
}

async function copyText(str:string){
  try{
    if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(str);return true}
  }catch{}
  try{
    const ta=document.createElement('textarea')
    ta.value=str;ta.style.position='fixed';ta.style.opacity='0'
    flightLayer().append(ta);ta.select()
    const ok=document.execCommand('copy')
    ta.remove()
    return ok
  }catch{return false}
}

export class PilotBench{
  private data=loadBench()
  // A formal challenge is ephemeral. It must not overwrite the player's red roster.
  challenger?:Opponent
  equipSeats?:(seats:number[],weapons:Weapons141)=>boolean
  snapshot(){return structuredClone(this.data.seats)}
  restore(seats:SeatAssignment[]){
    if(!Array.isArray(seats)||seats.length!==6||seats.some(a=>!a||
      (a.mode==='custom'?!this.data.scripts.some(p=>p.id===a.scriptId):a.mode==='preset'?!preset(a.scriptId):!['rookie','benchmark'].includes(a.mode))))return false
    this.data.seats=structuredClone(seats)
    this.persist();return true
  }
  fit(i:number,k:Kit){
    const a=this.assignment(i)
    return a.mode==='preset'?practiceKit(k,a.scriptId):k
  }
  private vms=new Map<number,{vm:SandboxPilot,name:string}>()
  private cached=new Map<number,RaidInput|undefined>()
  private errors:RuntimeErrorRecord[]=[]
  private activeDialog=false

  get active(){return this.activeDialog}

  private persist(){
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(this.data));return true}catch{return false}
  }

  private scriptOf(id?:string){
    return this.data.scripts.find(s=>s.id===id)??this.data.scripts[0]
  }

  assignment(seatIndex:number):SeatAssignment{
    return this.data.seats[seatIndex]??{mode:seatIndex===0?'benchmark':'rookie'}
  }

  isRookie(seatIndex:number){
    return this.assignment(seatIndex).mode==='rookie'
  }

  hasCustom(seatIndex:number){
    return this.assignment(seatIndex).mode==='custom'
  }

  seatLabel(seatIndex:number){
    const a=this.assignment(seatIndex)
    if(a.mode==='preset')return preset(a.scriptId)!.name
    if(a.mode==='rookie')return '初训'
    if(a.mode==='benchmark')return '标杆'
    return '自编'
  }

  seatTitle(seatIndex:number,seatRole:string){
    const a=this.assignment(seatIndex)
    if(a.mode==='preset')return preset(a.scriptId)!.description
    const desc=a.mode==='rookie'?'初训僚机（基础飞行与掩护）':
      a.mode==='benchmark'?'内置标杆驾驶程序':'自定义 AI：'+(this.scriptOf(a.scriptId)?.name??'未命名')
    return seatRole+'驾驶程序 · '+desc+(!unifiedBattle&&seatIndex===0?'（驾驶出击时由你操控，观战时生效）':'')
  }

  rosterName(seatIndex:number,human:boolean){
    if(human&&seatIndex===0)return '玩家'
    const a=this.assignment(seatIndex)
    if(a.mode==='preset')return preset(a.scriptId)!.name
    if(a.mode==='rookie')return '初训僚机'
    if(a.mode==='benchmark')return '内置标杆'
    return this.scriptOf(a.scriptId)?.name??'AI 僚机'
  }

  runtimeErrors(){return this.errors.slice()}

  formatErrorsForAi(){
    if(!this.errors.length)return ''
    return '我在《苍穹竞技场》里运行你写的驾驶员脚本时报错了，请帮我修复并输出完整的新代码：\n'+
      this.errors.map(e=>`- 第 ${e.seat} 席（${e.name}）在第 ${e.tick} 步报错：${e.message}`).join('\n')
  }

  clearSession(){
    this.dispose()
    this.errors=[]
  }
  dispose(){
    for(const {vm} of this.vms.values())vm.dispose()
    this.vms.clear();this.cached.clear()
  }

  async prepare(config:RaidConfig,humanSeat:number):Promise<{ok:true}|{ok:false,seat:number,name:string,error:string}>{
    this.dispose();this.errors=[]
    if(!sandboxSupported)return {ok:true}
    for(let id=config.rivals?0:1;id<=config.team.length+(config.rivals?.length??1)-1;id++){
      const seatIndex=benchIndex(config,id)
      if(id===humanSeat)continue
      const a=this.assignment(seatIndex)
      const featured=id===0&&this.challenger?this.challenger:a.mode==='preset'&&isOpponent(a.scriptId)?a.scriptId:null
      const wing=teams14&&a.mode==='preset'&&a.scriptId==='wing14'&&!featured
      const lance=a.mode==='preset'&&!featured&&teamPilot(a.scriptId)
      if(a.mode!=='custom'&&!featured&&!wing&&!lance)continue
      const script=lance?{name:preset(a.scriptId)!.name,source:lance}:wing?{name:'雁阵',source:sampleSource()}:featured?{name:preset(featured)!.name,source:missions()!.opponent(featured).source}:this.scriptOf(a.scriptId)
      if(!script)continue
      try{
        const vm=await openBrowserPilot(script.source,config.seed,id,config.rules??'R10')
        this.vms.set(id,{vm,name:script.name})
      }catch(e){
        this.dispose()
        return {ok:false,seat:id,name:script.name,error:e instanceof Error?e.message:String(e)}
      }
    }
    return {ok:true}
  }

  stepOverrides(s:Raid,humanSeat:number,humanInput:RaidInput|undefined,onError?:(rec:RuntimeErrorRecord)=>void){
    const out:(RaidInput|undefined)[]=new Array(s.p.length)
    if(humanSeat>=0&&s.p[humanSeat]?.life>0)out[humanSeat]=humanInput
    const decision=s.tick%BRAIN===0
    for(let id=s.network?0:1;id<s.p.length;id++){
      if(id===humanSeat||s.p[id].life<=0)continue
      const seatIndex=benchIndex(s.config,id)
      const assign=this.assignment(seatIndex)
      if(decision){
        const entry=this.vms.get(id)
        if(entry){
          try{
            const v=senseRaid(s,id),cmd=entry.vm.tick(v)
            const adapt=assign.mode==='preset'&&assign.scriptId!=='wing14'&&!['pass15c','hook15b','ridge15b','brace15','press15'].includes(assign.scriptId??'')||id===0&&this.challenger
            this.cached.set(id,adapt?withTeam(v,cmd):cmd)
          }catch(e){
            const msg=e instanceof Error?e.message:String(e)
            entry.vm.dispose();this.vms.delete(id)
            const rec:RuntimeErrorRecord={seat:id,name:entry.name,tick:s.tick,message:msg}
            this.errors.push(rec)
            onError?.(rec)
            this.cached.set(id,rookiePilot(senseRaid(s,id),s.config.rules))
          }
        }else if(assign.mode==='preset'&&!isOpponent(assign.scriptId)){
          const v=senseRaid(s,id)
          this.cached.set(id,withTeam(v,practiceCommand(v,assign.scriptId!,s.config.limit)))
        }else if(assign.mode==='rookie'||this.errors.some(e=>e.seat===id)){
          this.cached.set(id,rookiePilot(senseRaid(s,id),s.config.rules))
        }else{
          this.cached.set(id,undefined)
        }
      }
      out[id]=this.cached.get(id)
    }
    return out
  }

  open(seatIndex:number,seatRole:string,currentConfig:RaidConfig,notice:(msg:string,ms?:number)=>void,onSave:()=>void,startEmpty=false){
    if(this.activeDialog)return
    this.activeDialog=true
    const dialog=document.createElement('dialog')
    dialog.id='pilotBench'
    const assign=this.assignment(seatIndex)
    // The editor is transactional. A cancelled draft must never change an
    // installed pilot, including any pilot shared by multiple seats.
    const draft=structuredClone(this.data)
    const offset=seatIndex<3?0:3
    const sideSize=offset?(currentConfig.rivals?.length??0):currentConfig.team.length
    const shared=(id:string)=>draft.seats.some((a,k)=>k!==seatIndex&&a.mode==='custom'&&a.scriptId===id)
    let draftMode:DriverMode=assign.mode
    let presetId=assign.mode==='preset'?assign.scriptId!:'armed'
    let picked=false
    const recommendation=()=>review141&&draftMode==='preset'&&
      (picked||assign.mode!=='preset'||assign.scriptId!==presetId||el<HTMLInputElement>('pbAll')?.checked)
      ?recommendation141(presetId,!!currentConfig.rivals):undefined
    let draftScriptId=assign.scriptId??draft.scripts[0]?.id??'sample-coop'
    if(!draft.scripts.some(s=>s.id===draftScriptId)){
      draftScriptId=draft.scripts[0].id
    }
    let lastErr=''

    dialog.innerHTML=`
      <div class="pb-head">
        <h2><small>${seatRole}</small>${unifiedBattle?'驾驶员':modern?'驾驶程序工坊':'AI 僚机工坊'}</h2>
        <button id="pbClose" aria-label="关闭工坊">×</button>
      </div>
      <div class="pb-scroll">
        <p class="pb-note" ${unifiedBattle?'hidden':''}>${seatIndex===0
          ?'长机　·　观战时由程序驾驶'
          :seatRole+'　·　程序驾驶'}</p>
        <div class="pb-modes" role="group" aria-label="驾驶模式">
          <button data-mode="rookie"><b>初训僚机</b><small>跟飞、避障与基础火力支援</small></button>
          <button data-mode="benchmark"><b>内置标杆</b><small>编队协同与自主交战</small></button>
          <button data-mode="custom"><b>自定义 AI 程序</b><small>本机脚本 · 隔离运行</small></button>
        </div>
        ${unifiedBattle?pilotPicker():''}
        <div class="pb-custom" id="pbCustomBox">
          <div class="pb-bar">
            <select id="pbScriptList" aria-label="选择已保存脚本"></select>
            <button id="pbNew">新建</button>
            <button id="pbRename">改名</button>
            <button id="pbImport">导入 .js</button>
            <button id="pbExport">导出</button>
            <button id="pbDelete">删除</button>
          </div>
          <div class="pb-tools">
            <div class="pb-tools-left">
              <button id="pbPrompt" class="ai-cta">复制给 AI 的开发指南</button>
              <button id="pbSample">${teams14?'载入雁阵范例':'载入驾驶范例'}</button>
            </div>
            <div class="pb-tools-right">
              <button id="pbCheck" class="hot">▶ 沙盒预检</button>
            </div>
          </div>
          <textarea id="pbCode" spellcheck="false" placeholder="在此粘贴 AI 生成的 pilot(view) 代码…"></textarea>
          <div class="pb-meta">
            <span>${modern?'编队与王牌战通用':'支持双向电台 radio、数据链 allySight、子系统 subsystems'} </span>
            <span id="pbCount">0 / 32768</span>
          </div>
          <div class="pb-status" id="pbStatus">
            <span id="pbStatusText">未预检</span>
            <button id="pbCopyErr" hidden>复制报错给 AI 修复</button>
          </div>
        </div>
      </div>
      <div class="pb-actions">
        <span id="pbSummary"></span>
        ${modern&&sideSize>1?'<label class="pb-all"><input type="checkbox" id="pbAll"> 应用到'+(currentConfig.rivals?offset?'红队':'蓝队':'全队')+' '+sideSize+' 席</label>':''}
        <div class="pb-btns">
          <button id="pbCancel">取消</button>
          <button id="pbSave" class="hot">确认启用</button>
        </div>
      </div>
      <input type="file" id="pbFile" accept=".js,.txt" hidden>
    `
    flightLayer().append(dialog)
    const el=<T extends HTMLElement=HTMLElement>(id:string)=>dialog.querySelector<T>('#'+id)!
    const modeButtons=Array.from(dialog.querySelectorAll<HTMLButtonElement>('button[data-mode]'))
    const customBox=el('pbCustomBox'),listEl=el<HTMLSelectElement>('pbScriptList')
    const codeEl=el<HTMLTextAreaElement>('pbCode'),countEl=el('pbCount')
    const statusBox=el('pbStatus'),statusText=el('pbStatusText'),copyErrBtn=el<HTMLButtonElement>('pbCopyErr')
    const fileInput=el<HTMLInputElement>('pbFile')

    const currentScript=()=>draft.scripts.find(s=>s.id===draftScriptId)??draft.scripts[0]
    const setStatus=(kind:'neutral'|'ok'|'err',msg:string,errDetail='')=>{
      statusBox.className='pb-status'+(kind==='neutral'?'':' '+kind)
      statusText.textContent=msg
      lastErr=errDetail
      copyErrBtn.hidden=!errDetail
    }
    const syncList=()=>{
      listEl.replaceChildren()
      for(const item of draft.scripts)listEl.add(new Option(item.name,item.id))
      listEl.value=currentScript().id
      el<HTMLButtonElement>('pbDelete').disabled=draft.scripts.length<=1||shared(currentScript().id)
      el('pbDelete').title=shared(currentScript().id)?'其他机位正在使用，暂时不能删除':'从本地库移除'
    }
    const syncEditor=()=>{
      const sc=currentScript()
      codeEl.value=sc.source
      countEl.textContent=sc.source.length+' / 32768'
    }
    const syncSummary=()=>{
      modeButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===draftMode)))
      customBox.hidden=draftMode!=='custom'
      if(unifiedBattle){
        el('pilotInfo13').textContent=preset(presetId)!.description
        el('pilotInfo13').parentElement!.classList.toggle('chosen',draftMode==='preset')
      }
      const desc=draftMode==='preset'?preset(presetId)!.name:draftMode==='rookie'?'初训僚机（基础跟飞）':
        draftMode==='benchmark'?'内置标杆驾驶程序':'自定义 AI：'+currentScript().name
      if(review141&&draftMode==='preset'){
        const weapons=recommendation()
        const training=training141(presetId)
        const note=weapons?guns[weapons.gun].name+' · '+weapons.pack+' · 首选'+missiles[weapons.missile].name:
          training?'训练'+training+' · 挂载仅保留诱饵与加力':'保留当前武备'
        el('pbSummary').textContent=desc+'　/　'+note
      }else el('pbSummary').textContent=seatRole+'当前选择：'+desc
    }
    if(unifiedBattle){
      const select=el<HTMLSelectElement>('pilotList13')
      select.value=presetId
      select.onchange=()=>{picked=true;draftMode='preset';presetId=select.value;syncSummary()}
      if(review141)el('pbAll')?.addEventListener('change',syncSummary)
      select.onfocus=()=>{draftMode='preset';syncSummary()}
    }
    if(startEmpty&&draftMode==='custom')codeEl.focus()

    modeButtons.forEach(b=>b.onclick=()=>{
      draftMode=b.dataset.mode as DriverMode
      syncSummary()
    })
    listEl.onchange=()=>{
      currentScript().source=codeEl.value
      draftScriptId=listEl.value
      syncEditor();syncSummary()
      setStatus('neutral','已切换脚本：'+currentScript().name)
    }
    codeEl.oninput=()=>{
      const sc=currentScript()
      sc.source=codeEl.value;sc.updatedAt=Date.now()
      countEl.textContent=sc.source.length+' / 32768'
    }
    codeEl.onkeydown=e=>{
      if(e.key==='Tab'){
        e.preventDefault()
        const s=codeEl.selectionStart,end=codeEl.selectionEnd
        codeEl.value=codeEl.value.slice(0,s)+'  '+codeEl.value.slice(end)
        codeEl.selectionStart=codeEl.selectionEnd=s+2
        currentScript().source=codeEl.value
        countEl.textContent=codeEl.value.length+' / 32768'
      }
    }
    el('pbNew').onclick=()=>{
      const name=prompt('给新 AI 脚本起个名字（例如：Claude 僚机）','AI 僚机 '+(draft.scripts.length+1))
      if(!name||!name.trim())return
      const id='p-'+Date.now().toString(36)
      draft.scripts.push({id,name:name.trim().slice(0,24),source:modern?sampleSource():DEFAULT_SKELETON,updatedAt:Date.now()})
      draftScriptId=id;draftMode='custom'
      syncList();syncEditor();syncSummary()
      setStatus('neutral','已新建脚本「'+name.trim()+'」')
    }
    el('pbRename').onclick=()=>{
      const sc=currentScript()
      const name=prompt('重命名脚本',sc.name)
      if(!name||!name.trim())return
      sc.name=name.trim().slice(0,24)
      syncList();syncSummary()
    }
    el('pbDelete').onclick=()=>{
      if(draft.scripts.length<=1||shared(draftScriptId)||!confirm('从脚本库移除「'+currentScript().name+'」？确认启用后生效。'))return
      const idx=draft.scripts.findIndex(s=>s.id===draftScriptId)
      if(idx<0)return
      draft.scripts.splice(idx,1)
      draftScriptId=draft.scripts[0].id
      syncList();syncEditor();syncSummary()
    }
    el('pbImport').onclick=()=>fileInput.click()
    fileInput.onchange=async()=>{
      const file=fileInput.files?.[0];fileInput.value=''
      if(!file)return
      const content=await file.text()
      if(content.length>32768){setStatus('err','文件超过 32768 字符上限');return}
      const cleanName=file.name.replace(/\.(js|txt)$/i,'').slice(0,24)||'导入的 AI'
      const id='p-'+Date.now().toString(36)
      draft.scripts.push({id,name:cleanName,source:content,updatedAt:Date.now()})
      draftScriptId=id;draftMode='custom'
      syncList();syncEditor();syncSummary()
      setStatus('neutral','已导入「'+cleanName+'」')
    }
    el('pbExport').onclick=()=>{
      const sc=currentScript()
      const blob=new Blob([sc.source],{type:'text/javascript;charset=utf-8'})
      const a=document.createElement('a')
      a.href=URL.createObjectURL(blob);a.download=sc.name.replace(/[\\/:*?"<>|]/g,'_')+'.js'
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
    }
    el('pbPrompt').onclick=async()=>{
      const ok=await copyText(modern?flightGuide(seatRole,typeof R12_EDITION!=='undefined'&&R12_EDITION,unifiedBattle,teams14,wargame15,balance15,diversity15):buildAiPromptTemplate(seatRole))
      setStatus(ok?'ok':'err',ok?'开发指南已复制':'复制失败，请检查浏览器剪贴板权限')
    }
    el('pbSample').onclick=()=>{
      const existing=draft.scripts.find(s=>s.source===sampleSource())
      if(existing)draftScriptId=existing.id
      else{
        draftScriptId='sample-'+Date.now().toString(36)
        draft.scripts.push({id:draftScriptId,name:teams14?'雁阵':modern?'通用编队':'协同范例',source:sampleSource(),updatedAt:Date.now()})
      }
      syncList();syncEditor();syncSummary()
      setStatus('neutral','已载入驾驶范例')
    }
    const runCheck=async()=>{
      const sc=currentScript()
      sc.source=codeEl.value
      setStatus('neutral','正在沙盒中初始化并试跑第一帧…')
      const res=await validatePilotSource(sc.source,currentConfig,worldIndex(currentConfig,seatIndex))
      if(res.ok){
        setStatus('ok',`沙盒预检通过！初始化 ${res.loadPolls} 步，首帧决策 ${res.tickPolls} 步（电台 · ${res.sampleAction.radio?.tag??res.sampleAction.radio?.intent??'无'}）`)
        return true
      }
      setStatus('err','预检未通过：'+res.error,
        `我在《苍穹竞技场》沙盒预检这段 ${seatRole} 代码时报错了：\n错误信息：${res.error}\n请帮我修改并返回完整可运行的 pilot(view) 代码。\n\n\`\`\`js\n${sc.source.slice(0,4000)}\n\`\`\``)
      return false
    }
    el('pbCheck').onclick=()=>{void runCheck()}
    copyErrBtn.onclick=async()=>{
      const ok=await copyText(lastErr)
      notice(ok?'已复制报错详情与代码片段，可直接发给 AI 修复':'复制失败')
    }

    const close=()=>{this.activeDialog=false;dialog.remove()}
    dialog.onclose=close
    el('pbClose').onclick=el('pbCancel').onclick=()=>dialog.close()
    el('pbSave').onclick=async()=>{
      if(draftMode==='custom'){
        const sc=currentScript()
        sc.source=codeEl.value;sc.updatedAt=Date.now()
        const ok=await runCheck()
        if(!ok)return
      }
      if(!dialog.open)return
      const whole=!!el<HTMLInputElement>('pbAll')?.checked
      for(const sc of [...draft.scripts]){
        const old=this.data.scripts.find(p=>p.id===sc.id)
        if(old&&shared(sc.id)&&(old.source!==sc.source||old.name!==sc.name)){
          const copy={...sc,id:sc.id+'-'+Date.now().toString(36),name:(sc.name.slice(0,15)+' · '+seatRole).slice(0,24)}
          if(draftScriptId===sc.id)draftScriptId=copy.id
          Object.assign(sc,old);draft.scripts.push(copy)
        }
      }
      const assignment={mode:draftMode,...(draftMode==='custom'?{scriptId:draftScriptId}:draftMode==='preset'?{scriptId:presetId}:{})}
      const seats=whole?Array.from({length:sideSize},(_,j)=>offset+j):[seatIndex]
      for(const i of seats)draft.seats[i]={...assignment}
      this.data=draft
      const weapons=recommendation()
      const armed=!weapons||!!this.equipSeats?.(seats,weapons)
      const saved=this.persist()&&armed
      dialog.close()
      onSave()
      notice(saved?'已更新'+(whole?'本队 '+sideSize+' 席':seatRole)+(weapons?'驾驶员与武备':'驾驶程序'):'浏览器限制本地存储，本页内已生效')
    }

    syncList();syncEditor();syncSummary()
    dialog.showModal()
  }
}
