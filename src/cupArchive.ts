import {spotlight,type Moment} from './cupMoments.ts'
import type {Arena} from './catalog.ts'
import type {Pair} from './contestRules.ts'
import {decodeSortie,encodeSortie,type Sortie,type Build} from './sortie.ts'
import type {Cup} from './tournament.ts'

export type Highlight=Moment&{id:string,tape:string,film:Blob,created:number,
  names:Pair<string>,map:Arena,title:string}

export async function packFilm(r:Sortie){
  const blob=new Blob([await encodeSortie(r)],{type:'application/json'})
  if(typeof CompressionStream==='undefined'||typeof DecompressionStream==='undefined')return blob
  const compressed=await new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).blob()
  return compressed.slice(0,compressed.size,'application/gzip')
}
// Build the film inside the referee worker. Only the compressed blob and
// small public fields cross to the page, never a second full checkpoint tree.
export async function prepareFilm(record:Sortie){
  return {fixture:record.fixture,decision:record.decision,pick:spotlight(record),film:await packFilm(record)}
}
export type CupFilm=Awaited<ReturnType<typeof prepareFilm>>
export async function filmText(blob:Blob){
  if(blob.type!=='application/gzip')return blob.text()
  const raw=blob.stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(raw).text()
}
export async function unpackFilm(blob:Blob,build:Build){
  return decodeSortie(await filmText(blob),build)
}

// The event journal contains public cards and decisions only. Pilot code
// lives in the lobby for this page's lifetime. A star retains its own film
// even when the organiser replaces the current tournament.
export class CupArchive{
  private db?:IDBDatabase
  private memory=new Map<string,Blob>()
  private opening?:Promise<void>
  current?:Cup
  stars=new Map<string,Highlight>()
  get persistent(){return !!this.db}

  open(){
    return this.opening??=this.load().catch(()=>{this.db?.close();this.db=undefined})
  }
  private async load(){
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
      const req=indexedDB.open('aa1.tournaments',1)
      req.onupgradeneeded=()=>{
        for(const name of ['event','films','stars'])req.result.createObjectStore(name)
      }
      req.onsuccess=()=>resolve(req.result)
      req.onerror=req.onblocked=()=>reject(Error('无法打开本机赛事记录'))
    })
    db.onversionchange=()=>db.close()
    this.db=db
    const tx=db.transaction(['event','stars'])
    const current=tx.objectStore('event').get('current')
    const clips=tx.objectStore('stars').getAll()
    await done(tx)
    this.current=current.result
    for(const h of clips.result as Highlight[])this.stars.set(h.id,h)
  }
  async read(id:string):Promise<Blob>{
    let film=this.memory.get(id)
    if(this.db){
      const tx=this.db.transaction('films'),request=tx.objectStore('films').get(id)
      await done(tx)
      film=request.result
    }
    if(!film)throw Error('本机没有这局录像')
    return film
  }
  async save(next:Cup,record?:{id:string,film:Blob}){
    const before=this.current
    if(this.db){
      // Commit the score and its replay together. An old tab cannot
      // overwrite a newer result, nor can a half-written leg advance a cup.
      const tx=this.db.transaction(['event','films'],'readwrite')
      const event=tx.objectStore('event'),films=tx.objectStore('films')
      const req=event.get('current')
      let stale=false
      req.onsuccess=()=>{
        const live=req.result as Cup|undefined
        if(live?.id!==before?.id||live?.revision!==before?.revision){
          stale=true;tx.abort();return
        }
        if(!record)films.clear()
        else films.put(record.film,record.id)
        event.put(next,'current')
      }
      try{await done(tx)}catch(e){
        if(stale)throw Error('另一个页面已经更新比赛，请刷新查看最新赛程')
        throw e
      }
    }else if(record)this.memory.set(record.id,record.film)
    else this.memory.clear()
    this.current=next
  }
  async star(h:Highlight,remove=false){
    if(this.db){
      const tx=this.db.transaction('stars','readwrite'),store=tx.objectStore('stars')
      if(remove)store.delete(h.id)
      else store.put(h,h.id)
      await done(tx)
    }
    if(remove)this.stars.delete(h.id)
    else this.stars.set(h.id,h)
  }
}
function done(tx:IDBTransaction){
  return new Promise<void>((resolve,reject)=>{
    tx.oncomplete=()=>resolve()
    tx.onabort=()=>reject(Error(tx.error?.name==='QuotaExceededError'?'本机存储空间不足，无法保存本局':'本机赛程存取失败，请刷新后重试'))
  })
}
