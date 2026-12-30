import type {Tape} from './types.ts'
export type Entry={date:number,record:Tape}
let connection:Promise<IDBDatabase>|undefined
function db(){
  return connection??=new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open('aerial-raid-library-v1',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('sorties',{keyPath:'date'})
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
}
export async function list(){
  const store=(await db()).transaction('sorties').objectStore('sorties')
  return new Promise<Entry[]>((resolve,reject)=>{
    const q=store.getAll()
    q.onsuccess=()=>resolve(q.result.reverse())
    q.onerror=()=>reject(q.error)
  })
}
export async function archive(record:Tape){
  const date=Date.now()
  const tx=(await db()).transaction('sorties','readwrite')
  const store=tx.objectStore('sorties')
  store.put({date,record})
  const keys=store.getAllKeys()
  keys.onsuccess=()=>{for(const k of keys.result.slice(0,-8))store.delete(k)}
  await new Promise<void>((resolve,reject)=>{
    tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)
  })
}
export function download(record:Tape){
  const url=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:'application/json'}))
  const a=document.createElement('a')
  a.href=url;a.download='苍穹竞技场-'+(record.config.rules??'R1')+'-'+record.config.seed+'-'+record.ticks+'.raid.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(url),5000)
}
