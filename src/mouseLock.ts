export type LockState='off'|'ready'|'pending'|'locked'|'failed'|'unsupported'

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
      /gesture|activation|recently/i.test(message)?'请稍后点击右上角「重试锁定」':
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
