// Headless Chrome can still move the Windows cursor when a game captures
// or releases it. Install this before navigation, on every test document.
// The real player page keeps its normal pointer-lock implementation.
export async function windowedPage(browser,options){
  const page=await browser.newPage(options)
  await page.addInitScript(()=>{
    Object.defineProperty(Element.prototype,'requestPointerLock',{
      value:undefined,writable:false,configurable:false
    })
  })
  return page
}
