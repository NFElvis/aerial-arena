import {collection,collectionNames,songMeta,type Song} from './featuredMusic.ts'

const css=`
#battleDeck #battleList13{margin-top:.65em;border-top:1px solid #c3ddee24}
#battleDeck #battleList13 summary{display:flex;align-items:center;gap:.52em;list-style:none;
  cursor:pointer;color:#e4edf3;font:550 .94em/1.45 var(--sans);padding:.73em .15em .05em;letter-spacing:.025em}
#battleList13 summary::-webkit-details-marker{display:none}
#battleList13 summary:before{content:"";width:.39em;height:.39em;border:solid currentColor;
  border-width:1px 1px 0 0;transform:rotate(45deg);margin:0 .14em}
#battleList13[open] summary:before{transform:rotate(135deg)}
#battleList13 summary span{margin-left:auto;font-size:.92em;color:#b8c9d6}
#battleList13[data-active=true] summary span{color:#ffb584}
#battleDeck #battleList13 button{min-height:0;padding:0;font-size:.94em;letter-spacing:.02em;
  border:1px solid transparent;background:#d8ebff0c;border-radius:3px;height:2.16em}
#battleDeck #battleList13 button:disabled{opacity:.28}
#battleDeck #battleList13 button:enabled:hover{background:#ffaf7320;border-color:#ffa66d6b}
#battleDeck #battleList13 :focus-visible{outline:2px solid #ffaf7e;outline-offset:-2px}
#battleDeck #battleList13 #battleUse13{width:100%;margin:.72em 0 .42em;color:#ffc098;background:#ffb67512}
#battleRows13{max-height:min(17em,37vh);overflow:auto;overscroll-behavior:contain;
  scrollbar-width:thin;scrollbar-color:#c0d4e244 transparent}
#battleRows13 [data-song]{display:flex;align-items:center;gap:.21em;padding:.15em .25em;min-height:2.51em;
  border-left:2px solid transparent}
#battleRows13 [data-song]:has(input:checked){background:#6b9bc91c;border-color:#ffac74}
#battleRows13 [data-song]:hover{background:#94c7ed20}
#battleDeck #battleRows13 label{display:flex;align-items:center;gap:.58em;cursor:pointer;
  min-width:0;flex:1;height:2.3em;margin:0 .1em;font:450 .94em/1.3 var(--sans);letter-spacing:0}
#battleDeck #battleRows13 input{appearance:auto;padding:0;flex:none;cursor:pointer;
  accent-color:#ff9b5a;margin:0;width:1.06em;height:1.06em}
#battleDeck #battleRows13 input:before{content:none}
#battleRows13 b{font:500 .87em var(--digits);color:#ffbf94;font-variant-numeric:tabular-nums}
#battleRows13 span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#battleDeck #battleList13 [data-move]{flex:none;width:2.18em;color:#e0edf7}
#battleRows13 [data-move] svg{width:1.1em;height:1.1em;fill:none;stroke:currentColor;stroke-width:1.5}
#battleRows13 [data-move="1"] svg{transform:rotate(180deg)}
@media(pointer:coarse){#battleDeck #battleRows13 label,#battleDeck #battleList13 button{min-height:34px}
  #battleDeck #battleList13 [data-move]{width:34px}}
`

// Store identifiers only. The catalog owns all names, URLs and file data.
function parseList(raw:string){
  try{
    const p=JSON.parse(raw)
    if(Array.isArray(p?.ids))return {ids:new Set<string>(p.ids),active:p.active===true}
  }catch{/* A malformed preference must not block the hangar. */}
  return {ids:new Set<string>(),active:false}
}

export function battleList13(host:HTMLElement,raw:string,changed:()=>void){
  const saved=parseList(raw)
  let active=saved.active,tracks:Song[]=[],catalog:Song[]=[]
  const sheet=document.createElement('style')
  sheet.textContent=css
  const box=document.createElement('details')
  box.id='battleList13'
  box.innerHTML='<summary>自选歌单<span></span></summary><button type="button" id="battleUse13"></button>'+
    '<div id="battleRows13" role="group" aria-label="战斗曲目"></div>'
  host.append(sheet,box)
  const rows=box.querySelector<HTMLElement>('#battleRows13')!,use=box.querySelector('button')!
  function draw(){
    const chosen=new Set(tracks)
    box.dataset.active=String(active)
    box.querySelector('summary span')!.textContent=tracks.length?
      tracks.length+' 首 · '+(active?'已启用':'未启用'):'选择曲目'
    use.hidden=!tracks.length
    use.textContent=active?'停用自选歌单':'启用自选歌单'
    const all=[...tracks,...catalog.filter(song=>!chosen.has(song))]
    rows.replaceChildren(...all.map((song,i)=>{
      const row=document.createElement('div'),label=document.createElement('label')
      row.dataset.song=song.id
      const mark=document.createElement('input'),title=document.createElement('span')
      mark.type='checkbox';mark.checked=chosen.has(song)
      const group=collection(song)
      title.textContent=song.name+(song.saved?'':'（仅本页）')
      label.title=(group==='imported'?'手动导入':collectionNames[group])+' · '+song.name+' · '+songMeta(song)
      mark.onchange=()=>{
        if(mark.checked){
          if(!tracks.length)active=true
          tracks.push(song)
        }else{
          tracks.splice(i,1)
          if(!tracks.length)active=false
        }
        update(song)
      }
      label.append(mark)
      row.append(label)
      if(mark.checked){
        const num=document.createElement('b')
        num.textContent=String(i+1).padStart(2,'0')
        label.append(num)
        for(const by of [-1,1]){
          const move=document.createElement('button')
          move.type='button';move.dataset.move=String(by)
          move.title=(by<0?'上移 ':'下移 ')+song.name
          move.setAttribute('aria-label',move.title)
          move.disabled=!tracks[i+by]
          move.innerHTML='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8l5-5 5 5M8 3v11"/></svg>'
          move.onclick=()=>{
            tracks.splice(i,1);tracks.splice(i+by,0,song)
            update(song,by)
          }
          row.append(move)
        }
      }
      label.append(title)
      return row
    }))
  }
  function update(song?:Song,by?:number){
    draw();changed()
    if(!song)return
    const row=Array.from(rows.children).find(r=>(r as HTMLElement).dataset.song===song.id)
    const focus=row?.querySelector<HTMLElement>('[data-move="'+by+'"]:enabled')??row?.querySelector('input')
    focus?.focus({preventScroll:true})
    if(by)focus?.scrollIntoView({block:'nearest'})
  }
  use.onclick=()=>{active=!active;update()}
  return {
    get queue(){return active?tracks:undefined},
    // Resolve private picks only after the asynchronous sources have loaded.
    get needsCatalog(){return [...saved.ids].some(id=>typeof id==='string'&&!id.startsWith('score:'))},
    options(songs:Song[]){
      const ids=catalog.length?tracks.map(song=>song.id):[...saved.ids]
      catalog=songs
      const byId=new Map(songs.map(song=>[song.id,song]))
      tracks=ids.flatMap(id=>byId.get(id)??[])
      if(!tracks.length)active=false
      draw()
    },
    reset(){active=false;draw()},
    serialize(){
      const ids=tracks.filter(song=>song.saved).map(song=>song.id)
      return JSON.stringify({active:active&&ids.length>0,ids})
    }
  }
}
