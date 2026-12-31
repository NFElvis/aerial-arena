import {fleet,type Airframe} from './fleet.ts'
import {customPaints,imagePaint,paintName,paints,preset,ravenPrint,allowedPaint,type ImagePaint} from './paint.ts'
import {addPaint,loadPaints,selection,rememberPaint,removePaint} from './localPaint.ts'
import {livery} from './livery.ts'
import {finish} from './finish.ts'

const el=(id:string)=>document.getElementById(id)!
const button=(id:string)=>el(id) as HTMLButtonElement
const help='PNG、JPG 或 WebP，单张最多 12 MB。整机图按 4∶5 居中裁切，翼徽等比缩放。仅保存在本机浏览器。'
export function paintRack(render:()=>void){
  const list=el('paintList'),input=el('paintFile') as HTMLInputElement,note=el('paintMessage')
  let scope='',jet:Airframe='falcon',seat=0,generation=0,choice=0
  let mode:ImagePaint['mode']='sheet',dirty=false,armed=false,working=false
  const options=()=>{
    const images=customPaints(jet).map(p=>p.id)
    return [seat,...images.filter(id=>id<256),...paints.map(p=>p.id),...images.filter(id=>id>=256)]
  }
  const reveal=()=>list.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
  function status(message=help,bad=false){
    note.textContent=message;note.classList.toggle('error',bad)
  }
  function locked(on:boolean){
    working=on
    for(const id of ['paintLoad','badgeLoad','paintRemove','savePrep'])button(id).disabled=on
  }
  function clearConfirm(){
    armed=false
    button('paintRemove').textContent='移除这张图片'
  }
  function select(id:number){
    if(working)return
    choice=id;dirty=true;clearConfirm();status();render();reveal()
  }
  function show(){
    const user=imagePaint(choice),art=ravenPrint(choice)
    button('paintRemove').hidden=!user||choice<256
    el('prepTitle').textContent=paintName(choice)
    el('prepType').textContent=fleet[jet].name+'  ·  '+(art?'插画涂装':user&&choice<256?'赛事涂装':user?user.mode==='badge'?'本机翼徽':'本机涂装':choice===seat?'出厂配色':'机队涂装')
    el('prepNote').textContent=art?.description??preset(choice)?.description??(user?'整备确认后跟随这架战机，换边不改变程序的涂装。':'使用原有的识别色、翼带与尾徽。自制涂装可以先下载本机型模板。')
    const keep=list.scrollTop
    list.replaceChildren()
    for(const id of options()){
      const b=document.createElement('button'),chip=document.createElement('i'),name=document.createElement('b')
      const p=livery(jet,id),image=imagePaint(id)
      chip.setAttribute('aria-hidden','true')
      chip.style.background='linear-gradient(116deg,'+p.base+' 0 43%,'+p.shadow+' 43% 59%,'+p.signal+' 59% 70%,'+p.band+' 70%)'
      if(image){
        const c=document.createElement('canvas')
        c.width=96;c.height=54
        const g=c.getContext('2d')!,{width:w,height:h}=image.image
        const scale=image.mode==='badge'?Math.min(96/w,54/h):Math.max(96/w,54/h)
        const portrait=ravenPrint(image.ravenArtId)
        if(portrait)g.drawImage(image.image,portrait.portraitX-107,776,214,120,0,0,96,54)
        else g.drawImage(image.image,(96-scale*w)/2,(54-scale*h)/2,scale*w,scale*h)
        chip.append(c)
      }
      b.dataset.paint=String(id);b.setAttribute('aria-pressed',String(id===choice))
      b.onclick=()=>select(id)
      b.title=name.textContent=paintName(id)
      b.append(chip,name);list.append(b)
    }
    list.scrollTop=keep
  }
  function reset(owner:string,model:Airframe,side:number){
    scope=owner;jet=model;seat=side;dirty=false;choice=selection(scope,jet,seat)
    const stamp=++generation
    locked(false);clearConfirm();status()
    void loadPaints().then(()=>{
      if(generation!==stamp||dirty)return
      choice=selection(scope,jet,seat);render();reveal()
    })
  }
  function upload(kind:ImagePaint['mode']){mode=kind;input.value='';input.click()}
  button('paintLoad').onclick=()=>upload('sheet')
  button('badgeLoad').onclick=()=>upload('badge')
  input.onchange=async()=>{
    const file=input.files?.[0]
    input.value=''
    if(!file||working)return
    const stamp=generation
    locked(true);status('读取本机图片…')
    try{
      const r=await addPaint(file,jet,mode)
      if(stamp!==generation)return
      locked(false);select(r.id)
      status(r.saved?'已加入本机图库，确认整备后使用。':'本机存储不可用，本次导入只在当前页面有效。',!r.saved)
    }catch(e){
      if(stamp===generation)status(e instanceof Error?e.message:'无法读取图片',true)
    }finally{if(stamp===generation)locked(false)}
  }
  button('paintTemplate').onclick=()=>{
    const id=jet
    const canvas=finish(seat,id).map.image as HTMLCanvasElement
    canvas.toBlob(blob=>{
      if(!blob){status('模板生成失败',true);return}
      const a=document.createElement('a')
      a.href=URL.createObjectURL(blob);a.download='AA-'+id+'-1024x1280.png';a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),15000)
      status('模板包含机身展开图。可直接绘制，透明区域会露出底漆。')
    },'image/png')
  }
  button('paintRemove').onclick=async()=>{
    if(!armed){
      armed=true;button('paintRemove').textContent='再次点击确认移除'
      status('使用此图的战机将恢复原厂配色。电脑里的原文件会保留。')
      return
    }
    const stamp=generation
    locked(true)
    try{
      await removePaint(choice)
      if(stamp===generation){locked(false);select(seat)}
    }catch{if(stamp===generation)status('未能移除，请重试。',true)}
    finally{if(stamp===generation)locked(false)}
  }
  return {
    reset,show,reveal,
    choose:(id:number)=>select(allowedPaint(jet,id)?id:seat),
    sync(id:Airframe){if(id!==jet)reset(scope,id,seat)},
    close(){generation++;locked(false);clearConfirm()},
    chosen:()=>allowedPaint(jet,choice)?choice:seat,
    move(d:number){const a=options();select(a[(a.indexOf(choice)+d+a.length)%a.length])},
    random(){const a=options().filter(id=>id!==choice);select(a[Math.floor(Math.random()*a.length)])},
    clear:()=>select(seat),
    save:()=>!dirty||rememberPaint(scope,jet,choice),
    busy:()=>working
  }
}
