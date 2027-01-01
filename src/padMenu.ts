// Menus can use a standard controller even when flying with the mouse.
// Sample outside the simulation so pause, loading and replay share edges.
type Command='Enter'|'Escape'|'Start'|'Previous'|'Next'|'ArrowLeft'|'ArrowRight'|'ArrowUp'|'ArrowDown'
type Direction=Extract<Command,`Arrow${string}`>
// A lower release threshold prevents chatter at the dead zone. Retain the
// current axis through the diagonal until the other axis clearly wins.
function stickDirection([x,y]:readonly number[],previous?:Direction):Direction|undefined{
  const along=previous==='ArrowLeft'?-x:previous==='ArrowRight'?x:previous==='ArrowUp'?-y:y
  const across=previous==='ArrowLeft'||previous==='ArrowRight'?y:x
  if(previous&&along>=.35&&Math.abs(across)<along+.18)return previous
  if(Math.max(Math.abs(x),Math.abs(y))>=.55)
    return Math.abs(x)>Math.abs(y)?x<0?'ArrowLeft':'ArrowRight':y<0?'ArrowUp':'ArrowDown'
}
function command(p:Gamepad,stick?:Direction):Command|undefined{
  const down=(i:number)=>p.buttons[i]?.pressed
  if(down(9))return 'Start'
  if(down(1))return 'Escape'
  if(down(0))return 'Enter'
  if(down(4))return 'Previous'
  if(down(5))return 'Next'
  if(down(12))return 'ArrowUp'
  if(down(13))return 'ArrowDown'
  if(down(14))return 'ArrowLeft'
  if(down(15))return 'ArrowRight'
  return stick
}

export class MenuPad{
  private index=-1
  private held?:Command
  private stick?:Direction
  private repeat=0
  private waiting=true
  private screen=''
  poll(p:Gamepad|null|undefined,screen:string,now:number){
    if(!p||p.index!==this.index||screen!==this.screen){
      this.index=p?.index??-1
      this.screen=screen
      this.stick=undefined
      this.waiting=true
    }
    this.stick=p&&screen&&screen!=='flight'?stickDirection(p.axes,this.stick):undefined
    const key=screen==='flight'?(p?.buttons[9]?.pressed?'Start':undefined):p&&command(p,this.stick)
    if(!key){this.waiting=false;this.held=undefined;return}
    if(this.waiting)return
    if(this.held&&!this.held.startsWith('Arrow')&&key.startsWith('Arrow')){
      this.waiting=true
      return
    }
    if(key!==this.held){
      this.held=key
      this.repeat=now+380
      return key
    }
    if(key.startsWith('Arrow')&&now>=this.repeat){
      this.repeat=now+135
      return key
    }
  }
}

const get=(id:string)=>document.getElementById(id)!
const press=(node:HTMLElement,key:string)=>node.dispatchEvent(new KeyboardEvent('keydown',{key,code:key,bubbles:true,cancelable:true}))
const controls=(root:HTMLElement)=>Array.from(root.querySelectorAll<HTMLElement>(
  'button:enabled,input:enabled:not([type=file]),select:enabled,summary,a[href],[role=slider],#bindList div'
)).filter(el=>el.getClientRects().length&&!el.closest('[hidden],[inert]')&&getComputedStyle(el).visibility==='visible')
const preferred='#aceList [aria-pressed=true],.launchList [aria-current=true],#mapChoices [aria-pressed=true],.prepTabs [aria-pressed=true],.settingTabs [aria-pressed=true],#bindGroups [aria-pressed=true],#toggle,#resume,.conditionGraph'
function focus(el:HTMLElement){
  el.focus({preventScroll:true})
  el.scrollIntoView({block:'nearest',inline:'nearest'})
}
function shift<T extends HTMLElement>(items:T[],from:T,by:number){
  return items[(items.indexOf(from)+by+items.length)%items.length]
}

// The roster reflows from three columns to two on narrow screens. Follow
// the visible grid so a down press moves one row at a time.
function moveInLobby(items:HTMLElement[],from:HTMLElement,key:Direction){
  const across=key==='ArrowLeft'||key==='ArrowRight'
  const dir=key==='ArrowLeft'||key==='ArrowUp'?-1:1
  const box=from.getBoundingClientRect()
  let best=Infinity,next=from
  for(const item of items){
    const target=item.getBoundingClientRect()
    const gap=across?(dir>0?target.left-box.right:box.left-target.right):
      dir>0?target.top-box.bottom:box.top-target.bottom
    if(gap< -1)continue
    const offset=across?Math.abs(box.top+box.height/2-target.top-target.height/2):
      Math.abs(box.left+box.width/2-target.left-target.width/2)
    const miss=offset-(across?target.height:target.width)/2
    const score=gap+Math.max(0,miss)*2+offset*.22
    if(score<best){best=score;next=item}
  }
  focus(next)
}

function adjust(el:HTMLElement,by:number){
  if(el instanceof HTMLInputElement&&el.type==='range'){
    el.stepUp(by*(el.id==='slider'?60:1))
  }else if(el instanceof HTMLSelectElement){
    const options=Array.from(el.options).filter(o=>!o.disabled)
    if(!options.length)return true
    el.selectedIndex=shift(options,el.selectedOptions[0],by).index
  }else return false
  el.dispatchEvent(new Event('input',{bubbles:true}))
  el.dispatchEvent(new Event('change',{bubbles:true}))
  return true
}

// Use the existing buttons, including their disabled states, drafts and
// return targets. Synthetic keydown alone cannot activate native controls.
export function navigate(screen:string,key?:Command){
  if(key==='Start'){
    if(['flight','bar','paused'].includes(screen))press(document.body,'Escape')
    return
  }
  if(!screen||screen==='flight')return
  if(key==='Escape'){
    if(screen==='bar'&&!get('backLive').hidden)get('backLive').click()
    else press(document.body,'Escape')
    return
  }
  const root=get(screen),items=controls(root)
  if(!items.length)return
  const current=document.activeElement as HTMLElement
  const el=items.includes(current)?current:items.find(b=>b.matches(preferred))??items[0]
  if(el!==current)focus(el)
  if(!key)return
  const by=key==='Previous'||key==='ArrowLeft'||key==='ArrowUp'?-1:1
  if(screen==='cup'&&el instanceof HTMLSelectElement&&(key==='ArrowLeft'||key==='ArrowRight')){adjust(el,by);return}
  if((screen==='match'||screen==='cup')&&key!=='Enter'&&key!=='Previous'&&key!=='Next')return moveInLobby(items,el,key)
  if(screen==='skyBay'){
    if(key==='Previous'||key==='Next'){
      root.querySelector<HTMLButtonElement>('#skyPhases [aria-pressed=false]')?.click()
      return
    }
    if(el.closest('#skyList')){
      if(key==='ArrowLeft')return focus(get('skyBack'))
      if(key==='ArrowRight')return focus(get('skyLaunch'))
      press(el,key)
      return
    }
  }
  if(screen==='aceBay'&&(key==='Previous'||key==='Next')){
    root.querySelector<HTMLButtonElement>('#aceClasses [aria-pressed=false]')?.click()
    return
  }
  if(screen==='aceBay'&&el.closest('#aceList')){
    if(key==='ArrowLeft')return focus(get('leaveAces'))
    if(key==='ArrowRight')return focus(get('aceLaunch'))
    press(el,key)
    return
  }
  if(key==='Previous'||key==='Next'){
    const tabs=items.filter(b=>b.matches('.prepTabs button,.settingTabs button,#bindGroups button,#watchModes [aria-pressed]'))
    const selected=tabs.find(b=>b.matches('[aria-pressed=true]'))
    if(selected){const next=shift(tabs,selected,by);next.click();focus(next)}
    return
  }
  const horizontal=key==='ArrowLeft'||key==='ArrowRight'
  if(el.matches('#mapChoices button:last-child')&&key==='ArrowDown')return focus(get('randomMap'))
  const arrow=key==='ArrowUp'||key==='ArrowDown'
  if(screen==='reviewMenu'||el.matches('#mapChoices button')||
    (arrow&&el.matches('.launchList button,#launchDuel,#acesBtn'))||
    (screen==='paused'&&!horizontal&&key!=='Enter')||(el.matches('.conditionGraph')&&(horizontal||key==='Enter'))){
    press(el,key)
    return
  }
  if(key==='Enter'){
    el.click()
    // Clear disables itself and every socket. A quantity limit only
    // disables the +/- button, so stay with that part.
    if(el.matches(':disabled')){
      const fallback=el.matches('.clearPack')?root.querySelector<HTMLElement>('.packPresets button'):
        el.closest('.packRow')?.querySelector<HTMLElement>('.partInfo')
      if(fallback)focus(fallback)
    }
    return
  }
  if(horizontal&&adjust(el,by))return
  if(screen==='lobby'&&horizontal){
    if(el.closest('.launchList')&&by>0)return focus(get('settingsButton'))
    if(el.id==='settingsButton'&&by<0)return focus(root.querySelector('.launchList [aria-current=true]')!)
  }
  // Vertical motions skip the rest of a horizontal row. Horizontal motions
  // follow tab order, reaching each preset, option and quantity button.
  const row='.packMeter,.packPresets,.packPages,.packRow,.prepTabs,.settingTabs,#bindGroups,.choices,.prepOptions,.formations'
  let next=shift(items,el,by)
  if(!horizontal){
    const group=el.closest(row)
    while(group&&group.contains(next)&&next!==el)next=shift(items,next,by)
    const target=next.closest(row)
    if(target){
      const peers=items.filter(b=>target.contains(b))
      // Disabled +/- controls drop out of the list. Preserve the action
      // rather than the index, so moving down never turns a minus into a plus.
      const sameAction=el.matches('.sub')?'.sub':el.matches('.plus')?'.plus':'.partInfo'
      next=target.matches('.packRow')?peers.find(b=>b.matches(sameAction))??peers[0]:
        peers.find(b=>b.matches('#bindGroups [aria-pressed=true],.prepTabs [aria-pressed=true],.packPages [aria-pressed=true]'))??peers[0]
    }
    if(el.closest('.piloting')&&next.closest('.piloting')&&
      el.getBoundingClientRect().left!==next.getBoundingClientRect().left)
      next=shift(items,next,by)
  }
  focus(next)
}

// Scoped roster menus live in the same document as the original hangar.
// Reuse focus, visibility, selection and scroll behavior across both.
export function navigateRoster(root:HTMLElement,current:Element|null,key:Command){
  const items=controls(root)
  if(!items.length)return
  const active=items.find(i=>i===current)
  const el=active??items.find(b=>b.matches('.hot,#resume,#pilot'))??items[0]
  if(!active)focus(el)
  if(key==='Enter'){el.click();return}
  const dir=key==='Previous'||key==='ArrowLeft'||key==='ArrowUp'?-1:1
  if((key==='ArrowLeft'||key==='ArrowRight')&&adjust(el,dir))return
  if(key==='Previous'||key==='Next')focus(shift(items,el,dir))
  else if(key.startsWith('Arrow'))moveInLobby(items,el,key as Direction)
}
