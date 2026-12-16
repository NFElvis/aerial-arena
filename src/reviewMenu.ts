import {cameras,cameraChoices,endingChoices} from './replayTools.ts'

type Picker='cam'|'endCam'
type Selection={camera:number,solo:boolean,won?:boolean,flight?:boolean}
export function reviewMenu(select:(kind:Picker,value:number)=>void){
  const root=document.getElementById('reviewMenu')!,list=document.getElementById('choices')!
  const title=document.getElementById('pickerTitle')!
  let anchor:HTMLElement|undefined
  function close(restore=false){
    if(!anchor)return
    anchor.setAttribute('aria-expanded','false')
    if(restore)anchor.focus({preventScroll:true})
    anchor=undefined
    root.hidden=true
  }
  function place(){
    if(!anchor)return
    const a=anchor.getBoundingClientRect()
    const bar=anchor.closest('#bar,#endReview')!.getBoundingClientRect()
    const spaceUp=bar.top-14,spaceDown=innerHeight-bar.bottom-14
    const center=Math.max(spaceUp,spaceDown)<196||!a.width
    root.style.maxHeight=(center?innerHeight-20:Math.max(spaceUp,spaceDown))+'px'
    const w=root.offsetWidth,h=root.offsetHeight
    const x=center?(innerWidth-w)*.5:a.left+(a.width-w)*.5
    root.style.left=Math.max(8,Math.min(innerWidth-w-8,x))+'px'
    root.style.top=(center?(innerHeight-h)*.5:spaceUp>spaceDown?bar.top-h-7:bar.bottom+7)+'px'
  }
  function open(kind:Picker,state:Selection){
    const source=document.getElementById(kind)!
    if(anchor===source){close(true);return}
    close()
    anchor=source
    anchor.setAttribute('aria-expanded','true')
    const current=state.camera
    const values=kind==='cam'?cameraChoices(state.solo):endingChoices(!!state.won,!!state.flight)
    title.textContent=kind==='cam'?'选择视角':'终场视角'
    list.replaceChildren()
    for(const value of values){
      const option=document.createElement('button')
      option.type='button'
      option.setAttribute('role','menuitemradio')
      option.setAttribute('aria-checked',String(value===current))
      option.tabIndex=value===current?0:-1
      const [,name,hint,icon]=cameras[value]
      option.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icon+'"/></svg><span>'+name+'<small>'+hint+'</small></span>'
      option.setAttribute('aria-label',name)
      option.title=hint
      option.onclick=()=>{close();select(kind,value)}
      list.append(option)
    }
    root.hidden=false;root.scrollTop=0
    place()
    const active=list.querySelector<HTMLElement>('[aria-checked=true]')??list.querySelector('button')!
    active.focus({preventScroll:true})
    active.scrollIntoView({block:'nearest'})
  }
  function key(e:KeyboardEvent){
    if(!anchor)return false
    if(e.code==='Escape'||e.code==='Tab'){close(true);return true}
    const items=Array.from(list.querySelectorAll('button'))
    const i=items.indexOf(document.activeElement as HTMLButtonElement)
    if(e.code==='Enter'||e.code==='Space'||e.code==='NumpadEnter'){
      if(!e.repeat)(document.activeElement as HTMLElement)?.click()
      return true
    }
    const cols=2
    const step=({ArrowLeft:-1,ArrowRight:1,ArrowUp:-cols,ArrowDown:cols} as Record<string,number>)[e.code]
    if(!step&&e.code!=='Home'&&e.code!=='End'){close();return false}
    const index=e.code==='Home'?0:e.code==='End'?items.length-1:(i+step+items.length)%items.length
    items[index].focus()
    return true
  }
  document.getElementById('closePicker')!.onclick=()=>close(true)
  document.addEventListener('pointerdown',e=>{
    if(anchor&&!root.contains(e.target as Node)&&!anchor.contains(e.target as Node))close()
  },true)
  window.addEventListener('resize',()=>close())
  window.addEventListener('blur',()=>close())
  return {open,close,key,get active(){return !!anchor}}
}
