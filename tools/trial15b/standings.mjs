// Local, post-event reporting only. Read the public fields of the final
// score sheet and submissions. Never embed player source, session or notes.
import {createHash} from 'node:crypto'
import {readFileSync,lstatSync,realpathSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {atom} from '../duet/files.mjs'
import {arenas,arenaIds,guns,missiles} from '../../src/catalog.ts'
import {fleet} from '../../src/fleet.ts'
import {formations} from '../../src/raid/rules.ts'
import {parsePack,packed,describePack,totalStores,primaryIds,glyph} from '../../src/payload.ts'
import {schedule} from './judge.mjs'

const entrants=[...'ABCD'],controls=[...'EFG']
const labels={'gemini-4-neon':'Gemini 4 Neon','gpt-6.2-sol':'GPT-6.2 Sol','gpt-6.3-astra':'GPT-6.3 Astra','deepseek-flash':'DeepSeek Flash'}
const requireTrue=(v,m)=>{if(!v)throw new Error(m)}
const n=x=>Number.isFinite(x)?x:0
const clock=t=>t==null?null:Math.round(n(t)*100/60)/100
const pick=(o,keys)=>Object.fromEntries(keys.map(k=>[k,o[k]]))
const short=(v,length=100)=>String(v??'').replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,' ').slice(0,length)
const weaponLabel=k=>Object.hasOwn(weapons,k)?weapons[k].name:'其他'
const weapons={...guns,...missiles}
const mapNames=Object.fromEntries(arenaIds.map(id=>[id,arenas[id].name]))
function read(root,parts){
  let p=root
  for(const [i,part] of parts.entries()){
    p=join(p,part)
    const st=lstatSync(p)
    requireTrue(!st.isSymbolicLink()&&(i===parts.length-1?st.isFile()&&st.nlink===1&&st.size<32*1024*1024:st.isDirectory()),'仅接受赛区普通文件')
  }
  return JSON.parse(readFileSync(p,'utf8').replace(/^\uFEFF/,''))
}
function station(spec){
  const [jet,gun,pack,first,...other]=spec.split(':')
  requireTrue(!other.length&&Object.hasOwn(fleet,jet)&&primaryIds.includes(gun)&&parsePack(pack)&&
     (first===undefined||Object.hasOwn(glyph,first)&&pack.includes(glyph[first])),'封卷挂载异常')
  const kit=packed({jet,gun,missile:first??'standard'},pack)
  return {jet:fleet[jet].name,gun:guns[gun].name,pack,stores:describePack(kit.pack),first:totalStores(kit.pack)?missiles[kit.missile].name:'无'}
}
function crew(id,lineup,record){
  const {team,tag}=record
  requireTrue(team?.default&&tag===createHash('sha256').update(JSON.stringify(team)+'\n').digest('hex'),id+' 席封卷指纹不符')
  const model=lineup.players?.[id]?.model
  requireTrue(typeof model==='string'&&/^[a-zA-Z0-9_.-]{1,60}$/.test(model),id+' 席模型名异常')
  const maps={}
  for(const map of arenaIds){
    const plan=team.maps?.[map]??team.default
    requireTrue(Object.hasOwn(formations,plan.entry)&&plan.kits?.length===2,id+' 席编队异常')
    maps[map]={entry:formations[plan.entry],kits:plan.kits.map(station)}
  }
  return {name:Object.hasOwn(labels,model)?labels[model]:model,tag:tag.slice(0,12),maps}
}
const side=(g,id)=>id===1||id===2?g.blue:g.red
function compact(g,expected){
  const base=pick(g,['id','map','blue','red','seed','winner','score'])
  requireTrue(expected&&Object.entries(expected).every(([k,v])=>g[k]===v),'排程与对局不符 '+g.id)
  const dir=String(g.id).padStart(3,'0')+'-'+g.blue+g.red+'-'+g.map
  const penalty=g.faults?.length
  const parties=[g.blue,g.red]
  requireTrue(g.winner===null||parties.includes(g.winner),'未知胜方 '+g.id)
  // Both draws and double faults have a null winner. Only draws earn points.
  const scores=parties.map(k=>g.winner===null?(penalty?0:.5):+(k===g.winner))
  requireTrue(g.score?.length===2&&scores.every((s,i)=>s===g.score[i]),'计分与胜方冲突 '+g.id)
  base.scope=parties.every(k=>controls.includes(k))?'reference':parties.every(k=>entrants.includes(k))?'main':'benchmark'
  base.dir=dir
  base.retry=!!g.hostRetry
  if(penalty){
    requireTrue(!g.replay&&parties.every((k,i)=>g.faults.some(f=>f.side===k)===(scores[i]===0)),'判罚席位不符 '+g.id)
    const faults=g.faults.map(f=>{
      requireTrue(Number.isInteger(f.seat)&&f.seat>=0&&f.seat<=3&&f.side===side(g,f.seat),'判罚机位不符 '+g.id)
      return {side:f.side,plane:[1,1,2,2][f.seat],at:f.tick<0?null:clock(f.tick),message:short(f.message,160)}
    })
    return {...base,faults}
  }
  requireTrue(g.replay?.path==='games/'+dir+'/full.raid.json'&&g.tactics&&g.run?.planes?.length===4,'录像索引或战况缺失 '+g.id)
  const t=g.tactics
  const planes=[1,2,0,3].map(id=>{
    const p=g.run.planes.find(x=>x.id===id)
    requireTrue(p&&p.side===((id===1||id===2)?'blue':'red')&&Object.hasOwn(fleet,p.jet),'机位不符 '+g.id)
    const weaponsUsed=Object.entries(p.byWeapon??{}).filter(([,value])=>value>0)
      .map(([k,value])=>[weaponLabel(k),n(value)])
    return {jet:fleet[p.jet].name,life:n(p.life),damage:n(p.damage),friendly:n(p.friendly),out:clock(p.outAt),weapons:weaponsUsed}
  })
  return {...base,sha256:/^[a-f0-9]{64}$/.test(g.replay.sha256)?g.replay.sha256:null,
    seconds:n(g.run.seconds),reason:short(g.run.reason),planes,
    first:clock(t.firstDamageTick),down:clock(t.firstOutTick),last:clock(t.lastDamageTick),
    ...Object.fromEntries(['firstHeadOn','comeback','timedOut'].map(k=>[k,!!t[k]])),
    ...Object.fromEntries(['headOn','dive','crossfire','cover','damage','missileDamage','longestTurn','crashes','ground','requests','radio','launches'].map(k=>[k,n(t[k])]))}
}
function validateTable(table,rows,scope){
  requireTrue(table?.length===4&&entrants.every(id=>table.some(t=>t.team===id)),'计分表席位不完整')
  return table.map(t=>{
    const games=rows.filter(g=>g.scope===scope&&(g.blue===t.team||g.red===t.team))
    const scores=games.map(g=>g.score[+(g.red===t.team)])
    const expected={games:games.length,points:scores.reduce((a,b)=>a+b,0),
      wins:scores.filter(x=>x===1).length,draws:scores.filter(x=>x===.5).length,losses:scores.filter(x=>x===0).length,
      faults:games.filter(g=>g.faults?.some(f=>f.side===t.team)).length,rank:1+table.filter(s=>s.points>t.points).length}
    requireTrue(Object.entries(expected).every(([k,v])=>v===t[k]),t.team+' 席积分与对局记录不符')
    return {team:t.team,...expected}
  }).sort((a,b)=>a.rank-b.rank)
}
export function standingsData(report,lineup,sealed){
  requireTrue(['match','rehearsal'].includes(report.mode)&&report.games===252&&report.rows?.length===252&&lineup.rules==='AA-R15B','等待双机测试赛 252 场完整战报')
  const players=Object.fromEntries(entrants.map(id=>[id,crew(id,lineup,sealed[id])]))
  const seeds=arenaIds.map(m=>report.rows.find(g=>g.map===m)?.seed)
  if(lineup.openingCommitment)requireTrue(createHash('sha256').update(JSON.stringify(seeds)+'\n').digest('hex')===lineup.openingCommitment,'开局编号与赛前留底不符')
  const plan=schedule(seeds)
  const rows=report.rows.map((g,i)=>compact(g,plan[i]))
  return {demo:report.mode==='rehearsal',maps:mapNames,players,rows,
    main:validateTable(report.standings,rows,'main'),benchmark:validateTable(report.benchmarks,rows,'benchmark')}
}
export function renderStandings(directory){
  const root=realpathSync.native(resolve(directory))
  const report=read(root,['results','results.json']),lineup=read(root,['lineup.json'])
  const sealed=Object.fromEntries(entrants.map(id=>[id,read(root,['seats',id,'control','sealed.json'])]))
  const data=standingsData(report,lineup,sealed)
  const template=readFileSync(new URL('./standings.html',import.meta.url),'utf8')
  const json=JSON.stringify(data).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026')
  const path=join(root,'本场战报.html')
  atom(path,template.replace('/*REPORT*/null',()=>json))
  return path
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  requireTrue(process.argv.length===3,'用法 node tools/trial15b/standings.mjs <赛区根目录>')
  console.log(renderStandings(process.argv[2]))
}
