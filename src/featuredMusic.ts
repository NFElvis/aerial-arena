import {publicSite} from './publicSite.ts'
import type {LocalSong} from './localMusic.ts'

const types={mp3:'audio/mpeg',m4a:'audio/mp4',flac:'audio/flac',wav:'audio/wav'}
export type PickInfo={key:string,name:string,title:string,album:string,duration:number,trim?:number,format?:keyof typeof types}
export const collectionNames={lobby:'内置 · 大厅',battle:'内置 · 战斗',personal:'本机精选'}
export type Featured=PickInfo&{id:string,saved:true,group:keyof typeof collectionNames}
export type Song=Featured|LocalSong

// One ordered list for both builds, both selectors and the preview server.
// Each group's first track is its default. Trim only applies during playback.
const buckley='Scott Buckley · CC BY 4.0',openGameArt='OpenGameArt · CC0'
export const soundtrack=[
  {key:'horizons',group:'lobby',album:buckley,title:'天际线 · Horizons',duration:293.41,
    file:'horizons.mp3',format:'mp3',trim:.72},
  {key:'field-of-dreams',group:'lobby',album:openGameArt,title:'梦之原野 · The Field Of Dreams',duration:84.64,
    file:'the_field_of_dreams.mp3',format:'mp3',trim:1},
  {key:'terminus',group:'battle',album:buckley,title:'终点 · Terminus',duration:263.44,
    file:'terminus.mp3',format:'mp3',trim:.72},
  {key:'simulacra',group:'battle',album:buckley,title:'幻象 · Simulacra',duration:234.34,
    file:'simulacra.mp3',format:'mp3',trim:.70},
  {key:'col-legno',group:'battle',album:openGameArt,title:'弓背击弦 · Col Legno',duration:71.93,
    file:'col_legno.flac',format:'flac',trim:.68},
  {key:'battle-theme-a',group:'battle',album:openGameArt,title:'交锋 · Battle Theme A',duration:95.90,
    file:'battleThemeA.mp3',format:'mp3',trim:.46},
  {key:'better-future',group:'battle',album:openGameArt,title:'为明天而战 · Fight for Better Future',duration:68.13,
    file:'fight_for_better_future.wav',format:'wav',trim:.66}
] as const
export const builtins:Featured[]=soundtrack.map(row=>({
  ...row,id:'score:'+row.key,name:row.title,saved:true
}))

// Automatic changes always stay in the same collection, even when a
// private selection is loaded after the game has already started.
export function collection(song:Song){
  return 'group' in song?song.group:'imported'
}
export function playlist(songs:Song[],song?:Song){
  return song?songs.filter(s=>collection(s)===collection(song)):[]
}
export function songMeta(song:Song){
  const seconds=Math.max(1,Math.round(song.duration))
  const source='group' in song?song.album:'手动导入'
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+' · '+source
}

export function featuredTracks(rows:PickInfo[]):Featured[]{
  if(!Array.isArray(rows))return []
  return rows.filter(t=>t&&typeof t.key==='string'&&/^[a-z0-9-]{1,40}$/.test(t.key)&&
    (t.format===undefined||Object.hasOwn(types,t.format))&&Number.isFinite(t.duration)&&t.duration>0&&t.duration<=1200&&
    [t.name,t.title,t.album].every(x=>typeof x==='string'&&x.length>0&&x.length<100))
    .map(t=>({...t,id:'pick:'+t.key,saved:true,group:'personal'}))
}

// Strip the private catalog reader and its route from the public bundle.
const localRoot=publicSite?'':'/flight-music/'
export const loadFeatured=publicSite?async():Promise<Featured[]>=>[]:async()=>{
  try{
    const local=document.getElementById('flight-collection')
    if(local)return featuredTracks(JSON.parse(local.textContent||'[]'))
    if(location.protocol==='http:'&&location.hostname==='127.0.0.1'){
      const response=await fetch(localRoot+'catalog',{mode:'same-origin',redirect:'error',signal:AbortSignal.timeout(15000)})
      if(response.ok)return featuredTracks(await response.json())
    }
  }catch{/* Portable builds retain the regular file picker. */}
  return []
}

// On the local server stream only the current selection. A private offline
// copy instead carries opaque data blocks, decoded on first use of each file.
export function featuredURL(key:string,format:keyof typeof types='mp3',bundled=false){
  if(!/^[a-z0-9-]{1,40}$/.test(key)||!Object.hasOwn(types,format))throw Error('Invalid local track')
  if(publicSite&&!bundled)throw Error('No private library on this site')
  const block=document.getElementById((bundled?'score-':'track-')+key)
  if(publicSite){
    const remote=block?.dataset?.src
    const entry=soundtrack.find(row=>row.key===key&&row.format===format)
    if(!entry||remote!=='./media/bgm/'+entry.file||block?.textContent)throw Error('Invalid static soundtrack path')
    const url=new URL(remote,document.baseURI)
    if(url.origin!==location.origin)throw Error('Static soundtrack must share the page origin')
    return url.href
  }
  const data=block?.textContent
  if(!data&&bundled)throw Error('Missing built-in track')
  if(!data)return localRoot+key+'.'+format
  const chunks:BlobPart[]=[]
  for(let start=0;start<data.length;start+=1048576){
    const binary=atob(data.slice(start,start+1048576)),bytes=new Uint8Array(binary.length)
    for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i)
    chunks.push(bytes)
  }
  return URL.createObjectURL(new Blob(chunks,{type:types[format]}))
}
