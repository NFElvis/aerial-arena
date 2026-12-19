import {imagePaint} from './paint.ts'
import {jetIds,type Airframe} from './fleet.ts'
import {receiveParts,type Bundle,type ParkedParts} from './parkedParts.ts'

declare const PARKED_WORKER:string

type Model={release:()=>void,prepare?:()=>boolean}
type Request={jet:Airframe,team:number}
const key=({jet,team}:Request)=>jet+'-'+team
type Assemble<T>=(id:Airframe,team:number,parts?:ParkedParts)=>T
type Entry<T>={model:T,release:()=>void}

// The current aircraft stays visible until a requested replacement is ready.
// On small devices only a pair is kept. A flight releases the warm entries.
export class ParkedCache<T extends Model>{
  private ready=new Map<string,Entry<T>>()
  private worker?:Worker
  private busy?:string
  private wanted?:Request
  private current?:string
  private deadline=0
  private asleep=false
  private supported=typeof Worker!=='undefined'&&typeof OffscreenCanvas!=='undefined'
  private limit=matchMedia('(pointer:coarse)').matches||((navigator as Navigator&{deviceMemory?:number}).deviceMemory??8)<=4?2:5
  private assemble:Assemble<T>
  private redraw:()=>void
  constructor(assemble:Assemble<T>,redraw:()=>void){
    this.assemble=assemble
    this.redraw=redraw
  }
  get(jet:Airframe,team:number){
    if(this.asleep)return
    this.wanted={jet,team}
    const id=key(this.wanted)
    let entry=this.ready.get(id)
    if(!entry){
      if(this.current&&this.supported){
        this.next()
        if(this.supported)return
      }
      const model=this.assemble(jet,team)
      entry={model,release:()=>model.release()}
    }else if(entry.model.prepare&&!entry.model.prepare()){
      // Keep the old plane pinned until both atlases have reached the GPU.
      this.redraw()
      return
    }
    this.current=id
    this.ready.delete(id)
    this.ready.set(id,entry)
    this.trim()
    this.next()
    return entry.model
  }
  private trim(){
    for(const [id,item] of this.ready){
      if(this.ready.size<=this.limit)break
      if(id===this.current||this.wanted&&id===key(this.wanted))continue
      this.ready.delete(id);item.release()
    }
  }
  private stop(){
    window.clearTimeout(this.deadline)
    if(this.worker){
      this.worker.onmessage=this.worker.onmessageerror=this.worker.onerror=null
      this.worker.terminate()
    }
    this.worker=undefined
    this.busy=undefined
  }
  private fail=()=>{
    this.stop()
    this.supported=false
    this.redraw()
  }
  private next(){
    if(this.busy||this.asleep||!this.supported||!this.wanted)return
    let request:Request|undefined=this.wanted
    if(this.ready.has(key(request))){
      // Warm the neutral fleet first. Red liveries are built on demand.
      const jet=this.ready.size<this.limit?jetIds.find(jet=>!this.ready.has(key({jet,team:0}))):undefined
      request=jet?{jet,team:0}:undefined
    }
    if(!request){this.stop();return}
    try{
      if(!this.worker){
        const url=URL.createObjectURL(new Blob([PARKED_WORKER],{type:'text/javascript'}))
        try{this.worker=new Worker(url,{name:'hangar-models'})}
        finally{URL.revokeObjectURL(url)}
        this.worker.onmessage=this.receive
        this.worker.onerror=this.worker.onmessageerror=this.fail
      }
      this.busy=key(request)
      this.deadline=window.setTimeout(this.fail,6500)
      const paint=imagePaint(request.team)
      this.worker.postMessage(paint?{...request,paint}:request)
    }catch{this.fail()}
  }
  private receive=({data}:MessageEvent<(Bundle&Request)|null>)=>{
    if(!data){this.fail();return}
    const id=key(data)
    if(id!==this.busy||this.asleep)return
    window.clearTimeout(this.deadline)
    this.busy=undefined
    try{
      const model=this.assemble(data.jet,data.team,receiveParts(data))
      this.ready.set(id,{model,release:()=>model.release()})
      this.trim()
      if(this.wanted&&key(this.wanted)===id)this.redraw()
      this.next()
    }catch{
      this.fail()
    }
  }
  suspend(){
    this.asleep=true
    this.stop()
    for(const [id,item] of this.ready)if(id!==this.current){
      this.ready.delete(id)
      item.release()
    }
  }
  resume(){
    this.asleep=false
    this.next()
    this.redraw()
  }
}
