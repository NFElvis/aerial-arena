// A browser can expose orientation.lock and still reject it. Only the actual
// viewport determines when a phone can show the arena or advance a flight.
type Orientation=ScreenOrientation&{lock?:(direction:'landscape')=>Promise<void>}
export class LandscapeMode{
  readonly mobile:boolean
  blocked:boolean
  private attempted=false
  private pending?:Promise<boolean>
  private readonly orientation?:Orientation
  private readonly win:Window
  constructor(win:Window){
    this.win=win
    const nav=win.navigator as Navigator&{userAgentData?:{mobile?:boolean}}
    this.mobile=win.matchMedia('(pointer:coarse)').matches||!!nav.userAgentData?.mobile||
      /Android|iPhone|iPad|iPod/i.test(nav.userAgent)
    this.orientation=win.screen.orientation
    this.blocked=this.isPortrait()
  }
  private isPortrait(){return this.mobile&&this.win.innerWidth<=this.win.innerHeight}
  watch(change:(blocked:boolean)=>void,resize:()=>void){
    if(!this.mobile){
      this.win.addEventListener('resize',resize)
      return
    }
    // A single physical turn can fire both a change and a resize. Don't
    // allocate the WebGL render targets twice for the same visible size.
    let width=this.win.innerWidth,height=this.win.innerHeight,ratio=this.win.devicePixelRatio
    const refresh=()=>{
      const next=this.isPortrait()
      const turned=next!==this.blocked
      if(turned){
        this.blocked=next
        change(next)
      }
      if(next)return
      if(!turned&&width===this.win.innerWidth&&height===this.win.innerHeight&&ratio===this.win.devicePixelRatio)return
      width=this.win.innerWidth;height=this.win.innerHeight;ratio=this.win.devicePixelRatio
      resize()
    }
    this.win.addEventListener('resize',refresh)
    this.win.addEventListener('pageshow',refresh)
    this.orientation?.addEventListener?.('change',refresh)
  }
  get canLock(){return this.mobile&&typeof this.orientation?.lock==='function'}
  // One automatic attempt per visit, in a real user gesture. Leaving fullscreen
  // must not cause a succession of fullscreen requests on subsequent taps.
  enter(){
    if(!this.blocked&&!this.attempted&&this.canLock)void this.request()
  }
  request(keepFullscreen=false){
    if(!this.canLock)return Promise.resolve(false)
    this.attempted=true
    return this.pending??=this.lock(keepFullscreen).finally(()=>{this.pending=undefined})
  }
  private async lock(keepFullscreen:boolean){
    const doc=this.win.document
    let entered=false
    if(!doc.fullscreenElement&&doc.fullscreenEnabled){
      try{
        await doc.documentElement.requestFullscreen()
        entered=true
      }catch{/* A standalone app may still lock. */}
    }
    try{
      await this.orientation!.lock!('landscape')
      return true
    }catch{
      // Don't strand a declined auto-lock in fullscreen. Preserve an existing
      // fullscreen session and an explicit request from the settings menu.
      if(entered&&!keepFullscreen&&doc.fullscreenElement===doc.documentElement){
        try{await doc.exitFullscreen()}catch{/* Already leaving fullscreen. */}
      }
      return false
    }
  }
}
