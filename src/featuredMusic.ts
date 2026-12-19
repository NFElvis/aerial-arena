import {publicSite} from './publicSite.ts'
import type {LocalSong} from './localMusic.ts'

const types={mp3:'audio/mpeg',m4a:'audio/mp4',flac:'audio/flac',wav:'audio/wav'}
export type PickInfo={key:string,name:string,title:string,album:string,duration:number,trim?:number,format?:keyof typeof types}
export const collectionNames={lobby:'内置 · 大厅',battle:'内置 · 战斗',personal:'本机精选'}
export type Featured=PickInfo&{id:string,saved:true,group:keyof typeof collectionNames}
export type Song=Featured|LocalSong

// Masters stay byte-identical. Match the three in-flight recordings at
// approximately -17 LUFS before the player's own volume fader.
const originalSoundtrack=[
  {key:'field-of-dreams',group:'lobby',title:'梦之原野 · The Field Of Dreams',duration:84.64,
    file:'the_field_of_dreams.mp3',format:'mp3',trim:1},
  {key:'col-legno',group:'battle',title:'弓背击弦 · Col Legno',duration:71.93,
    file:'col_legno.flac',format:'flac',trim:.68},
  {key:'battle-theme-a',group:'battle',title:'交锋 · Battle Theme A',duration:95.90,
    file:'battleThemeA.mp3',format:'mp3',trim:.46},
  {key:'better-future',group:'battle',title:'为明天而战 · Fight for Better Future',duration:68.13,
    file:'fight_for_better_future.wav',format:'wav',trim:.66}
] as const
export const siteScore=[
  {key:'horizons',group:'lobby',title:'天际线 · Horizons',duration:293.41,file:'horizons.mp3',format:'mp3',trim:.72},
  {key:'terminus',group:'battle',title:'终点 · Terminus',duration:263.44,file:'terminus.mp3',format:'mp3',trim:.72},
  {key:'simulacra',group:'battle',title:'幻象 · Simulacra',duration:234.34,file:'simulacra.mp3',format:'mp3',trim:.70}
] as const
// The first entry in each group is the initial pick and the reset target.
export const tracksFor=(site:boolean)=>site?[...siteScore,...originalSoundtrack]:originalSoundtrack
export const soundtrack=tracksFor(publicSite)
export const builtins:Featured[]=soundtrack.map(row=>({
  ...row,id:'score:'+row.key,name:row.title,album:siteScore.some(extra=>extra.key===row.key)?'Scott Buckley · CC BY 4.0':'OpenGameArt · CC0',saved:true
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

export async function loadFeatured(){
  if(publicSite)return []
  try{
    const local=document.getElementById('flight-collection')
    if(local)return featuredTracks(JSON.parse(local.textContent||'[]'))
    if(location.protocol==='http:'&&location.hostname==='127.0.0.1'){
      const response=await fetch('/flight-music/catalog',{mode:'same-origin',redirect:'error',signal:AbortSignal.timeout(15000)})
      if(response.ok)return featuredTracks(await response.json())
    }
  }catch{/* Portable builds retain the regular file picker. */}
  return []
}

// On the local server stream only the current selection. A private offline
// copy instead carries opaque data blocks, decoded on first use of each file.
export function featuredURL(key:string,format:keyof typeof types='mp3',bundled=false){
  if(!/^[a-z0-9-]{1,40}$/.test(key)||!Object.hasOwn(types,format))throw Error('Invalid local track')
  const block=document.getElementById((bundled?'score-':'track-')+key)
  const data=block?.textContent
  const remote=bundled?block?.dataset?.src:undefined
  if(!data&&remote&&publicSite){
    const entry=soundtrack.find(row=>row.key===key&&row.format===format)
    if(!entry||remote!=='./media/bgm/'+entry.file)throw Error('Invalid static soundtrack path')
    const url=new URL(remote,document.baseURI)
    if(url.origin!==location.origin)throw Error('Static soundtrack must share the page origin')
    return url.href
  }
  if(!data&&bundled)throw Error('Missing built-in track')
  if(!data&&publicSite)throw Error('No private library on this site')
  if(!data)return '/flight-music/'+key+'.'+format
  const chunks:BlobPart[]=[]
  for(let start=0;start<data.length;start+=1048576){
    const binary=atob(data.slice(start,start+1048576)),bytes=new Uint8Array(binary.length)
    for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i)
    chunks.push(bytes)
  }
  return URL.createObjectURL(new Blob(chunks,{type:types[format]}))
}
