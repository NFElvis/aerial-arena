import {jetIds,type Airframe} from './fleet.ts'
import {allowedPaint,dropImage,imageCount,imagePaint,installPaint,originalPaint,preset,type ImagePaint,type PaintScope} from './paint.ts'

type RecordImage=Omit<ImagePaint,'image'>&{blob:Blob}
const store='images'
const max=8
const memory=new Map<string,number>()
let ready:Promise<void>|undefined,db:IDBDatabase|undefined
function connect(){
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open('aa1.hangar-liveries',1)
    request.onupgradeneeded=()=>request.result.createObjectStore(store,{keyPath:'id'})
    request.onerror=request.onblocked=()=>reject(Error('本机存储不可用'))
    request.onsuccess=()=>resolve(request.result)
  })
}
function transaction<T>(mode:IDBTransactionMode,op:(s:IDBObjectStore)=>IDBRequest<T>){
  return new Promise<T>((resolve,reject)=>{
    const tx=db!.transaction(store,mode)
    const request=op(tx.objectStore(store))
    tx.oncomplete=()=>resolve(request.result)
    tx.onerror=tx.onabort=()=>reject(Error('浏览器未保存涂装'))
  })
}
export function loadPaints(){
  return ready??=(async()=>{
    try{
      db=await connect()
      db.onversionchange=()=>{db?.close();db=undefined}
      const records=await transaction('readonly',s=>s.getAll(undefined,max))
      for(const item of records as RecordImage[]){
        if(!Number.isSafeInteger(item.id)||item.id<256||typeof item.name!=='string'||!jetIds.includes(item.jet)||
          !['sheet','badge'].includes(item.mode)||!/^#[a-f0-9]{6}$/i.test(item.ink)||!(item.blob instanceof Blob))continue
        try{
          const {blob,...info}=item
          const image=await createImageBitmap(blob)
          installPaint({...info,image})
        }catch{/* Discard one unreadable bitmap without losing the others. */}
      }
    }catch{db=undefined}
  })()
}
function signature(file:Uint8Array){
  const tag=(a:number,b:number)=>String.fromCharCode(...file.subarray(a,b))
  return tag(0,8)==='\x89PNG\r\n\x1a\n'||(file[0]===255&&file[1]===216&&file[2]===255)||
    tag(0,4)==='RIFF'&&tag(8,12)==='WEBP'
}
export function checkPaintFile(size:number,head:Uint8Array){
  if(!size||size>12*1024*1024)throw Error('请选择不超过 12 MB 的图片')
  if(!signature(head))throw Error('请选择 PNG、JPG 或 WebP 图片')
}
export function paintWindow(w:number,h:number,mode:ImagePaint['mode']){
  if(!Number.isFinite(w)||!Number.isFinite(h)||Math.min(w,h)<16||Math.max(w,h)>8192||w*h>33554432)
    throw Error('图片边长应为 16 至 8192 像素，总像素不超过 3200 万')
  const ratio=mode==='sheet'?.8:1
  const k=mode==='sheet'?Math.max(1024/w,1280/h):Math.min(512/w,512/h)
  const width=mode==='sheet'?1024:512
  return {width,height:width/ratio,x:(width-w*k)/2,y:(width/ratio-h*k)/2,w:w*k,h:h*k}
}
export async function addPaint(file:File,jet:Airframe,mode:ImagePaint['mode']){
  await loadPaints()
  if(imageCount()>=max)throw Error('本地涂装最多 8 张，请先移除一张')
  checkPaintFile(file.size,new Uint8Array(await file.slice(0,12).arrayBuffer()))
  let bitmap:ImageBitmap
  try{bitmap=await createImageBitmap(file)}
  catch{throw Error('图片无法解码，请换一张 PNG 或 JPG')}
  const canvas=document.createElement('canvas'),g=canvas.getContext('2d')!
  try{
    const win=paintWindow(bitmap.width,bitmap.height,mode)
    canvas.width=win.width;canvas.height=win.height
    g.imageSmoothingQuality='high'
    g.drawImage(bitmap,win.x,win.y,win.w,win.h)
  }finally{bitmap.close()}
  const tiny=document.createElement('canvas');tiny.width=tiny.height=8
  const ink=tiny.getContext('2d')!;ink.drawImage(canvas,0,0,8,8)
  const pixels=ink.getImageData(0,0,8,8).data,sum=[0,0,0]
  let weight=0
  for(let i=0;i<pixels.length;i+=4){
    const w=pixels[i+3]
    weight+=w
    for(let j=0;j<3;j++)sum[j]+=pixels[i+j]*w
  }
  if(!weight)throw Error('这张图片完全透明，请换一张')
  let id:number
  do{id=256+crypto.getRandomValues(new Uint32Array(1))[0]}while(imagePaint(id))
  const name=[...file.name.replace(/\.[^.]*$/,'').replace(/[\p{Cc}\p{Cf}]/gu,'').trim()].slice(0,22).join('')||'我的涂装'
  const info={id,mode,jet,name,ink:'#'+sum.map(n=>Math.round(n/weight).toString(16).padStart(2,'0')).join('')}
  const image=await createImageBitmap(canvas)
  installPaint({...info,image})
  try{
    const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(),'image/png'))
    await transaction('readwrite',s=>s.add({...info,blob}))
    return {id,saved:true}
  }catch{return {id,saved:false}}
}
const pref='aa1.paint.'
export function selection(key:PaintScope,jet:Airframe,seat=0){
  const tag=pref+originalPaint(key,jet)
  let id=memory.get(tag)
  if(id===undefined)try{id=Number(localStorage.getItem(tag))}catch{}
  return id&&allowedPaint(jet,id)?id:seat
}
export function rememberPaint(key:PaintScope,jet:Airframe,id:number){
  const tag=pref+originalPaint(key,jet),paint=allowedPaint(jet,id)?id:0
  memory.set(tag,paint)
  try{
    if(paint)localStorage.setItem(tag,String(paint))
    else localStorage.removeItem(tag)
    return true
  }catch{return false}
}
export async function removePaint(id:number){
  if(!imagePaint(id)||preset(id))return
  if(db)await transaction('readwrite',s=>s.delete(id))
  dropImage(id)
}
