import {playDraw} from '../../src/approaches.ts'
import {lineup,formation} from '../raid/c15/lineup.mjs'
// Sandbox player snapshots only through the pinned R15B practice interpreter.
import {transformSync} from 'esbuild'
import {Worker,parentPort,workerData} from 'node:worker_threads'
import {join} from 'node:path'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {observe} from './observe.mjs'
import {summary,groups} from './numbers.mjs'
const current=process.env.STUDY_15C==='1'
const api=await import(current?'../../dist/raid-practice-r15c/tools/raid/train.mjs':'../../dist/raid-practice-r15b/tools/raid/train.mjs')
const maps=['coast','canyon','fjord','city','caldera','pillars']
const store='.cache/study/',hash=s=>createHash('sha256').update(s).digest('hex')
const read=p=>JSON.parse(readFileSync(p,'utf8'))
const parse=a=>Object.fromEntries(a.map(p=>p.split('=')))
async function teams(root){
 const book=read(join(root,'benchmarks.json'))
 for(const id of 'ABCD'){
  const f=read(join(root,'seats',id,'control/sealed.json'))
  if(hash(JSON.stringify(f.team)+'\n')!==f.tag)throw Error('封卷校验失败 '+id)
  book[id]=f.team
 }
 if(current){
   for(const id of Object.keys(lineup))book[id]=formation(id)
   Object.assign(book,await (await import('../raid/c15/opponents.mjs')).candidates())
   for(const [id,kit] of [['Q','falcon:classic:MMMMSSLB'],['U','wisp:classic:MMMMSSLB']]){
     book[id]={maps:{},default:{entry:'cruise',kits:[kit,kit],pilots:['basic','basic']},sources:{basic:readFileSync('tools/tactics/basic-probe.js','utf8')}}
   }
 }
 return book
}
function plan(book,id,map,tactic='stock'){
 const team=book[id],p=team.maps[map]??team.default
 const opt=tactic.split('+')
 const lane=opt.find(k=>k.startsWith('lane-'))?.slice(5)
 const airframe=opt.find(v=>v.startsWith('jet-'))?.slice(4)
 const kits=p.kits.map(k=>{
   if(airframe)return airframe+k.slice(k.indexOf(':'))
   if(opt.includes('nopod'))return k.replace('PPLRRRRS','LRRRRS--')
   if(opt.includes('short'))return k.replace('PPLRRRRS:horizon','PPRRRRSS:comet')
   return k
 })
 const enabled=opt.filter(k=>!k.startsWith('jet-')&&!k.startsWith('lane-')&&!['solo','press','straight','silent','alone','nopod','short','nopred'].includes(k)&&!['stock','cruise','trail','pincer','cover','pocket'].includes(k))
 const entry=lane??opt.find(k=>['cruise','trail','pincer','cover'].includes(k))??p.entry
 const pilots=p.pilots.map(n=>{
   let raw=team.sources[n]
   if(opt.includes('straight'))raw=raw.replace('const weave=true','const weave=false')
   if(opt.includes('solo'))raw=raw.replace('const separatePass=true','const separatePass=false').replace('const help=true','const help=false')
   if(opt.includes('press'))raw=raw.replace('const separatePass=true','const separatePass=false')
   if(opt.includes('nopred')){const prev=raw;raw=raw.replace('"pred": 0.238','"pred": 0');if(raw===prev)throw Error('未消除提前量')}
   if(opt.includes('silent')||opt.includes('alone')){
     const change=opt.includes('alone')?'v={...v,allies:[],allyStates:[],allySight:null,requests:[],enemies:v.enemies.map(e=>({...e,shared:undefined}))}':'v={...v,allies:v.allies.map(o=>({...o,radio:undefined}))}'
     raw=raw.replace('function pilot(v){','function pilot(v){'+change+';')
     if(!raw.includes(change))throw Error('未完成合作对照')
   }
   if(!enabled.length)return raw
   const base=raw.replace(/function\s+pilot\s*\(/,'function basicPilot(')
   if(base===raw)throw Error('未找到入口 '+id+' '+n)
   let result=base+'\n;const options='+JSON.stringify(enabled)+';\n'+readFileSync(enabled.includes('finish')?'tools/tactics/finish.js':enabled.includes('relay')?'tools/tactics/relay.js':enabled.includes('follow')?'tools/tactics/follow.js':'tools/tactics/moves.js','utf8')
   if(result.length>32768&&enabled.includes('finish'))result=transformSync(result,{minifyWhitespace:true,legalComments:'none',target:'es2022'}).code
   if(result.length>32768)throw Error('超出脚本长度 '+id)
   return result
 })
 return {...p,kits,pilots,entry}
}
async function match(engine,book,job){
 const {map,seed,blue,red,mode,bot,flip,seconds,detail,vs}=job
 const left=plan(book,blue,map,flip?vs:bot),right=plan(book,red,map,flip?bot:vs)
 const flags=['--rules',mode==='C'?'R15C':'R15B','--team','2','--red','2','--map',map,'--seed',String(seed),'--seconds',String(seconds),'--entry',left.entry,'--redEntry',right.entry]
 const pilots=[]
 for(const [side,p] of [left,right].entries())for(let k=0;k<2;k++){
   flags.push((side?'--redKit':'--kit')+(k+1),p.kits[k])
   pilots.push({id:(side?[0,3]:[1,2])[k],source:p.pilots[k]})
 }
 const {config}=await api.settings(flags)
 config.roster=[1,2].map(n=>({name:blue+'-'+n}))
 config.redRoster=[1,2].map(n=>({name:red+'-'+n}))
 if(mode!=='base'&&mode!=='C')config.study=mode
 if((flip?bot:vs).includes('pocket'))config.studyRed=true
 if((flip?vs:bot).includes('pocket'))config.studyBlue=true
 const {row,obs}=await api.practiceRound(config,async()=>{
   const obs=observe(detail)
   const watched={...engine,createRaid(c){const s=engine.createRaid(c);obs.frame(s);return s},stepRaid(s,c){engine.stepRaid(s,c);obs.frame(s)}}
   const {row}=await api.play(watched,config,pilots,false)
   return {row,obs}
 })
 const score=row.winner==='draw'?.5:+(row.winner===(flip?'boss':'team'))
 const r={...job,...obs.m,score,...(row.hostRetry?{retry:1}:{})}
 if(detail){
   r.film={tape:{config},frames:obs.frames,events:obs.events,marks:obs.marks,result:{win:r.winner}}
 }
 return r
}
if(parentPort){
 const engine=current?await api.loadEngine(await api.buildEngine()):await import('../../.cache/study/sim.mjs')
 const book=await teams(workerData.root)
 parentPort.on('message',async j=>{
   try{parentPort.postMessage(await match(engine,book,j))}
   catch(e){parentPort.postMessage({error:e.message,job:j})}
 })
}else{
 const {root,out,pairs='AB,AC,AD,BC,BD,CD',modes='base',bots='stock',vs='stock',seed='700100',blocks='1',seconds='150',workers='14',detail='0',pick,only}=parse(process.argv.slice(2))
 const path=store+out+'.json'
 if(existsSync(path))throw Error('不要覆盖已完成的实验 '+path)
 const official=read(join(root,'results/results.json')).rows
 const jobs=pick?read(pick).map(r=>({...r,detail:true})):[]
 if(!pick)for(const mode of modes.split(','))for(const bot of bots.split(','))for(const [a,b] of pairs.split(','))for(let k=0;k<Number(blocks);k++)for(const [i,map] of maps.entries()){
   if(only&&!only.split(',').includes(map))continue
   let n=seed==='cup'?official.find(g=>g.map===map).seed:Number(seed)+6*k+i
   if(current&&process.env.STRATIFIED==='1'){
     n=Number(seed)+k*6000+i*1000
     while((playDraw(n)[0]>>>25&3)!==(k%4))n++
   }
   for(const flip of [false,true])jobs.push({mode,bot,vs,blue:flip?b:a,red:flip?a:b,flip,map,seed:n,seconds:+seconds,detail:detail==='1',pair:a+b})
 }
 const results=[],started=Date.now()
 let next=0,done=0
 const list=[]
 try{
  await Promise.all(Array.from({length:Math.min(+workers,jobs.length)},()=>new Promise((ok,fail)=>{
    const w=new Worker(new URL(import.meta.url),{execArgv:[],workerData:{root}})
    list.push(w)
    let index
    function run(){index=next++;if(index>=jobs.length){ok();return}w.postMessage(jobs[index])}
    w.on('message',r=>{
      if(r.error)return fail(Error(JSON.stringify(r)))
      results[index]=r
      if(++done%24===0||done===jobs.length)console.log(done,jobs.length,Math.round((Date.now()-started)/1000)+'s')
      run()
    })
    w.on('error',fail);w.on('exit',c=>{if(index<jobs.length&&c)fail(Error('worker stopped'))});run()
  })))
 }finally{await Promise.all(list.map(w=>w.terminate()))}
 writeFileSync(path,JSON.stringify(results))
 for(const [key,rs] of Object.entries(groups(results,r=>r.mode+'/'+r.bot)))console.log(key,rs.reduce((s,r)=>s+r.score,0),JSON.stringify(summary(rs)))
}
