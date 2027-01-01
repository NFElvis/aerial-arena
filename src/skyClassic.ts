import {readSky,saveSky,switchArena} from './skyOptions.ts'
import type {SkyDirection} from './skyDirection.ts'

// Keep local preference in both offline files. Building the unmodified
// competition page does not install these controls.
export function classicPanel(cursor:SkyDirection,link:URLSearchParams){
  const get=(id:string)=>document.getElementById(id) as HTMLInputElement
  const {enabled,protect,sensitivity,raw}=readSky(link)
  const floor=get('lowAssist'),sens=get('sens'),device=get('rawMouse')
  const field=document.createElement('p')
  field.className='row'
  field.innerHTML='<span>环视指向<small>大幅拉动可看向后半球。白圈指示目标方向，尖角朝向真实机头。中键回中。</small></span><input type="checkbox" id="orbit121" aria-label="环视指向">'
  floor.closest('.row')!.before(field)
  const orbit=get('orbit121')
  floor.checked=protect;sens.min='.4';sens.value=String(sensitivity)
  device.checked=raw;orbit.checked=enabled
  const options=()=>({enabled:orbit.checked,protect:floor.checked,sensitivity:+sens.value,raw:device.checked})
  const update=()=>{
    if(cursor.enabled!==orbit.checked)cursor.reset()
    cursor.enabled=orbit.checked
    cursor.protect=floor.checked
    saveSky(options())
  }
  for(const b of [orbit,floor,sens,device])b.addEventListener('change',update)
  const back=document.createElement('button')
  back.id='toArena121'
  back.title='返回总机库，切换编队对战或余烬'
  back.setAttribute('aria-label','返回总机库')
  back.innerHTML='<svg><use href="#arrow"/></svg><span>总机库</span>'
  document.getElementById('guide')!.before(back)
  const home=()=>switchArena('../苍穹竞技场.html',options(),{mode:'classic'})
  back.onclick=home
  const exit=document.createElement('button')
  exit.id='exitArena121'
  exit.innerHTML='<svg aria-hidden="true"><use href="#arrow"/></svg>返回总机库'
  const log=document.createElement('button')
  log.id='trace121';log.hidden=true;log.textContent='导出白圈记录'
  document.querySelector('#paused .quit')!.after(exit,log)
  exit.onclick=home
  document.title='苍穹竞技场 · R12.1 经典飞行'
  update()
}
