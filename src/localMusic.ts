export type LocalId=`local:${string}`
export const isLocal=(id:unknown):id is LocalId=>typeof id==='string'&&/^local:[0-9a-f]{24}$/.test(id)

// An explicit file pick grants access to a copy in this browser only. Never
// retain a path, treat a filename as markup, or resolve a playlist/remote URL.
export const limits={count:16,each:32*1048576,total:128*1048576,minutes:20}
export const formats='.mp3,.m4a,.aac,.ogg,.oga,.opus,.wav,.flac,.webm'
export type LocalSong={id:LocalId,name:string,file:Blob,duration:number,added:number,saved:boolean}
export function musicName(fileName:string){
  return fileName.replace(/\.[^.]+$/,'').replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,120)||'本地曲目'
}
function audioFormat(header:Uint8Array){
  const tag=String.fromCharCode(...header)
  if(tag.startsWith('RIFF')&&tag.slice(8,12)==='WAVE')return 'audio/wav'
  if(tag.startsWith('OggS'))return 'audio/ogg'
  if(tag.startsWith('fLaC'))return 'audio/flac'
  if(tag.slice(4,8)==='ftyp')return 'audio/mp4'
  if(tag.startsWith('\x1a\x45\xdf\xa3'))return 'audio/webm'
  if(tag.startsWith('ID3'))return 'audio/mpeg'
  if(header[0]===255&&(header[1]&224)===224)return (header[1]&6)===0?'audio/aac':'audio/mpeg'
  return ''
}
export async function audioFile(file:File){
  if(!file.size)throw Error('空文件')
  if(file.size>limits.each)throw Error('单曲超过 32 MiB')
  const suffix=file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
  if(!formats.split(',').includes(suffix))throw Error('不支持的格式')
  const type=audioFormat(new Uint8Array(await file.slice(0,16).arrayBuffer()))
  if(!type)throw Error('无效音频')
  return file.slice(0,file.size,type)
}
function measure(blob:Blob){
  return new Promise<number>((resolve,reject)=>{
    const audio=new Audio(),url=URL.createObjectURL(blob)
    audio.muted=true
    const cleanup=()=>{
      window.clearTimeout(timer)
      audio.onerror=audio.onloadeddata=null
      audio.removeAttribute('src');audio.load();URL.revokeObjectURL(url)
    }
    const fail=()=>{cleanup();reject(Error('浏览器无法解码'))}
    const timer=window.setTimeout(fail,10000)
    audio.onerror=fail
    audio.onloadeddata=()=>{
      const d=audio.duration
      cleanup()
      if(!Number.isFinite(d)||d<.2)reject(Error('时长无效'))
      else if(d>60*limits.minutes)reject(Error('单曲超过 20 分钟'))
      else resolve(d)
    }
    audio.preload='auto';audio.src=url
  })
}

function openStore(){
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open('aa1.music',1)
    let done=false
    const fail=()=>{done=true;window.clearTimeout(timer);reject(Error('存储不可用'))}
    const timer=window.setTimeout(fail,4500)
    request.onupgradeneeded=()=>request.result.createObjectStore('songs',{keyPath:'id'})
    request.onerror=request.onblocked=fail
    request.onsuccess=()=>{
      window.clearTimeout(timer)
      if(done){request.result.close();return}
      request.result.onversionchange=()=>request.result.close()
      resolve(request.result)
    }
  })
}
function run<T>(db:IDBDatabase,mode:IDBTransactionMode,action:(store:IDBObjectStore)=>IDBRequest<T>){
  return new Promise<T>((resolve,reject)=>{
    const tx=db.transaction('songs',mode)
    const request=action(tx.objectStore('songs'))
    tx.oncomplete=()=>resolve(request.result)
    tx.onabort=()=>reject(tx.error)
  })
}
export class MusicLibrary{
  readonly songs=new Map<LocalId,LocalSong>()
  private db?:IDBDatabase
  private opened?:Promise<void>
  get persistent(){return Boolean(this.db)}
  get used(){let size=0;for(const {file} of this.songs.values())size+=file.size;return size}
  open(){
    return this.opened??=this.restore()
  }
  private async restore(){
    try{
      const db=await openStore()
      const rows:LocalSong[]=await run(db,'readonly',store=>store.getAll(undefined,limits.count))
      for(const song of rows.sort((a,b)=>a?.added-b?.added)){
        if(!isLocal(song?.id)||typeof song.name!=='string'||!(song.file instanceof Blob)||
          !song.file.type.startsWith('audio/')||!song.file.size||song.file.size>limits.each||
          this.used+song.file.size>limits.total||!Number.isFinite(song.duration)||
          song.duration<.2||song.duration>limits.minutes*60)continue
        this.songs.set(song.id,{...song,saved:true})
      }
      db.onversionchange=()=>{db.close();this.db=undefined}
      this.db=db
    }catch{/* A restricted browser can still play temporary local songs. */}
  }
  async add(file:File){
    await this.open()
    if(this.songs.size>=limits.count)throw Error('曲库已满')
    if(this.used+file.size>limits.total)throw Error('曲库超过 128 MiB')
    const name=musicName(file.name)
    for(const song of this.songs.values()){
      if(song.name===name&&song.file.size===file.size)throw Error('同名同大小的曲目已存在')
    }
    const audio=await audioFile(file),duration=await measure(audio)
    const key=Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>x.toString(16).padStart(2,'0')).join('')
    const song:LocalSong={id:`local:${key}`,name,file:audio,duration,added:Date.now(),saved:false}
    if(this.db){
      try{await run(this.db,'readwrite',store=>store.add(song));song.saved=true}
      catch{/* Quota failures should not interrupt playback of other tracks. */}
    }
    this.songs.set(song.id,song)
    return song
  }
  async remove(song:LocalSong){
    if(song.saved){
      if(!this.db)throw Error('存储不可用')
      await run(this.db,'readwrite',store=>store.delete(song.id))
    }
    this.songs.delete(song.id)
  }
}
