export type PickInfo={key:string,name:string,title:string,album:string,scene:string,duration:number,trim?:number}
export type Featured=PickInfo&{id:string,saved:true}

export function featuredTracks(rows:PickInfo[]):Featured[]{
  if(!Array.isArray(rows))return []
  return rows.filter(t=>t&&typeof t.key==='string'&&/^[a-z0-9-]{1,40}$/.test(t.key)&&
    Number.isFinite(t.duration)&&t.duration>0&&t.duration<=1200&&
    [t.name,t.title,t.scene,t.album].every(x=>typeof x==='string'&&x.length>0&&x.length<100))
    .map(t=>({...t,id:'pick:'+t.key,saved:true}))
}

export async function loadFeatured(){
  try{
    const local=document.getElementById('flight-collection')
    if(local)return featuredTracks(JSON.parse(local.textContent||'[]'))
    if(location.protocol==='http:'&&location.hostname==='127.0.0.1'){
      const response=await fetch('/flight-music/catalog',{mode:'same-origin',redirect:'error',signal:AbortSignal.timeout(4500)})
      if(response.ok)return featuredTracks(await response.json())
    }
  }catch{/* Portable builds retain the regular file picker. */}
  return []
}

// On the local server stream only the current selection. A private offline
// copy instead carries opaque data blocks, decoded on first use of each file.
export function featuredURL(key:string){
  if(!/^[a-z0-9-]{1,40}$/.test(key))throw Error('Invalid local track')
  const data=document.getElementById('track-'+key)?.textContent
  if(!data)return '/flight-music/'+key+'.mp3'
  const binary=atob(data),bytes=new Uint8Array(binary.length)
  for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i)
  return URL.createObjectURL(new Blob([bytes],{type:'audio/mpeg'}))
}
