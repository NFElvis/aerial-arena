// Create a portable director exercise from the same three R1 spectator
// fixtures as build.mjs. No private replays, submitted pilots or camera code.
import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {buildEngine,loadEngine,settings} from './train.mjs'
const root=fileURLToPath(new URL('../../',import.meta.url))
const base=join(root,'examples','director-lab')
const fromSource=process.argv.includes('--from-source')
const out=fromSource?join(root,'dist','raid-labs','导播工作台'):join(root,'dist','director-lab')
const specs=[[4608,2,'ace'],[4631,3,'ace'],[4672,2,'elite']]
const bundle=await buildEngine(),engine=await loadEngine(bundle)
const version=createHash('sha256').update(bundle).digest('hex')
const rnd=(v,n=2)=>+v.toFixed(n)

function capture(config){
  const s=engine.createRaid(config),recorder=new engine.Recorder(config)
  const frames=[],previous=s.p.map(()=>0)
  let events=[]
  function push(){
    const planes=s.p.map((p,id)=>{
      const firing=p.shots>previous[id]
      previous[id]=p.shots
      return {id,jet:p.jet,x:rnd(p.x),y:rnd(p.y),z:rnd(p.z),vx:rnd(p.vx),vy:rnd(p.vy),vz:rnd(p.vz),
        yaw:rnd(p.yaw,5),pitch:rnd(p.pitch,5),bank:rnd(p.bank,5),speed:rnd(p.speed),life:rnd(p.life,5),
        target:s.target[id],firing,boosting:p.boosting}
    })
    const missiles=s.projectiles.filter(q=>q.kind==='chaser'&&!q.passed).map(q=>({
      id:q.id,owner:q.owner,target:q.target,card:q.card,x:rnd(q.x),y:rnd(q.y),z:rnd(q.z),
      dx:rnd(q.dx,5),dy:rnd(q.dy,5),dz:rnd(q.dz,5)
    }))
    frames.push({tick:s.tick,time:s.tick/60,order:s.order,planes,missiles,events})
    events=[]
  }
  push()
  while(s.winner===null){
    engine.stepRaid(s)
    recorder.append(s)
    for(const e of s.events)events.push({...e,time:e.tick/60})
    if(s.tick%6===0||s.winner!==null)push()
    if(s.tick>config.limit)throw Error('训练回放超出时限')
  }
  const tape=recorder.finish(s),replay=new engine.Projection(tape)
  if(!replay.index()||replay.state.winner!==s.winner)throw Error('R1 复算不一致')
  return {format:'AA-R1-director/1',config,engineSha256:version,signature:tape.signature,frames}
}

async function entry(file){
  try{return await lstat(file)}catch(e){if(e.code==='ENOENT')return null;throw e}
}
for(const dir of [join(root,'dist'),...(fromSource?[join(root,'dist','raid-labs')]:[]),out,join(out,'data')]){
  const st=await entry(dir)
  if(st&&(!st.isDirectory()||st.isSymbolicLink()))throw Error('导播目录含异常路径')
  if(!st)await mkdir(dir)
}
async function save(name,bytes,editable=false){
  const path=join(out,name),st=await entry(path)
  if(st&&(st.isSymbolicLink()||!st.isFile()||st.nlink>1))throw Error('导播文件路径异常 '+name)
  if(!editable||!st)await writeFile(path,bytes)
  else console.log('保留已有可编辑文件',name)
}
for(const [seed,team,boss] of specs){
  const {config}=await settings(['--seed',String(seed),'--team',String(team),'--boss',boss])
  const data=capture(config)
  await save('data/'+seed+'.json',JSON.stringify(data)+'\n')
  console.log(seed,team+' 对 1',data.frames.length+' 帧',data.signature)
}
for(const file of ['director.mjs','check.mjs','preview.html.in','README.md'])
  await save(file,await readFile(join(base,file)),!fromSource&&file==='director.mjs')
console.log(out+' 已生成。确认 director.mjs 是自己的代码后，在包内运行 node check.mjs。')
