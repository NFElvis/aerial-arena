import {PerspectiveCamera,Vector3 as V} from 'three'
import {configure} from '../src/catalog.ts'
import {position} from '../src/core.ts'
import {exhibition} from '../src/exhibition.ts'
import {advanceEnding,endingPlan,endingShot} from '../src/duelEnd.ts'
import {placeClose} from '../src/finaleCamera.ts'
import {director,storyCamera} from '../src/finishStory.ts'
import {Sound} from '../src/sound.ts'
import type {Group} from '../src/mixer.ts'

const log=document.querySelector('pre')!,result=document.querySelector('strong')!
const hz=48000
const peak=(wave:Float32Array)=>wave.reduce((v,x)=>Math.max(v,Math.abs(x)),0)
const rms=(wave:Float32Array)=>Math.sqrt(wave.reduce((v,x)=>v+x*x,0)/wave.length)
const check=(condition:boolean,message:string)=>{if(!condition)throw Error(message)}
const mixContext=(ctx:OfflineAudioContext)=>new Proxy(ctx,{
  get(target,key){
    // Offline suspend checkpoints can schedule regular mixer automation.
    if(key==='state')return target.state==='closed'?'closed':'running'
    const v=Reflect.get(target,key,target)
    return typeof v==='function'?v.bind(target):v
  }
}) as unknown as AudioContext

function fixture(map:'coast'|'canyon'){
  const frames=exhibition(9,configure({physics:'realistic',map}))
  const plan=endingPlan(frames.at(-1)!,0,null,frames)
  const cam=new PerspectiveCamera(50,16/9,.35,48000)
  return {plan,at:(elapsed:number)=>{
    const shot=endingShot(plan,frames,elapsed),scene=director(plan,elapsed,10)
    if(!storyCamera(cam,shot.image,scene.id,1,scene.film)){
      if(scene.mode===1&&shot.close)placeClose(cam,shot.image.p[scene.id],shot.image.p[1-scene.id],1,shot.close)
      else{
        const p=position(shot.image.p[scene.id])
        cam.position.copy(p).add(new V(-30,14,48));cam.lookAt(p)
      }
    }
    cam.updateMatrixWorld()
    const [x,y,z]=cam.matrixWorld.elements
    return {...shot,plan,elapsed,eye:cam.position,right:{x,y,z},cut:scene.film.cut??scene.mode}
  }}
}
async function render(find:ReturnType<typeof fixture>,mute?:Group,stop?:'before arrival'|'during arrival'){
  const {plan}=find,len=Math.ceil((plan.duration+1)*hz)
  const ctx=new OfflineAudioContext(2,len,hz),audio=new Sound()
  audio.connect(mixContext(ctx),ctx.destination)
  if(mute)audio.setMix(mute,0)
  const step=.025,n=Math.ceil((plan.duration+.22)/step)
  const marks=Array.from({length:n},(_,i)=>ctx.suspend((i+1)*step))
  const output=ctx.startRendering()
  let t=0,stopAt=0,contactAt=0,arriveMuteAt=0
  for(let i=0;i<n;i++){
    await marks[i]
    if(t>=plan.duration||stopAt){
      if(!stopAt){audio.mute();stopAt=ctx.currentTime}
    }else{
      const before=t
      t=Math.min(plan.duration,advanceEnding(plan,t,step))
      if(before<plan.burst&&t>=plan.burst){contactAt=ctx.currentTime;arriveMuteAt=contactAt+.26}
      audio.finaleFrame(find.at(t))
      if(contactAt&&(stop==='before arrival'||stop==='during arrival'&&ctx.currentTime>=arriveMuteAt)){
        audio.mute()
        stopAt=ctx.currentTime
      }
    }
    await ctx.resume()
  }
  return {wave:await output,stopAt,contactAt}
}
async function auditWorker(){
  const ctx=new OfflineAudioContext(2,hz,hz),audio=new Sound(),seen:AudioBuffer[]=[]
  const create=ctx.createBuffer.bind(ctx)
  ctx.createBuffer=(channels,length,rate)=>{
    const buffer=create(channels,length,rate)
    if(length===72000&&rate===24000)seen.push(buffer)
    return buffer
  }
  audio.connect(mixContext(ctx),ctx.destination)
  const workers=window.Worker
  let created=0
  window.Worker=class extends workers{
    constructor(url:string|URL, options?:WorkerOptions){super(url,options);created++}
  }
  try{
    check(await audio.warmEffects()===70,'主音效 worker 加载不完整')
    check(await audio.warmEffects()===70&&created===1,'重复启动音效 worker')
    check(seen.length===2&&seen[0].numberOfChannels===1&&seen[1].numberOfChannels===2,'预热声床格式错误')
    const start=fixture('coast')
    const first=performance.now()
    audio.finaleFrame(start.at(0))
    const cost=performance.now()-first
    check(seen.length===2,'播放时重新生成声床')
    audio.mute()
    audio.finaleFrame(start.at(0))
    check(seen.length===2,'重播时重新生成声床')
    audio.mute()
    const retained=seen.reduce((sum,b)=>sum+b.length*b.numberOfChannels*4,0)
    log.textContent+='后台预热　同一个 worker，保留 '+retained+' B PCM　首帧声场 '+cost.toFixed(2)+' ms\n'
  }finally{window.Worker=workers}
}
async function audit(){
  await auditWorker()
  for(const map of ['coast','canyon'] as const){
    const find=fixture(map)
    const full=await render(find)
    const beds=await render(find,'events')
    const contacts=await render(find,'flight')
    const justBefore=await render(find,undefined,'before arrival')
    const during=await render(find,undefined,'during arrival')
    const all=[0,1].map(channel=>full.wave.getChannelData(channel))
    const residue=new Float32Array(all[0].length)
    const max=Math.max(...all.map(peak))
    const bed=rms(beds.wave.getChannelData(0).subarray(hz,hz*2))
    for(let i=0;i<residue.length;i++)residue[i]=all[0][i]-all[1][i]
    const isolated=contacts.wave.getChannelData(0),impulse=peak(isolated)
    check(bed>.004&&bed<.15,map+' 连续声床异常: '+bed)
    check(impulse>.01&&impulse<.7,map+' 接触峰值异常: '+impulse)
    check(peak(isolated.subarray(0,Math.floor(hz*(contacts.contactAt-.01))))<1e-7,map+' 提前出现音效')
    check(peak(isolated.subarray(Math.floor(hz*contacts.contactAt),Math.floor(hz*(contacts.contactAt+.7))))>.01,map+' 接触后没有独立瞬态')
    check(max<.9&&max>.035,map+' 混音失控或静音 '+max)
    check(rms(residue)>.004,map+' 左右声道没有产生实质区别')
    for(const stopped of [justBefore,during]){
      const tail=stopped.wave.getChannelData(0).subarray(Math.ceil(hz*(stopped.stopAt+.19)))
      check(stopped.stopAt>0&&peak(tail)<.00001,map+' 暂停后的延迟音效或声床仍在播放')
    }
    log.textContent+=map+'　开场声床 RMS '+bed.toFixed(4)+'　接触峰值 '+impulse.toFixed(4)+'　输出峰值 '+max.toFixed(4)+
      '　声道差 RMS '+rms(residue).toFixed(4)+'　暂停 / 未到声效 / 尾响测试通过\n'
  }
}
audit().then(()=>{result.dataset.status='pass';result.textContent='通过'}).catch(e=>{
  result.dataset.status='fail';result.textContent='失败 · '+e.message
})
