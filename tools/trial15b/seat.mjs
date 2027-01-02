// The only filesystem API exposed to a pilot author. Never import a submitted module.
import {mark,blob,safeText,version} from './archive.mjs'
import {existsSync, readdirSync, statSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {inRoot,textFile,rootOnly,need,atom,readJSON} from '../duet/files.mjs'

export const maps=['coast','canyon','fjord','city','caldera','pillars']
export const seats=['A','B','C','D']
export const digest=s=>createHash('sha256').update(s).digest('hex')
export const encode=o=>JSON.stringify(o)+'\n'
export const save=(file,o)=>atom(file,encode(o))
export const trainer=root=>join(root,'referee','train.mjs')
export const folder=(root,id)=>{need(seats.includes(id),'无效席号');return join(root,'seats',id)}
const valid=name=>typeof name==='string'&&/^[a-zA-Z][a-zA-Z0-9_-]{0,45}\.(js|json|txt|md)$/.test(name)
const fields=(o,allowed)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(x=>allowed.includes(x))
export function collect(work,file='team.json'){
  need(valid(file)&&file.endsWith('.json'),'需要本席 JSON 文件名')
  const body=JSON.parse(textFile(work,file,20000).replace(/^\uFEFF/,''))
  need(fields(body,['default','maps'])&&fields(body.maps??{},maps),'需要 default 和可选 maps，地图只用六个代号')
  const team={default:body.default,maps:body.maps??{},sources:{}}
  for(const cfg of [body.default,...Object.values(team.maps)]){
    need(fields(cfg,['entry','kits','pilots'])&&['cruise','pincer','cover','trail'].includes(cfg.entry),'每个完整方案需要合法 entry')
    need(['kits','pilots'].every(k=>Array.isArray(cfg[k])&&cfg[k].length===2&&cfg[k].every(v=>typeof v==='string')),'每个方案都需要两个 kits 和两个 pilots')
    for(const kit of cfg.kits)need(/^[a-z]+:[a-z]+:[A-Z-]{8}(:[a-z]+)?$/.test(kit),'配装格式应为 jet:gun:XXXXXXXX[:missile]')
    for(const path of cfg.pilots){
      need(valid(path)&&path.endsWith('.js'),'程序只允许本席的 .js 文件')
      const code=textFile(work,path,131072)
      need(code.trim()&&code.length<=32768,'程序须为 1–32768 个字符')
      team.sources[path]=code
    }
  }
  return team
}
export async function game(api,engine,team,rival,map,seed,flip,seconds,trace=false){
  const blue=flip?rival:team,red=flip?team:rival,pilots=[]
  const args=['--rules','R15B','--team','2','--red','2','--map',map,'--seed',String(seed),'--seconds',String(seconds)]
  for(const [side,t] of [blue,red].entries()){
    if(!t)continue
    const p=t.maps[map]??t.default
    args.push(side?'--redEntry':'--entry',p.entry)
    for(let i=0;i<2;i++){
      args.push((side?'--redKit':'--kit')+(i+1),p.kits[i])
      pilots.push({id:side?[0,3][i]:i+1,source:t.sources[p.pilots[i]]})
    }
  }
  const {config}=await api.settings(args)
  const frames=[]
  const sim=!trace?engine:{...engine,stepRaid(s,inputs){
    engine.stepRaid(s,inputs)
    const f=s.events.filter(e=>['hit','launch','kill','flare','crash','switch'].includes(e.type))
    if(s.tick%60===0||s.winner||f.length)frames.push([s.tick,...s.p.map((p,i)=>[p.x,p.y,p.z,p.speed,p.life,s.target[i]].map(Math.round)),f.map(e=>[e.type,e.actor,e.target,e.weapon??e.detail,e.value])])
  }}
  const {row}=await api.practiceRound(config,()=>{frames.length=0;return api.play(sim,config,pilots,false)})
  const side=flip?'red':'blue'
  const planes=row.planes.filter(p=>p.side===side)
  return {map,seed,side,score:row.winner==='draw'?.5:+(row.winner===(flip?'boss':'team')),seconds:row.seconds,first:row.firstHitTick/60||null,
    reason:row.reason,planes:planes.map(({id,life,outAt,damage,friendly,byWeapon,usage})=>({id,life,outAt,damage,friendly,byWeapon,calls:usage?.calls,peak:usage?.peak})),
    ...(trace?{frames}:{})}
}
const integer=(s,min,max)=>{const n=Number(s);need(Number.isSafeInteger(n)&&n>=min&&n<=max,'数值超出范围 '+min+'–'+max);return n}
export function toolsFor(root,id){
  const home=folder(rootOnly(root),id),work=rootOnly(join(home,'Work')),internal=join(home,'control')
  let cached
  const get=async()=>cached??=import(pathToFileURL(trainer(root))).then(async api=>({api,engine:await api.loadEngine(await api.buildEngine())}))
  function status(){
    const file=join(internal,'clock.json')
    if(!existsSync(file))return {phase:'ready',remaining:3600}
    const {start,end,phase,heartbeat}=readJSON(file)
    const remaining=Math.max(0,Math.ceil((end-(phase==='running'?Date.now():heartbeat))/1000))
    const committed=existsSync(join(internal,'accepted.json'))
    return {phase:phase==='running'&&!remaining?'expired':phase,remaining,elapsed:Math.floor((Date.now()-start)/1000),committed}
  }
  function running(){
    const s=status()
    need(s.phase==='running'&&s.remaining>0,'当前未开放或已截止')
    need(!s.committed||!readJSON(join(internal,'accepted.json')).finish,'已主动封卷')
  }
  const execute=async (op,a,meta)=>{
    if(op==='arena'&&a.args?.[0]==='status')return status()
    running()
    const name=a.path
    if(op==='list')return readdirSync(work).filter(valid).map(path=>[path,statSync(inRoot(work,path)).size])
    if(['read','write','replace'].includes(op)){
      need(valid(name),'只允许本席单层文件，英文开头，扩展名 js/json/txt/md')
      if(op==='read')return textFile(work,name,1200000).slice(integer(a.offset??0,0,1200000),integer(a.offset??0,0,1200000)+integer(a.limit??32000,1,48000))
      need(!['flight.md','rules.md','prompt.md'].includes(name.toLowerCase()),'资料只读')
      need(typeof a.text==='string','text 需为文本')
      let text=a.text
      if(op==='replace'){
        const old=textFile(work,name,180000)
        need(typeof a.old==='string'&&a.old&&old.split(a.old).length===2,'old 必须且只能出现一次')
        text=old.replace(a.old,()=>a.text)
      }
      need(text.length<=(name.endsWith('.js')?32768:48000),'文件过长')
      const target=inRoot(work,name)
      need(existsSync(target)||readdirSync(work).length<80,'单席最多 80 个文件')
      if(existsSync(target))meta.before=blob(internal,textFile(work,name,1200000))
      meta.after=blob(internal,text)
      running()
      atom(target,text)
      return {path:name,chars:text.length,...status()}
    }
    need(op==='arena'&&Array.isArray(a.args)&&a.args.every(x=>typeof x==='string'),'使用 arena 的 args 字符串数组')
    const [task,map='coast',raw='1001',count='1',seconds='150',vs='auto',own='team.json']=a.args
    if(task==='note'){
      need(a.args.length===2&&map.trim()&&map.length<=400,'留一句 1–400 字可公开的记录')
      meta.text=safeText(map,400)
      try{meta.tag=version(internal,collect(work))}catch{}
      return {recorded:true,...status()}
    }
    const {api,engine}=await get()
    if(['check','submit','finish'].includes(task)){
      need(a.args.length===1,'检查和交卷固定读取 team.json')
      const team=collect(work)
      meta.tag=version(internal,team)
      for(const x of [team.default,...Object.values(team.maps)]){
        await api.settings(['--rules','R15B','--red','2','--kit1',x.kits[0],'--kit2',x.kits[1]])
      }
      for(const [i,m] of maps.entries())for(const flip of [false,true]){
        running();await game(api,engine,team,null,m,8100+i,flip,2)
      }
      const tag=digest(encode(team))
      if(task!=='check'){
        if(task==='finish')need(status().remaining<=300,'最后五分钟才可主动结束。现在可以 submit 保存，并继续改进')
        meta.details={entry:team.default.entry,kits:team.default.kits,pilots:team.default.pilots}
        const notes=existsSync(join(work,'notes.md'))?blob(internal,textFile(work,'notes.md',160000)):null
        const record={tag,team,at:Date.now(),finish:task==='finish',notes}
        running()
        const path=join(internal,'history',tag+'.json')
        if(!existsSync(path))save(path,record)
        save(join(internal,'submissions',record.at+'-'+tag+'.json'),record)
        save(join(internal,'accepted.json'),record)
      }
      return {ok:true,task,tag,...status()}
    }
    need(['practice','trace'].includes(task)&&a.args.length<=7&&(maps.includes(map)||map==='all'),'命令用 status/check/practice/trace/submit/finish，详见 RULES.md')
    const team=collect(work,own),other=vs==='auto'?null:collect(work,vs)
    meta.tag=version(internal,team)
    meta.details={map,seed:Number(raw),own,vs,opponent:other?version(internal,other):'auto',task,seconds:Number(seconds)}
    const games=integer(count,1,8),ticks=integer(seconds,1,150),seed=integer(raw,1,2147483600)
    const areas=map==='all'?maps:[map]
    need(games*areas.length<=8,'每次至多八组换边。六图请设 count 为 1')
    const detail=task==='trace'
    if(detail)need(games===1&&areas.length===1,'trace 每次仅一图一组')
    const rows=[]
    for(const [i,m] of areas.entries())for(let j=0;j<games;j++)for(const flip of [false,true]){
      running()
      const r=await game(api,engine,team,other,m,seed+i*games+j,flip,ticks,detail)
      if(detail){
        const {frames}=r
        delete r.frames
        const path='trace-'+r.side+'.json'
        atom(inRoot(work,path),encode(frames));r.trace=path
        r.trackFile=blob(internal,encode(frames))
      }
      rows.push(r)
    }
    const short=rows.map(r=>({map:r.map,seed:r.seed,side:r.side,score:r.score,first:r.first,end:r.seconds,hp:r.planes.map(p=>p.life),damage:r.planes.map(p=>p.damage)}))
    meta.details.record=blob(internal,encode(rows))
    meta.details.rows=short
    meta.games=rows.length;meta.points=rows.reduce((n,r)=>n+r.score,0)
    atom(inRoot(work,'practice.json'),encode(rows))
    return {points:rows.reduce((v,r)=>v+r.score,0),games:rows.length,rows:short,details:'practice.json',...status()}
  }
  async function act(op,a={}){
    const start=Date.now(),cmd=op==='arena'&&Array.isArray(a.args)?a.args[0]:op
    const kinds={list:'call',read:'call',write:'write',replace:'write',note:'note',practice:'practice',trace:'practice',submit:'submit',finish:'finish',status:'call',check:'check'}
    const names={list:'查看文件',read:'阅读',write:'写入',replace:'修改',note:'选手手记',practice:'换边练习',trace:'轨迹分析',submit:'保存版本',finish:'封卷',status:'查询时钟',check:'短试校验'}
    const label=Object.hasOwn(names,cmd)?names[cmd]:'未知命令'
    const meta=valid(a?.path)?{file:a.path}:{}
    try{
      const value=await execute(op,a,meta)
      if(status().phase==='running')mark(internal,kinds[cmd]??'call',label,{...meta,ok:true,ms:Date.now()-start})
      return value
    }catch(e){
      if(status().phase==='running')mark(internal,'error',label+'失败',{...meta,text:safeText(e.message,300),ok:false,ms:Date.now()-start})
      throw e
    }
  }
  return {act,status}
}
