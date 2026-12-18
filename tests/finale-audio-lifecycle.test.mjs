import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Sound} from '../src/sound.ts'
export function fixture(Sound,{withContext=true,playing=false}={}){
 let now=0,id=0
 const timers=new Map(),starts=[],stops=[],transitions=[],music=[]
 globalThis.window={setTimeout(fn,ms){timers.set(++id,{fn,at:now+ms});return id},clearTimeout(key){timers.delete(key)}}
 const f={gain:{value:0,setValueAtTime(){},cancelScheduledValues(){},linearRampToValueAtTime(){}},connect(){return f},disconnect(){}}
 const c={state:'running',get currentTime(){return now/1000},
  suspend(){transitions.push(['suspend',now]);this.state='suspended';return Promise.resolve()},
  resume(){transitions.push(['resume',now]);this.state='running';return Promise.resolve()},
  createGain(){return f},createStereoPanner(){return {...f,pan:{value:0}}},
  createBufferSource(){return {...f,playbackRate:{value:1},
    start(at){if(c.state==='running')starts.push([this.buffer.kind,Number((at*1000).toFixed(3))])},
    stop(at){stops.push([this.buffer.kind,Number((at*1000).toFixed(3))])}
  }}
 }
 const s=new Sound()
 if(withContext)s.ctx=c
 s.events=f
 // Metadata only. No PCM, real context, devices, or media.
 s.sample=kind=>({kind,duration:.3})
 let hasMusic=playing
 s.library={get playing(){return hasMusic},stop(){music.push(['stop',now]);hasMusic=false},
  flight(){music.push(['flight',now]);hasMusic=true}}
 s.hangar={stop(){},playing:false}
 function advance(to){
  if(to<now)throw Error('wall time must be monotonic')
  const next=()=>Array.from(timers).sort((a,b)=>a[1].at-b[1].at)[0]
  let e
  while((e=next())&&e[1].at<=to){now=e[1].at;timers.delete(e[0]);e[1].fn()}
  now=to
 }
 return {s,c,advance,starts,stops,transitions,music,timers}
}
export function hit(winner,part){
 return {winner,tick:200,reason:'战机被击毁',contacts:[{id:1,owner:winner,part,side:1,power:22}]}
}
test('无配乐片尾跨过闲置阈值后，正碰、余响和胜机三段分别实际提交到可运行声图',()=>{
 const {s,advance,starts,transitions,timers}=fixture(Sound)
 s.endScene(true,true)
 advance(3266)
 s.finalImpact(hit(1,'engine'))
 assert.deepEqual(starts.map(x=>x[0]),['motor','vent'])
 advance(3322)
 s.finale('burn')
 assert.deepEqual(starts.slice(2).map(x=>x[0]),['motor','flex','rush'])
 advance(5782)
 s.finale('pass')
 assert.deepEqual(starts.slice(5).map(x=>x[0]),['rush','vent'])
 assert.deepEqual(transitions,[])
 assert.equal(timers.size,0)
 advance(7242)
 s.endScene(true)
 assert.equal(s.tones.size,0)
 assert.equal(timers.size,1)
 advance(9000)
 assert.deepEqual(transitions,[['suspend',8942]])
 assert.equal(timers.size,0)
})
test('没有授权上下文，播放终局不能创建或请求恢复，也不能安排短音',()=>{
 const {s,advance,starts,transitions,timers}=fixture(Sound,{withContext:false})
 window.AudioContext=()=>assert.fail('must not create an AudioContext')
 s.endScene(true,true)
 advance(3266);s.finalImpact(hit(1,'engine'))
 advance(3322);s.finale('burn')
 advance(5782);s.finale('pass')
 assert.equal(s.ctx,undefined)
 assert.deepEqual(starts,[])
 assert.deepEqual(transitions,[])
 assert.equal(timers.size,0)
})
test('击毁先有结构响应和燃烧，分离音只在越过撕裂点时加入，回拨可一起清空',()=>{
 const {s,advance,starts,music}=fixture(Sound,{playing:true})
 s.endScene(true,true)
 advance(1200);s.finalImpact(hit(0,'hull'))
 advance(1256);s.finale('glide',true,-1)
 assert.deepEqual(starts.map(([k])=>k),['shell','contact','shock','fire','rush'])
 advance(1710);s.finale('tear',false,-1)
 assert.deepEqual(starts.slice(-3),[['shear',1710],['panel',1761],['vent',1793]])
 assert.deepEqual(music,[])
 s.endScene(false,true)
 assert.equal(s.tones.size,0)
})
test('暂停、后台或主静音统一结束持有，清掉挂起音源；恢复不补发',()=>{
 const {s,advance,starts,stops,transitions,timers}=fixture(Sound)
 s.endScene(true,true)
 advance(3266);s.finalImpact(hit(1,'engine'))
 assert.equal(s.tones.size,2)
 advance(3270);s.endScene(false,true)
 assert.equal(s.tones.size,0)
 assert.ok(stops.filter(x=>x[1]===3290).length===2)
 advance(5200)
 assert.deepEqual(transitions,[['suspend',4970]])
 assert.equal(timers.size,0)
 // The main render gate does not call marker handlers during this interval.
 advance(5400)
 s.endScene(true,true)
 assert.deepEqual(transitions,[['suspend',4970],['resume',5400]])
 assert.equal(starts.length,2)
 advance(5782);s.finale('pass')
 assert.deepEqual(starts.slice(2).map(x=>x[0]),['rush','vent'])
 s.mute()
 advance(7800)
 assert.equal(s.tones.size,0)
 assert.deepEqual(transitions.at(-1),['suspend',7482])
 assert.equal(timers.size,0)
})
test('结算照常保留已播放音乐，音乐停止之后最终休眠且不留下定时器',()=>{
 const {s,advance,starts,transitions,music,timers}=fixture(Sound,{playing:true})
 s.endScene(true,true)
 advance(3053);s.finale('breakup')
 assert.equal(starts.length,3)
 advance(6553);s.endScene(true,false)
 assert.equal(s.library.playing,true)
 assert.deepEqual(music,[])
 assert.equal(s.tones.size,0)
 advance(8300)
 assert.deepEqual(transitions,[])
 assert.equal(timers.size,1)
 s.library.stop()
 advance(10000)
 assert.deepEqual(transitions,[['suspend',9953]])
 assert.equal(timers.size,0)
})
