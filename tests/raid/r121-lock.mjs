// Synthetic lock for reproducible hostile-event tests. No OS mouse capture,
// desktop interaction or app changes. The regular browser test can separately
// exercise native headless lock, without mixing real mouse reports with the script.
export async function isolateMotion(page,virtual){
 await page.addInitScript(fake=>{
   if(!new URLSearchParams(location.search).has('capture'))return
   for(const type of ['pointermove','mousemove'])window.addEventListener(type,event=>{
     if(event.isTrusted&&document.pointerLockElement)event.stopImmediatePropagation()
   },true)
   if(!fake)return
   let element=null
   Object.defineProperty(document,'pointerLockElement',{get:()=>element})
   function change(el){
     element=el
     const e=new Event('pointerlockchange')
     window.lastCapture121=e.timeStamp
     document.dispatchEvent(e)
   }
   Element.prototype.requestPointerLock=async function(){change(this)}
   document.exitPointerLock=()=>change(null)
 },virtual)
}
