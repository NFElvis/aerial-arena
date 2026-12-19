// Keep a weapon and its count together, even in Chinese line breaking.
// Text content stays identical to the short name in the loadout screen.
export function kitLabel(target:HTMLElement,label:string){
  const items=label.split(' · ').flatMap((part,i)=>{
    const item=document.createElement('span')
    item.textContent=part
    item.style.whiteSpace='nowrap'
    return i?[' · ',item]:[item]
  })
  target.replaceChildren(...items)
}
