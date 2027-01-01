// Component-level test. Uses a real indexed projection for final cuts and a
// local speech stub (never system audio) for opt-in, mute and cleanup.
import {build} from 'esbuild'
import {mkdirSync,readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {raidPhysics} from '../../tools/raid/physics-plugin.mjs'
const dest=resolve(process.env.RAID_SHOTS??'.cache/show13')
mkdirSync(dest,{recursive:true})
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT??'playwright')
const read=file=>readFileSync('src/raid/'+file,'utf8')
const html=read('index.html').split('<section id="battle" hidden>')[1].split('</section>')[0]
const css=['style.css','broadcast.css','formation.css','flight12.css','mission.css']
  .map(read).join('\n').replaceAll(':root',':host').replace(/\bbody(?=\s*[{,])/g,':host')
const js=(await build({
  stdin:{resolveDir:process.cwd(),loader:'ts',contents:`
    import {Show13} from './src/raid/show13.ts'
    import {createRaid,stepRaid} from './src/raid/sim.ts'
    import {Recorder,Projection} from './src/raid/tape.ts'
    const root=document.querySelector('section').shadowRoot
    const get=id=>root.getElementById(id)
    const n=document.createElement('button')
    n.id='cinema';n.textContent='电影'
    get('chapters').before(n)
    get('chapters').add(new Option('跳转事件',''))
    get('commands').hidden=get('touch').hidden=true
    const report=document.createElement('button')
    report.id='analysis13';report.textContent='战报'
    get('save').before(report)
    const voice={localService:true,default:true,lang:'zh-CN',voiceURI:'local-cn',name:'local'}
    const traces=[]
    Object.defineProperty(window,'speechSynthesis',{value:{
      getVoices:()=>[{...voice,localService:false,voiceURI:'net'},voice,{...voice,name:'慧慧',voiceURI:'second'},{...voice,lang:'es-ES',voiceURI:'es'}],addEventListener(){},
      speak:u=>traces.push([u.voice.voiceURI,u.text]),cancel:()=>traces.push('cancel')
    }})
    Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {constructor(text){this.text=text}}})
    const kit={jet:'raven',gun:'classic',pack:'PPDDSSFF',missile:'swift'}
    const side=n=>Array.from({length:n},()=>({...kit}))
    const config={seed:41077,rules:'R12',team:side(3),rivals:side(3),boss:'spar',limit:14400,
      roster:[{name:'蓝杉'},{name:'北风'},{name:'红隼'}],redRoster:[{name:'山海'},{name:'赤岛'},{name:'<试飞员>'}]}
    const start=createRaid(config)
    const rec=new Recorder(start.config)
    while(!start.winner){stepRaid(start);rec.append(start)}
    const film=new Projection(rec.finish(start))
    if(!film.index())throw Error('index')
    const last=film.state
    let s,cam={mode:'track',focus:1},flags={watch:true,film:true,auto:true,paused:false,speed:1,audio:true,clean:false}
    const speeds=[],selected=[]
    let done=0
    const app=new Show13({
      host:get('battle'),silent:false,
      select:l=>{flags.auto=!l;if(l)cam=l;selected.push(l);paint()},
      seek:(t,l,rate,play)=>{s=film.seek(t);cam=l;flags.speed=rate;flags.auto=false;flags.paused=!play;paint()},
      speed:n=>{flags.speed=n;speeds.push(n)},pause:()=>{flags.paused=true}
    })
    function paint(){
      get('position').textContent='00:00 / 03:00 · 回放 #41077'
      get('trackLabel').textContent='导播 · 跟拍 · 红 1 隼影'
      get('deck').hidden=app.automatic||!flags.watch
      get('flightButtons').hidden=flags.film
      app.frame(s,cam,flags)
    }
    function reset(){
      app.reset(last,film.events);s=film.seek(0);flags.auto=true;flags.speed=1;flags.paused=false;cam={mode:'track',focus:1};paint()
    }
    function step(n){
      for(let i=0;i<n&&!flags.paused&&film.next();i++){
        s=film.state
        cam=app.step(s,cam,flags.auto)??cam
        if(s.winner)flags.paused=true
      }
      paint()
    }
    window.showTest={reset,step,paint,flags,speeds,selected,traces,
      muted(){
        const host=document.createElement('section'),deck=document.createElement('section')
        deck.id='deck';host.append(deck)
        const mute=new Show13({host,silent:true,select(){},seek(){},pause(){},speed(){}})
        mute.reset(s)
        mute.frame(s,cam,{...flags,watch:true,film:false,auto:true,clean:false})
        const answer={caption:host.querySelector('#show13Caption span').textContent,
          off:host.querySelector('#show13Talk option[value=voice]').disabled,spoken:traces.length}
        mute.stop();return answer
      },
      info:()=>({tick:s.tick,cam,auto:app.automatic,clip:app.inClip,done,flags,moments:app.moments.length,winner:s.winner}),
      start:()=>app.ending(()=>{done++;paint()}),stop:()=>{app.stop();paint()},
      seek:n=>{app.stop();s=film.seek(n);paint()},
      lens:()=>cam,
      live(){
        app.stop()
        Object.assign(flags,{watch:true,paused:false,auto:true,film:false,clean:false})
        s=film.seek(0)
        app.reset(s)
        paint()
      },
      fragment(){
        app.stop()
        Object.assign(flags,{watch:true,paused:false,auto:true,film:true,clean:false})
        s=film.seek(540);app.reset(s,film.events.filter(e=>e.tick<=s.tick));paint()
        return app.ending()
      },
      bounds:()=>[...get('battle').querySelectorAll('button,select,#deck,#show13Caption,#show13Replay')].flatMap(el=>{
        const r=el.getBoundingClientRect()
        return el.offsetWidth&&(r.x<-1||r.y<-1||r.right>innerWidth+1||r.bottom>innerHeight+1)?[[el.id,r.left,r.right,r.y,r.bottom]]:[]
      })
    }
    reset()
  `},write:false,bundle:true,target:'es2022',format:'iife',platform:'browser',plugins:[raidPhysics]
})).outputFiles[0].text
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,args:['--mute-audio','--disable-background-networking']})
try{
 const p=await browser.newPage({viewport:{width:1440,height:900}})
 await p.context().setOffline(true)
 p.setDefaultTimeout(35000)
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,160),e.stack?.slice(0,120))})
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('http')})
 await p.setContent('<body style="margin:0;background:#526572"><section></section></body>')
 await p.evaluate(({html,css})=>{
   document.querySelector('section').attachShadow({mode:'open'}).innerHTML=
    '<style>'+css+'</style><section id="battle"><section id="_inner">'+html.replace('id="deck" hidden','id="deck"')+'</section></section>'
 },{html,css})
 await p.addScriptTag({content:js})
 const view=()=>p.evaluate(()=>showTest.info())
 const click=id=>p.locator('#show13'+id).click()
 const choose=(id,value)=>p.locator('#show13'+id).selectOption(value)
 const screen=async name=>{
   const positions=await p.evaluate(()=>showTest.bounds())
   assert.deepEqual(positions,[],name+' '+JSON.stringify(positions))
   await p.screenshot({path:dest+'/'+name+'.jpg',quality:94})
 }
 assert.equal(errors.length,0)
 assert.equal(await p.locator('#show13Seat option').count(),6)
 assert.ok((await view()).moments>0)
 assert.equal(await p.evaluate(()=>showTest.traces.length),0)
 const mute=await p.evaluate(()=>showTest.muted())
 assert.ok(mute.off&&mute.spoken===0&&mute.caption.includes('蓝队'))
 assert.equal(await p.locator('#show13Talk option').count(),4)
 await choose('Talk','voice1')
 assert.equal(await p.evaluate(()=>showTest.traces.filter(x=>x[0]==='second').length),1)
 await choose('Talk','voice')
 assert.equal(await p.evaluate(()=>showTest.traces.filter(x=>x[0]==='local-cn').length),1)
 await p.evaluate(()=>{showTest.flags.audio=false;showTest.paint()})
 assert.equal(await p.evaluate(()=>showTest.traces.at(-1)),'cancel')
 await p.evaluate(()=>{showTest.flags.audio=true;showTest.paint()})
 await choose('Talk','text')
 await p.evaluate(()=>showTest.live())
 assert.equal(await p.locator('#show13Ending').isVisible(),false)
 assert.equal(await p.locator('#show13Picks').isVisible(),false)
 assert.equal(await p.evaluate(()=>showTest.fragment()),false)
 await p.evaluate(()=>{showTest.flags.film=true;showTest.reset()})
 await choose('Seat','0')
 assert.equal((await view()).cam.focus,0)
 await choose('Lens','cockpit')
 assert.equal((await view()).cam.cockpitView,'cockpit')
 await click('Auto')
 assert.equal((await view()).flags.auto,true)
 await p.evaluate(()=>{showTest.flags.clean=true;showTest.paint()})
 assert.equal(await p.locator('#show13Desk').isVisible(),false)
 await p.evaluate(()=>{showTest.flags.clean=false;showTest.paint()})
 for(const [w,h] of [[1440,900],[1024,576],[844,390],[390,844],[320,610]]){
   await p.setViewportSize({width:w,height:h})
   await p.evaluate(()=>showTest.reset())
   await p.evaluate(()=>showTest.step(20))
   await screen('programme-'+w)
   assert.equal(await p.locator('#show13Lineup').isVisible(),w>=870)
   await p.evaluate(()=>showTest.step(162))
   assert.equal(await p.locator('#show13Lineup').isVisible(),false)
   await p.evaluate(()=>showTest.seek(0))
   assert.equal(await p.locator('#show13Lineup').isVisible(),false)
   await choose('Picks','0')
   assert.ok((await view()).clip)
   await screen('clip-'+w)
   await click('Release')
   assert.equal((await view()).clip,false)
   await p.evaluate(()=>showTest.start())
   assert.equal((await view()).auto,true)
   await screen('finish-'+w)
   await click('Skip')
 }
 await p.evaluate(()=>{showTest.reset();showTest.start()})
 assert.equal((await view()).winner,null)
 await p.evaluate(()=>showTest.step(500))
 assert.ok((await view()).winner)
 assert.ok(await p.evaluate(()=>showTest.speeds.includes(.25)))
 await screen('result')
 await click('Skip')
 assert.equal((await view()).done,6)
 await p.evaluate(()=>showTest.start())
 await p.evaluate(()=>showTest.step(500))
 await p.waitForFunction(()=>showTest.info().done===7)
 assert.equal((await view()).auto,false)
 await p.evaluate(()=>showTest.reset())
 await click('Ending')
 const before=await view()
 await p.evaluate(()=>showTest.step(22))
 await choose('Angle','wide')
 const after=await view()
 assert.equal(after.tick,before.tick)
 assert.equal(after.cam.mode,'wide')
 await p.evaluate(()=>showTest.reset())
 await choose('Picks','all')
 const first=await view()
 await p.evaluate(()=>showTest.step(500))
 await p.waitForFunction(t=>showTest.info().tick!==t&&showTest.info().clip&&!showTest.info().flags.paused,first.tick)
 await p.evaluate(()=>{showTest.flags.watch=false;showTest.stop()})
 assert.equal(await p.locator('#show13Desk').isVisible(),false)
 assert.deepEqual(errors,[])
 console.log('R13 five viewports, six real seats, commentary, camera, endings, skip and angle checks passed')
}finally{await browser.close()}
