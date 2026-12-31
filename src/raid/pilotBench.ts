import {validatePilotSource,openBrowserPilot,sandboxSupported,type SandboxPilot} from 'arena:raid-sandbox'
import {BRAIN} from '../contestRules.ts'
import {buildAiPromptTemplate} from './coop.ts'
import {rookiePilot} from './rookiePilot.ts'
import {senseRaid} from './sim.ts'
import type {Raid,RaidConfig,RaidInput} from './types.ts'

declare const R10_SAMPLE_PILOT:string

export type DriverMode='rookie'|'benchmark'|'custom'
export type CustomScript={id:string,name:string,source:string,updatedAt:number}
export type SeatAssignment={mode:DriverMode,scriptId?:string}
export type RuntimeErrorRecord={seat:number,name:string,tick:number,message:string}

type SavedBench={scripts:CustomScript[],seats:SeatAssignment[]}

const STORAGE_KEY='aa1.raid.pilots.v1'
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
    scripts:[{id:'sample-coop',name:'我的 AI 僚机',source:DEFAULT_SKELETON,updatedAt:Date.now()}],
    seats:[{mode:'benchmark'},{mode:'rookie'},{mode:'rookie'}]
  }
}

function loadBench():SavedBench{
  try{
    const raw=JSON.parse(localStorage.getItem(STORAGE_KEY)??'null') as Partial<SavedBench>|null
    if(!raw||!Array.isArray(raw.scripts)||!Array.isArray(raw.seats))return defaultBench()
    const scripts=raw.scripts.filter(s=>s&&typeof s.id==='string'&&typeof s.name==='string'&&typeof s.source==='string')
    const base=defaultBench()
    const list=scripts.length?scripts:base.scripts
    const seats=[0,1,2].map(i=>{
      const x=raw.seats?.[i]
      if(!x||!['rookie','benchmark','custom'].includes(x.mode))return base.seats[i]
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
    document.body.append(ta);ta.select()
    const ok=document.execCommand('copy')
    ta.remove()
    return ok
  }catch{return false}
}

export class PilotBench{
  private data=loadBench()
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
    if(a.mode==='rookie')return '初训'
    if(a.mode==='benchmark')return '标杆'
    const name=this.scriptOf(a.scriptId)?.name??'AI'
    return 'AI·'+(name.length>4?name.slice(0,4):name)
  }

  seatTitle(seatIndex:number,seatRole:string){
    const a=this.assignment(seatIndex)
    const desc=a.mode==='rookie'?'初训僚机（基础呆板型，建议替换为你的 AI）':
      a.mode==='benchmark'?'内置标杆驾驶程序':'自定义 AI：'+(this.scriptOf(a.scriptId)?.name??'未命名')
    return seatRole+'驾驶程序 · '+desc+(seatIndex===0?'（驾驶出击时由你操控，观战时生效）':'')
  }

  rosterName(seatIndex:number,human:boolean){
    if(human&&seatIndex===0)return '玩家'
    const a=this.assignment(seatIndex)
    if(a.mode==='rookie')return '初训僚机'
    if(a.mode==='benchmark')return '内置标杆'
    return this.scriptOf(a.scriptId)?.name??'AI 僚机'
  }

  runtimeErrors(){return this.errors.slice()}

  formatErrorsForAi(){
    if(!this.errors.length)return ''
    return '我在《苍穹竞技场 R10》里运行你写的驾驶员脚本时报错了，请帮我修复并输出完整的新代码：\n'+
      this.errors.map(e=>`- 第 ${e.seat} 席（${e.name}）在第 ${e.tick} 步报错：${e.message}`).join('\n')
  }

  dispose(){
    for(const {vm} of this.vms.values())vm.dispose()
    this.vms.clear();this.cached.clear()
  }

  async prepare(config:RaidConfig,humanSeat:number):Promise<{ok:true}|{ok:false,seat:number,name:string,error:string}>{
    this.dispose();this.errors=[]
    if(!sandboxSupported)return {ok:true}
    for(let seatIndex=0;seatIndex<config.team.length;seatIndex++){
      const id=seatIndex+1
      if(id===humanSeat)continue
      const a=this.assignment(seatIndex)
      if(a.mode!=='custom')continue
      const script=this.scriptOf(a.scriptId)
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
    if(humanSeat>0&&s.p[humanSeat]?.life>0)out[humanSeat]=humanInput
    const decision=s.tick%BRAIN===0
    for(let id=1;id<s.p.length;id++){
      if(id===humanSeat||s.p[id].life<=0)continue
      const seatIndex=id-1
      const assign=this.assignment(seatIndex)
      if(decision){
        const entry=this.vms.get(id)
        if(entry){
          try{
            this.cached.set(id,entry.vm.tick(senseRaid(s,id)))
          }catch(e){
            const msg=e instanceof Error?e.message:String(e)
            entry.vm.dispose();this.vms.delete(id)
            const rec:RuntimeErrorRecord={seat:id,name:entry.name,tick:s.tick,message:msg}
            this.errors.push(rec)
            onError?.(rec)
            this.cached.set(id,rookiePilot(senseRaid(s,id),s.config.rules))
          }
        }else if(assign.mode==='rookie'){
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
    let draftMode:DriverMode=assign.mode
    let draftScriptId=assign.scriptId??this.data.scripts[0]?.id??'sample-coop'
    if(!this.data.scripts.some(s=>s.id===draftScriptId)){
      draftScriptId=this.data.scripts[0].id
    }
    let lastErr=''

    dialog.innerHTML=`
      <div class="pb-head">
        <h2><small>${seatRole}</small>AI 僚机工坊</h2>
        <button id="pbClose" aria-label="关闭工坊">×</button>
      </div>
      <div class="pb-scroll">
        <p class="pb-note">${seatIndex===0
          ?'提示：点「驾驶出击」时 1 号机由你亲自驾驶；点「观战编队」时使用此处配置的 AI 程序。'
          :'选择谁来驾驶「'+seatRole+'」。嫌默认初训僚机太笨？一键复制开发指南给你的 AI，把生成的 JS 代码粘进来就能直接双飞！'}</p>
        <div class="pb-modes" role="group" aria-label="驾驶模式">
          <button data-mode="rookie"><b>初训僚机</b><small>基础呆板队友，会跟飞避障，但不懂夹击和抢散热</small></button>
          <button data-mode="benchmark"><b>内置标杆</b><small>内置高水平基准程序，用于参考和对照测试</small></button>
          <button data-mode="custom"><b>自定义 AI 程序</b><small>运行你粘贴或导入的 JS 脚本（QuickJS 同款沙盒）</small></button>
        </div>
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
              <button id="pbPrompt" class="ai-cta">复制给 AI 的开发指南（Prompt）</button>
              <button id="pbSample">载入 R10 协同范例</button>
            </div>
            <div class="pb-tools-right">
              <button id="pbCheck" class="hot">▶ 沙盒预检</button>
            </div>
          </div>
          <textarea id="pbCode" spellcheck="false" placeholder="在此粘贴 AI 生成的 pilot(view) 代码…"></textarea>
          <div class="pb-meta">
            <span>支持双向电台 radio、数据链 allySight、子系统 subsystems（需定义同步 function pilot(view)）</span>
            <span id="pbCount">0 / 32768</span>
          </div>
          <div class="pb-status" id="pbStatus">
            <span id="pbStatusText">选择或粘贴代码后，建议点击「▶ 沙盒预检」验证无误再出击。</span>
            <button id="pbCopyErr" hidden>复制报错给 AI 修复</button>
          </div>
        </div>
      </div>
      <div class="pb-actions">
        <span id="pbSummary"></span>
        <div class="pb-btns">
          <button id="pbCancel">取消</button>
          <button id="pbSave" class="hot">确认启用</button>
        </div>
      </div>
      <input type="file" id="pbFile" accept=".js,.txt" hidden>
    `
    document.body.append(dialog)
    const el=<T extends HTMLElement=HTMLElement>(id:string)=>dialog.querySelector<T>('#'+id)!
    const modeButtons=Array.from(dialog.querySelectorAll<HTMLButtonElement>('.pb-modes button'))
    const customBox=el('pbCustomBox'),listEl=el<HTMLSelectElement>('pbScriptList')
    const codeEl=el<HTMLTextAreaElement>('pbCode'),countEl=el('pbCount')
    const statusBox=el('pbStatus'),statusText=el('pbStatusText'),copyErrBtn=el<HTMLButtonElement>('pbCopyErr')
    const fileInput=el<HTMLInputElement>('pbFile')

    const currentScript=()=>this.data.scripts.find(s=>s.id===draftScriptId)??this.data.scripts[0]
    const setStatus=(kind:'neutral'|'ok'|'err',msg:string,errDetail='')=>{
      statusBox.className='pb-status'+(kind==='neutral'?'':' '+kind)
      statusText.textContent=msg
      lastErr=errDetail
      copyErrBtn.hidden=!errDetail
    }
    const syncList=()=>{
      listEl.replaceChildren()
      for(const item of this.data.scripts)listEl.add(new Option(item.name,item.id))
      listEl.value=currentScript().id
      el<HTMLButtonElement>('pbDelete').disabled=this.data.scripts.length<=1
    }
    const syncEditor=()=>{
      const sc=currentScript()
      codeEl.value=sc.source
      countEl.textContent=sc.source.length+' / 32768'
    }
    const syncSummary=()=>{
      modeButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===draftMode)))
      customBox.hidden=draftMode!=='custom'
      const desc=draftMode==='rookie'?'初训僚机（默认呆板队友）':
        draftMode==='benchmark'?'内置标杆驾驶程序':'自定义 AI：'+currentScript().name
      el('pbSummary').textContent=seatRole+'当前选择：'+desc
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
      const name=prompt('给新 AI 脚本起个名字（例如：Claude 僚机）','AI 僚机 '+(this.data.scripts.length+1))
      if(!name||!name.trim())return
      const id='p-'+Date.now().toString(36)
      this.data.scripts.push({id,name:name.trim().slice(0,24),source:DEFAULT_SKELETON,updatedAt:Date.now()})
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
      if(this.data.scripts.length<=1)return
      const idx=this.data.scripts.findIndex(s=>s.id===draftScriptId)
      if(idx<0)return
      this.data.scripts.splice(idx,1)
      draftScriptId=this.data.scripts[0].id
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
      this.data.scripts.push({id,name:cleanName,source:content,updatedAt:Date.now()})
      draftScriptId=id;draftMode='custom'
      syncList();syncEditor();syncSummary()
      setStatus('neutral','已导入「'+cleanName+'」，请点击沙盒预检。')
    }
    el('pbExport').onclick=()=>{
      const sc=currentScript()
      const blob=new Blob([sc.source],{type:'text/javascript;charset=utf-8'})
      const a=document.createElement('a')
      a.href=URL.createObjectURL(blob);a.download=sc.name.replace(/[\\/:*?"<>|]/g,'_')+'.js'
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
    }
    el('pbPrompt').onclick=async()=>{
      const ok=await copyText(buildAiPromptTemplate(seatRole))
      notice(ok?'已复制给 AI 的开发指南！直接贴给任意大模型即可生成僚机代码':'复制失败，请检查浏览器剪贴板权限',3200)
    }
    el('pbSample').onclick=()=>{
      const sc=currentScript()
      sc.source=sampleSource();sc.updatedAt=Date.now()
      syncEditor()
      setStatus('neutral','已载入 R10 双机协同范例（带双向电台与数据链绕山包抄），点击沙盒预检即可测试。')
    }
    const runCheck=async()=>{
      const sc=currentScript()
      sc.source=codeEl.value
      setStatus('neutral','正在沙盒中初始化并试跑第一帧…')
      const res=await validatePilotSource(sc.source,currentConfig,seatIndex+1)
      if(res.ok){
        setStatus('ok',`沙盒预检通过！初始化 ${res.loadPolls} 步，首帧决策 ${res.tickPolls} 步（含电台：${res.sampleAction.radio?.tag??res.sampleAction.radio?.intent??'无'}）`)
        return true
      }
      setStatus('err','预检未通过：'+res.error,
        `我在《苍穹竞技场 R10》沙盒预检这段 ${seatRole} 代码时报错了：\n错误信息：${res.error}\n请帮我修改并返回完整可运行的 pilot(view) 代码。\n\n\`\`\`js\n${sc.source.slice(0,4000)}\n\`\`\``)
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
      this.data.seats[seatIndex]={mode:draftMode,...(draftMode==='custom'?{scriptId:draftScriptId}:{})}
      const saved=this.persist()
      dialog.close()
      onSave()
      notice(saved?'已更新'+seatRole+'驾驶程序':'浏览器限制本地存储，本页内已生效')
    }

    syncList();syncEditor();syncSummary()
    dialog.showModal()
  }
}
