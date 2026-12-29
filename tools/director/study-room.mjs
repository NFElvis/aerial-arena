// The director alone runs verified programs. The model sees a bounded text
// report, never the source, an executable command, a file path or exam draw.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createRequire} from 'node:module'
import {arenas,arenaIds} from '../../src/catalog.ts'
import {sense} from '../../src/core.ts'
import {register} from '../../src/contest.ts'
import {encodeSortie,decodeSortie,reviewSortie} from '../../src/sortie.ts'
import {school} from '../duet/school.mjs'
import {opponents} from '../duet/roster.mjs'
import {need} from '../duet/files.mjs'
import {practiceDraw} from '../invite/draw.mjs'
import {recordGame} from '../invite/review.mjs'
import {hash,fixtures,withJudge} from './lesson-judge.mjs'
import {root} from './process.mjs'

export const studyRules=[
  '可随时自己查录像，无须请另一方代查。说想查什么和原因，末尾单独放一张点播单。收到数据后继续说你的判断，也可继续点播。只有以下格式由主持程序执行。',
  '【目录 0】看第0稿全部48局。【回放 1 16】看第1稿第16局。【对比 0 1 16】同开局重飞两稿。前面阶段的已试稿写成阶段.稿号，例如1.2。场号按第一个版本的练习开局。',
  '【回放 下626 17.6 18.4 0.1】首届下半场626，起止秒和步长可省略，支持上/下半场任意公开场号。【目录 下 E J 1】查首届下半场E与J的第1页，*为所有。A豆包、B DeepSeek、C MiniMax、D GLM、E Astra、F Sol、G Neon、H Helium、I Sonnet、J Opus。首届豆包参赛局也能用【对比 0 1 下1708】换入两稿。时间窗适用于回放或对比，最多100个采样点，可续查。',
  '【加练 0,1 赤砂峡谷 intercept 1】任选一稿或两稿、六张图之一、陪练 rookie/intercept/circle/pressure、1到3对红蓝互换。加练不进分，同一阶段相同地图、陪练和对数共用开局。【回放 加1.2】看本阶段第1组加练的第2条。只读赛后数据，无权改他人程序。',
  '图名 '+arenaIds.map(x=>arenas[x].name).join('、')+'。可以用【聊】继续交流。不要把样例或预想当成已发生的结果。'
].join('\n')

class RequestError extends Error{}
function requireInput(value,msg){if(!value)throw new RequestError(msg)}
const json=name=>JSON.parse(readFileSync(join(root,'cups/01',name),'utf8'))
const half=x=>x==='上'?'first':'final'
const clock=t=>(t/60).toFixed(3)
const fmt=t=>Math.round(t*100)/100
const openingCache=new Map()
function openings(phase){
  if(!openingCache.has(phase))openingCache.set(phase,json('results/'+phase+'/openings.json'))
  return openingCache.get(phase)
}
function published(phase,seat){
  const entry=json('entries.json').find(e=>e.phase===phase&&e.seat===seat)
  need(entry&&/^pilots\/[A-J]-[a-zA-Z]+\/[A-J]-(first|final)\.pilot\.js$/.test(entry.source),'公开档案异常')
  const file=readFileSync(join(root,'cups/01',entry.source),'utf8')
  need(hash(file)===entry.sha256,'首届稿件不匹配')
  return file
}
export function studyCommand(raw){
  const text=String(raw).trim()
  const m=text.match(/【(目录|回放|对比|加练)\s*([^【】\n]*)】$/u)
  return m?{kind:m[1],args:m[2].normalize('NFKC').trim().split(/\s+/).filter(Boolean),
    text:text.slice(0,m.index).trim()||'请调取'+m[1]+'。',order:m[0]}:null
}
function windowArgs(args){
  if(!args.length)return null
  const [start,end,gap=1]=args.map(Number)
  requireInput((args.length===2||args.length===3)&&args.every(x=>/^\d+(\.\d{1,3})?$/.test(x))&&
    start>=0&&end>=start&&end<=180&&gap>=0.1&&(end-start)/gap<100,'时间窗需在0～180秒，步长至少0.1秒，每次最多100个点。可分段查看。')
  return {from:Math.round(start*60),to:Math.round(end*60),step:Math.round(gap*60)}
}
const events={launch:'发射',hit:'命中',flare:'放诱饵',collision:'相撞',terrain:'地面接触',kill:'击毁',end:'终局'}
const plane=(v,action)=>{
  const p=v.self,l=v.loadout,deg=a=>Math.round(a*180/Math.PI)
  const keys=['fire','missile','flare','boost','flaps'].filter(k=>action[k])
  return [p.life,Math.round(p.y),Math.round(p.speed),deg(p.yaw),deg(p.pitch),deg(p.bank),Math.round(p.x),Math.round(p.z),
    +!!v.visible,+!!v.inRange,v.incomingTime??'-',l.selected,+!!v.locked,p.recycle,l.pending??0,p.rockets,p.ammo,
    action.select??'-',keys.join('+')||'-',fmt(action.cursorX??action.right??0),fmt(action.cursorY??action.up??0)].join('/')
}
function evidence(rec,frames,rows,span){
  const end=rec.decision.score.tick
  const {from,to,step}=span??{from:0,to:end,step:Math.max(60,Math.ceil(end/8/6)*6)}
  if(from>end)return {samples:[],events:[],ended:true}
  const samples=[]
  for(let tick=from;tick<=Math.min(end,to);tick+=step){
    const s=frames[tick],p=s.p
    const action=rec.actions[Math.floor(tick/6)]
    const dist=f=>Math.hypot(f[0].x-f[1].x,f[0].y-f[1].y,f[0].z-f[1].z)
    const prev=Math.max(0,tick-6)
    samples.push([clock(tick),Math.round(dist(p)),tick===prev?'-':Math.round((dist(frames[prev].p)-dist(p))*60/(tick-prev)),
      ...[0,1].map(i=>plane(sense(s,i),action?.[i+1]??{}))])
  }
  const detail=rows.filter(e=>e[1]>=from&&e[1]<=to&&Object.hasOwn(events,e[3]))
    .map(e=>[clock(e[1]),e[4],events[e[3]],e[6],e[8],e[9]+'/'+e[10]].join(' '))
  return {samples,events:detail}
}
const header='采样按秒、实际距离米、接近速度米/秒、蓝方、红方排列。每方为机况/高度/速度/航向角/俯仰角/滚转角/X/Z/可见/在炮线/来弹秒/已选弹/已锁定/冷却步/待切换/弹数/炮弹/请求切换/动作请求/向右/向上。1是，0否。fire机炮，missile导弹，flare诱饵，boost加力，flaps襟翼。位置与距离含赛后全图数据，动作来自真实指令，锁定和可见是该机当时的观察。事件列为秒、行为方、事件、武器、损伤、蓝/红机况。'
const firstDiff=(a,b,seat)=>{
  const diff=a.find((x,i)=>JSON.stringify(x[seat+1])!==JSON.stringify(b[i]?.[seat+1]))
  return diff?.[0]??b[a.length]?.[0]??null
}
export async function captureStudy(path,judge,plan){
  const {runContest}=createRequire(import.meta.url)(path)
  const pair=await Promise.all(plan.files.map(f=>register(f)))
  const {record,report}=await recordGame(pair,plan.game,judge,()=>{},{run:runContest})
  const {score,failures}=record.decision
  need(!failures.length,'点播时裁判判罚')
  if(plan.reference)need(hash(JSON.stringify([record.actions,record.checkpoints,record.decision]))===plan.reference,'公开回放未复现')
  if(plan.row){
    const r=plan.row
    need(score.tick===Math.round(r.end*60)&&score.points[r.seat]===r.points&&score.reason===r.reason&&
      score.life.every((x,i)=>x===r.life[i])&&r.outcome===(score.winner===2?'D':score.winner===r.seat?'W':'L'),'练习回放与原稿成绩不符')
  }
  const tape=await encodeSortie(record)
  const replay=reviewSortie(await decodeSortie(tape,judge),judge,true)
  need(replay.corrections===0,'点播回放存在校正')
  return {record,tape,events:report.events,frames:replay.frames}
}
function historyPlan(ref){
  const phase=half(ref[0]),number=Number(ref.slice(1))
  const row=openings(phase)[number-1]
  requireInput(row&&row[0]===number,'首届该半场无此公开局号')
  const [no,map,draw,blue,red,reference]=row
  return {game:{no,map,draw,blue,red},files:[published(phase,blue),published(phase,red)],reference,label:ref,seat:blue==='A'?0:red==='A'?1:null}
}
function fromPractice(v,no){
  const row=v.trial.rows[no-1]
  requireInput(row&&row.id===no,'练习局号只能选1～48')
  const {vs,map,draw,seat}=row
  const expected=fixtures(v.trial.seed)[no-1]
  need(Object.keys(expected).every(k=>expected[k]===row[k]),'练习表与开局不符')
  const files=[v.file,school()[vs]]
  return {game:{no,map,draw,blue:seat?vs:'豆包',red:seat?'豆包':vs},files:seat?files.reverse():files,row,seat}
}
function directory(args,get){
  if(['上','下'].includes(args[0])){
    const [phase,a='*',b='*',page='1']=args
    requireInput(args.length<=4&&[a,b].every(x=>/^[A-J*]$/.test(x))&&/^[1-9]\d*$/.test(page),'示例【目录 下 E J 1】')
    const list=openings(half(phase)).filter(([,m,d,x,y])=>[a,b].every(k=>k==='*'||k===x||k===y))
    const slice=list.slice((page-1)*24,page*24)
    requireInput(slice.length,'没有这一页')
    return '首届'+phase+'半场第'+page+'/'+Math.ceil(list.length/24)+'页。'+slice.map(([n,m,d,x,y])=>n+' '+arenas[m].name+' '+x+'对'+y).join('，')
  }
  requireInput(args.length===1,'示例【目录 0】')
  const v=get(args[0])
  return '第'+v.label+'稿 · 局号 地图 陪练 座次 胜平负 得分 结局\n'+v.trial.rows.map(r=>[r.id,arenas[r.map].name,r.vs,r.seat?'红':'蓝',r.outcome,r.points,r.reason].join(' ')).join('\n')
}
export function studyRoom({capture,save,previous={},lane,round}){
  const flights=[]
  return async function review({order,role,drafts,index}){
    const cmd=studyCommand(order)
    const get=ref=>{
      requireInput(typeof ref==='string'&&/^(?:[1-4]\.)?(?:0|[1-9]\d*)$/.test(ref),'请输入本班已试稿号')
      const [n,i]=ref.includes('.')?ref.split('.').map(Number):[round,Number(ref)]
      const d=n===round?drafts[i]:n<round?previous[n]?.[i]:null
      requireInput(d?.file&&d.trial&&!d.trial.stats.all.penalties,'只能使用本班已验证、无判罚的稿件')
      need(hash(d.file)===d.trial.source,'试飞版本不一致')
      return {...d,label:ref}
    }
    try{
      requireInput(cmd,'未识别点播单')
      const {kind,args}=cmd
      const ticket={index,kind,role,order,round,lane,clips:[]}
      if(kind==='目录')return {...ticket,text:directory(args,get)}
      let span=null,plans=[]
      if(kind==='加练'){
        const [refs='',location,vs,n='1']=args
        const map=arenaIds.find(m=>m===location||arenas[m].name===location)
        const versions=refs.split(',').map(get)
        requireInput(new Set(versions.map(v=>v.trial.source)).size===versions.length,'两稿内容完全一样，请用单稿加练。')
        requireInput(args.length<=4&&map&&opponents.includes(vs)&&/^[123]$/.test(n)&&versions.length<=2,'示例【加练 0,1 天柱峰林 pressure 1】。限一或两稿和1～3对。')
        for(let pair=0;pair<Number(n);pair++){
          const draw=practiceDraw(map,parseInt(hash(['study-v1',round,map,vs,pair].join('/')).slice(0,12),16),pair+1)
          for(const seat of [0,1])for(const v of versions){
            const files=[v.file,school()[vs]]
            plans.push({seat,files:seat?files.reverse():files,label:'第'+v.label+'稿',game:{no:plans.length+1,map,draw,blue:seat?vs:'豆包',red:seat?'豆包':vs}})
          }
        }
        ticket.group=flights.length+1
      }else if(kind==='回放'&&/^加\d+\.\d+$/.test(args[0])){
        const [a,b]=args.shift().slice(1).split('.').map(Number)
        const plan=flights[a-1]?.[b-1]
        requireInput(plan,'没有这一条加练，请核对组号与条号')
        plans=[plan]
        span=windowArgs(args)
      }else{
        const isArchive=x=>/^[上下][1-9]\d*$/.test(x)
        if(kind==='回放'&&isArchive(args[0]))plans=[historyPlan(args.shift())]
        else{
          const versions=args.splice(0,kind==='对比'?2:1).map(get)
          requireInput(versions.length===(kind==='对比'?2:1),'请填写稿号和局号')
          const ref=args.shift()
          requireInput(isArchive(ref)||/^[1-9]\d*$/.test(ref),'请填写公开局号或本班练习局号')
          const start=isArchive(ref)?historyPlan(ref):fromPractice(versions[0],Number(ref))
          requireInput(start.seat!==null,'只能替换首届豆包所在座位')
          plans=versions.map(v=>{
            const files=[...start.files]
            files[start.seat]=v.file
            return {...start,files,reference:null,row:files[start.seat]===start.files[start.seat]?start.row:null,label:'第'+v.label+'稿'}
          })
        }
        span=windowArgs(args)
      }
      const summary=[],details=[]
      let before
      const run=async play=>{
        for(const plan of plans){
          const {record,tape,events:ev,frames}=await play(plan)
          const {life,points,tick,winner,reason}=record.decision.score
          const {blue,red,no,map,draw}=plan.game
          const file='replays/study-'+lane+'-'+round+'-'+index+'-'+(ticket.clips.length+1)+'.sortie.json'
          save(file,tape)
          const clip={file,hash:hash(tape),life,points,tick,winner,end:reason,map,blue,red,no,label:plan.label,seat:plan.seat,drawId:hash(draw)}
          ticket.clips.push(clip)
          summary.push((ticket.group?'加'+ticket.group+'.'+ticket.clips.length+' ':'')+plan.label+' '+arenas[map].name+' 蓝'+blue+'对红'+red+' '+clock(tick)+'秒 '+reason+'，蓝红机况'+life.join('/')+'，积分'+points.join('/'))
          if(kind!=='加练'){
            const data=evidence(record,frames,ev,span)
            clip.window=span
            details.push(plan.label+(data.ended?' 在时间窗前已经结束。':'\n'+data.samples.map(x=>x.join(' ')).join('\n')+'\n事件 '+(data.events.length?data.events.slice(0,45).join('，'):'此段无武器或终局事件')+(data.events.length>45?'（仅列前45项，缩短时间窗可细查）':'')))
            if(before){
              ticket.diffTick=firstDiff(before,record.actions,plan.seat)
              summary.push(ticket.diffTick==null?'两稿控制输入未见差异':'豆包控制输入首次不同或一方已结束于'+clock(ticket.diffTick)+'秒')
            }
            before=record.actions
          }
        }
      }
      if(capture)await run(capture)
      else await withJudge((path,judge)=>run(p=>captureStudy(path,judge,p)))
      if(ticket.group)flights.push(plans)
      return {...ticket,summary:summary.join('\n'),text:summary.join('\n')+(details.length?'\n'+header+'\n'+details.join('\n'):'\n加练独立记账，不进入练习分或比赛分。')}
    }catch(e){
      if(e instanceof RequestError)return {index,kind:cmd?.kind,role,order,lane,round,error:true,clips:[],text:e.message}
      throw e
    }
  }
}
