export type LockState='off'|'ready'|'pending'|'locked'|'failed'|'unsupported'

// Menu buttons are often far from the centre. In a window, the pointer's
// journey back to the flight area is positioning, not a turn request.
export class WindowStart{
  waiting=false
  reset(){this.waiting=true}
  accept(){this.waiting=false}
  steer(x:number,y:number,dx:number,dy:number,w:number,h:number){
    if(!this.waiting)return true
    const px=x-w/2-dx,py=y-h/2-dy
    const before=Math.hypot(px,py),after=Math.hypot(px+dx,py+dy)
    const dot=px*dx+py*dy
    // Discard every step towards the centre, including one large event.
    // A gesture starting there should still be usable immediately.
    if(before<2||before<=Math.min(80,w*.1,h*.11)&&dot>=0){
      this.accept();return true
    }
    const crossed=dot<0&&dot+dx*dx+dy*dy>=0&&Math.abs(px*dy-py*dx)<=16*Math.hypot(dx,dy)
    if(crossed||after<2)this.accept()
    return false
  }
}

// The DOM owns the lock. Never infer success just from calling requestPointerLock.
// Older browsers only send events, newer ones may also return a promise.
export class FlightMouse {
  state:LockState='off'
  hint=''
  private missedFocus=false
  private canvas:HTMLCanvasElement
  private changed:(state:LockState)=>void
  private lost:()=>void
  private shortcut:()=>string
  private version=0
  private timer?:ReturnType<typeof setTimeout>

  constructor(canvas:HTMLCanvasElement,changed:(state:LockState)=>void,lost:()=>void,shortcut=()=>'L'){
    this.canvas=canvas
    this.changed=changed
    this.lost=lost
    this.shortcut=shortcut
    const doc=canvas.ownerDocument
    doc.addEventListener('pointerlockchange',()=>{
      if(this.locked){
        if(this.state==='off')doc.exitPointerLock()
        else this.set('locked')
      }else if(this.state==='locked'){
        this.set('ready')
        this.lost()
      }
    })
    doc.addEventListener('pointerlockerror',()=>{if(this.state==='pending')this.failed()})
  }
  get locked(){return this.canvas.ownerDocument.pointerLockElement===this.canvas}
  get captureOnClick(){return this.state==='ready'||this.state==='pending'||this.state==='failed'&&this.missedFocus}
  private set(value:LockState){
    clearTimeout(this.timer)
    if(value!=='failed'){this.hint='';this.missedFocus=false}
    this.state=value
    this.changed(value)
  }
  private failed(cause?:unknown){
    if(this.state!=='pending'&&!(this.state==='failed'&&cause))return
    if(this.locked){this.set('locked');return}
    const message=cause instanceof Error?cause.message:''
    const reason=cause instanceof Error?cause.name:''
    this.missedFocus=reason==='WrongDocumentError'||!this.canvas.ownerDocument.hasFocus()||/focus/i.test(message)
    this.hint=this.missedFocus?
      '未锁定 · 请点回游戏窗口再按 '+this.shortcut()+'，内嵌页面可改用独立浏览器':
      /gesture|activation|recently/i.test(message)?'请稍后点击右上角「锁定鼠标」':
      /sandbox|frame|policy/i.test(message)?'当前页面限制锁定，请用独立浏览器窗口打开游戏':
      reason==='NotAllowedError'?'浏览器未允许锁定，按 '+this.shortcut()+' 重试或检查此网站的鼠标锁定权限':
      '未锁定鼠标 · 按 '+this.shortcut()+' 重试，或在独立浏览器窗口打开'
    this.set('failed')
  }
  enter(auto:boolean){
    if(typeof this.canvas.requestPointerLock!=='function'){this.set('unsupported');return}
    this.set(this.locked?'locked':'ready')
    if(auto)this.request()
  }
  request(){
    if(this.locked||this.state!=='ready'&&this.state!=='failed')return
    this.set('pending')
    const request=++this.version
    this.timer=setTimeout(()=>this.failed(),5000)
    try{
      this.canvas.focus({preventScroll:true})
      const promise=this.canvas.requestPointerLock()
      promise?.catch(error=>{if(request===this.version)this.failed(error)})
    }catch(error){this.failed(error)}
  }
  leave(){
    this.version++
    this.set('off')
    if(this.locked)this.canvas.ownerDocument.exitPointerLock()
  }
}
