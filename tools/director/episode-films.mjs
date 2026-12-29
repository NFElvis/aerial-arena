import {replayCase,hash,fixtures} from './lesson-judge.mjs'
import {school} from '../duet/school.mjs'
import {students,titles,batchKey} from './episode-arena.mjs'
import {need} from '../duet/files.mjs'

const nearest=list=>[...list].sort((a,b)=>
  Number(a.winner===2)-Number(b.winner===2)||
  Math.abs(a.life[0]-a.life[1])-Math.abs(b.life[0]-b.life[1])||
  a.tick-b.tick||a.no-b.no)[0]
export function picks(stage,rows){
  const out=new Map()
  const pick=(g,reason)=>{
    if(!g)return
    if(out.has(g.no))out.get(g.no).reason+='、'+reason
    else out.set(g.no,{g,reason})
  }
  if(stage==='duel'){
    const decisive=rows.filter(g=>g.winner!==2&&Math.max(...g.life)<90)
    const g=nearest(decisive.length?decisive:rows)
    pick(g,'猜师父')
    pick(rows.find(x=>x.map===g.map&&x.draw===g.draw&&x.seat!==g.seat),'同开局换边')
    const action=nearest(decisive.filter(x=>x.reason==='战机被击毁'&&x.no!==g.no))
    pick(action,'低机况武器绝杀')
  }
  for(const id of students){
    const mine=rows.filter(x=>x.id===id)
    if(stage==='masters'){
      for(const vs of ['E','J']){
        const list=mine.filter(x=>x.vs===vs)
        const wins=list.filter(x=>x.winner===x.seat)
        if(wins.length){
          pick(wins[0],'首次获胜')
          pick(wins.find(x=>x.reason==='战机被击毁'),'首次武器击毁')
          if(wins.length<=4)for(const g of wins)if(!out.has(g.no))pick(g,'其余胜场')
        }else pick([...list].sort((a,b)=>a.life[1-a.seat]-b.life[1-b.seat]||b.tick-a.tick)[0],'对方最低机况')
      }
    }
    if(stage==='exam'||stage==='mid'){
      const original=new Map(rows.filter(x=>x.id==='Base').map(g=>[g.draw+'/'+g.seat,g]))
      const base=g=>original.get(g.draw+'/'+g.seat)
      const delta=g=>g.points[g.seat]-base(g).points[g.seat]
      const peak=Math.max(...mine.map(delta))
      const best=nearest(mine.filter(g=>delta(g)===peak))
      pick(best,'对照选片')
      pick(base(best),'同开局原稿')
    }
  }
  return [...out.values()]
}

export async function finishTapes({result,read,sourceFile,save,judge,update}){
  const films=[]
  function write(id,text,details){
    const file='replays/'+id+'.sortie.json'
    save(file,text)
    const {decision:{score},fixture}=JSON.parse(text).record
    films.push({...details,file,map:fixture.map,life:score.life,tick:score.tick,end:score.reason,hash:hash(text)})
  }
  update('第 1708 局 · 四路重飞')
  for(const lane of students){
    const {tapes,data}=await replayCase(result.versions[lane],1708,{allowKit:true})
    if(lane===students[0])write('1708-Base',tapes[0],{stage:'revisit',no:1708,blue:'J',red:'Base',reason:'首届公开原版',diffTick:null})
    write('1708-'+lane,tapes[1],{stage:'revisit',no:1708,blue:'J',red:lane,reason:'同开局重飞',diffTick:data.diffTick})
  }
  const firstDiff=films.map(f=>f.diffTick).filter(Number.isInteger)
  result.firstFork=firstDiff.length?Math.min(...firstDiff):null
  for(const stage of ['mid','duel','exam','masters']){
    const {rows,hashes}=read(stage+'.json')
    const sources=stage==='mid'?{Base:result.versions.Base,...Object.fromEntries(students.map(k=>[k,sourceFile(k+'/r2-selected.pilot.js')]))}:result.versions
    for(const id of Object.keys(sources))need(hash(sources[id])===hashes[id],'选片与封卷不一致')
    for(const {g,reason} of picks(stage,rows)){
      update('核验补片 · '+stage+' #'+g.no)
      const [blue,red]=g.seat?[g.vs,g.id]:[g.id,g.vs]
      write(stage+'-'+g.no,await judge.tape(g,sources),{stage,no:g.no,blue,red,reason})
    }
  }
  // Select the largest before/after score or damage change for each classroom.
  const drills=school()
  for(const lane of students){
    const c=result.classes[lane]
    let best
    for(const r of c.rounds)for(const d of r.drafts.slice(1)){
      const file=index=>lane+'/r'+r.round+'-'+(index?'draft-'+index:'start')
      const prev=read(file(d.parent)+'.json'),next=read(file(d.id)+'.json')
      if(prev.stats.all.penalties||next.stats.all.penalties)continue
      next.rows.forEach((row,i)=>{
        const old=prev.rows[i]
        const weight=Math.abs(row.points-old.points)*1000+Math.abs(row.damage-old.damage)
        if(!best||weight>best.weight)best={weight,r:r.round,pair:[{row:old,file:file(d.parent),draft:d.parent},{row,file:file(d.id),draft:d.id}]}
      })
    }
    if(!best)continue
    for(const {row,file,draft} of best.pair){
      const source=sourceFile(file+'.pilot.js')
      const seat=row.seat
      const data=read(file+'.json')
      const list=fixtures(data.seed).map((g,i)=>({...g,id:'ME',no:i+1}))
      const key=batchKey(data.judge.toolHash,true,list,{ME:source,...drills})
      const batch=read('batches/'+key+'.json')
      const raw=batch.rows[row.id-1]
      need(batch.key===key&&batch.digest===hash(JSON.stringify(batch.rows))&&data.source===hash(source)&&
        raw.points[seat]===row.points&&raw.outcome===row.outcome,'练习原始回执不匹配')
      const game={...row,no:row.id,id:lane,tick:raw.tick,points:raw.points,winner:row.outcome==='D'?2:row.outcome==='W'?seat:1-seat}
      update('练习片 · '+titles[lane]+' 第'+best.r+'课 第'+draft+'稿')
      write('practice-'+lane+'-'+draft,await judge.tape(game,{[lane]:source,...drills}),
        {stage:'practice',no:row.id,blue:seat?row.vs:lane,red:seat?lane:row.vs,reason:titles[lane]+' 第'+best.r+'课 第'+draft+'稿'})
    }
  }
  return films
}
