export type LockState='off'|'ready'|'pending'|'locked'|'failed'|'unsupported'

type Motion=Pick<MouseEvent,'movementX'|'movementY'|'timeStamp'>

// Locked coordinates stay fixed. Inspect the relative reports before
// sensitivity and edge clipping, where an invalid jump loses information.
export class LockedMotion{
  // A quiet hardware stream can arrive in 30 or 20 Hz batches on dense
  // terrain. Current flight pages opt into the wider *time* comparison.
  // Never bound the distance of a confirmed real sweep.
  orbit=false
  private previous?:Motion
  private before?:Motion
  private batch?:PointerEvent
  private candidate?:Motion
  private confirmMs=26
  private activation?:{time:number,span:number}
  rejected=0
  reset(){
    this.before=this.previous=this.batch=this.candidate=this.activation=undefined
    this.rejected=0
  }
  beginCapture(time:number,height:number){
    if(!this.orbit)return
    // A single packet comparable to a whole viewport on initial capture can
    // be a recenter, even before two normal pointer reports have arrived.
    this.activation={time,span:Math.max(384,.75*height)}
  }
  // Only mousemove applies the motion. A matching pointer event can
  // provide the individual samples making up that same movement.
  collect(e:PointerEvent){
    if(e.pointerType==='mouse')this.batch=e
  }
  read(e:Motion){
    const batch=this.batch
    this.batch=undefined
    const parts=batch?.timeStamp===e.timeStamp?batch.getCoalescedEvents?.():undefined
    let samples:Motion[]=[e]
    if(parts&&parts.length>1){
      let x=0,y=0
      for(const p of parts){x+=p.movementX;y+=p.movementY}
      // Some implementations supply positions but no relative samples.
      if(x===e.movementX&&y===e.movementY)samples=parts
    }
    let dx=0,dy=0
    for(let i=0;i<samples.length;i++){
      const p=samples[i]
      if(!Number.isFinite(p.movementX)||!Number.isFinite(p.movementY))continue
      if(!p.movementX&&!p.movementY)continue
      const distance=Math.hypot(p.movementX,p.movementY)
      // Only a suspicious isolated report waits for evidence. Restore it
      // in full when the next report confirms a fast sweep in the same
      // direction, even if those reports came in separate browser events.
      const suspect=this.candidate
      this.candidate=undefined
      if(suspect){
        const dt=p.timeStamp-suspect.timeStamp
        const length=Math.hypot(suspect.movementX,suspect.movementY)
        const dot=p.movementX*suspect.movementX+p.movementY*suspect.movementY
        if(dt>=0&&dt<this.confirmMs&&distance>length/9&&dot>.5*length*distance){
          dx+=suspect.movementX;dy+=suspect.movementY
          this.before=this.previous;this.previous=suspect
        }else this.rejected++
      }
      const prev=this.previous,older=this.before
      const start=this.activation
      if(start&&(older||p.timeStamp>start.time+96))this.activation=undefined
      if(this.activation&&p.timeStamp>=this.activation.time-12&&distance>this.activation.span&&
        (!prev||distance>9*Math.hypot(prev.movementX,prev.movementY))){
        this.activation=undefined
        this.confirmMs=132;this.candidate=p
        continue
      }
      // A steady 10–15 Hz stream should receive the same check as 60 Hz.
      // Keep fast input followed by a pause distinct from regular slow
      // delivery. The next report may confirm a fast sweep in either case.
      if(distance>(this.orbit?108:144)&&prev&&older){
        const dt=p.timeStamp-prev.timeStamp,prior=prev.timeStamp-older.timeStamp
        const interval=this.orbit?Math.max(66,Math.min(132,1.8*prior)):26
        const nearby=Math.max(Math.hypot(prev.movementX,prev.movementY),
          Math.hypot(older.movementX,older.movementY))
        const extreme=this.orbit?Math.min(224,8*dt):18*dt
        if(dt>=0&&dt<interval&&prior>=0&&prior<interval&&distance>Math.max(extreme,nearby*9)){
          this.confirmMs=interval;this.candidate=p
          continue
        }
      }
      dx+=p.movementX;dy+=p.movementY
      this.before=prev;this.previous=p
    }
    return {dx,dy}
  }
}

// Menu buttons are often far from the centre. In a window, the pointer's
// journey back to the flight area is positioning, not a turn request.
export class WindowStart{
  waiting=false
  reset(){this.waiting=true}
  accept(){this.waiting=false}
  // A positioning click belongs to the window only until the first
  // deliberate steering input. Lock requests can outlive that gesture.
  activate(mouse:FlightMouse){
    if(!this.waiting||mouse.locked)return false
    this.accept()
    if(mouse.captureOnClick)mouse.request()
    return true
  }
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
  private preferRaw:()=>boolean
  private awaitingPromise=false
  readonly motion=new LockedMotion()
  private version=0
  private timer?:ReturnType<typeof setTimeout>

  constructor(canvas:HTMLCanvasElement,changed:(state:LockState)=>void,lost:()=>void,shortcut=()=>'L',preferRaw=()=>true){
    this.canvas=canvas
    this.changed=changed
    this.lost=lost
    this.shortcut=shortcut
    this.preferRaw=preferRaw
    const doc=canvas.ownerDocument
    doc.addEventListener('pointerlockchange',e=>{
      if(this.locked){
        if(this.state==='off')doc.exitPointerLock()
        else{
          const fresh=this.state!=='locked'
          this.set('locked')
          if(fresh)this.motion.beginCapture(e.timeStamp,this.canvas.clientHeight)
        }
      }else if(this.state==='locked'){
        this.set('ready')
        this.lost()
      }
    })
    // With a promise the rejection holds the reason. The matching error
    // event can arrive before or after the retry, and has no request id.
    doc.addEventListener('pointerlockerror',()=>{
      if(this.state==='pending'&&!this.awaitingPromise)this.failed()
    })
  }
  get locked(){
    const tree=this.canvas.getRootNode?.() as Document|ShadowRoot|undefined
    return (tree?.pointerLockElement??this.canvas.ownerDocument.pointerLockElement)===this.canvas
  }
  get captureOnClick(){return this.state==='ready'||this.state==='pending'||this.state==='failed'&&this.missedFocus}
  private set(value:LockState){
    clearTimeout(this.timer)
    this.awaitingPromise=false
    if(value!==this.state)this.motion.reset()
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
    const attempt=(raw:boolean)=>{
      const reject=(error:unknown)=>{
        if(request!==this.version||this.state!=='pending')return
        if(raw&&error instanceof Error&&(error.name==='NotSupportedError'||error.name==='TypeError')){
          attempt(false)
        }else this.failed(error)
      }
      try{
        const promise=raw?this.canvas.requestPointerLock({unadjustedMovement:true}):this.canvas.requestPointerLock()
        this.awaitingPromise=!!promise
        promise?.catch(reject)
      }catch(error){reject(error)}
    }
    try{
      this.canvas.focus({preventScroll:true})
      attempt(this.preferRaw())
    }catch(error){this.failed(error)}
  }
  leave(){
    this.version++
    this.set('off')
    if(this.locked)this.canvas.ownerDocument.exitPointerLock()
  }
}
