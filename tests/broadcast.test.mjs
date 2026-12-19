import {arenas} from '../src/venues.ts'
import {arenaIds} from '../src/catalog.ts'
import {airCamera} from '../src/airCamera.ts'
import {advanceCredits,cameraAt,playThrough,programmeEdit,replayLength,replayTick,studioShot,targetOpacity} from '../src/airEdit.ts'
import {endingPlan} from '../src/duelEnd.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {PerspectiveCamera} from 'three'
import {broadcastExample,courtExample} from '../tools/court-example.mjs'
import {decodeSortie,reviewSortie} from '../src/sortie.ts'
import {clone,create,position} from '../src/core.ts'
import {rundown,paceAt,shotAt,cueAt} from '../src/broadcast.ts'
import {exhibitionFilm,exhibitionProgramme,programme} from '../src/cupCast.ts'
import {callMatch,evidence,lineAt} from '../src/commentary.ts'
import {crossingCamera} from '../src/crossingCamera.ts'
import {trailShot} from '../src/trailView.ts'
import {createCup,settle,upcoming} from '../src/tournament.ts'

const build={commit:'a'.repeat(40),fingerprint:'b'.repeat(64)}
const recordings=await broadcastExample(build)
const legs=await Promise.all(recordings.harbour.map(async item=>{
  const record=await decodeSortie(gunzipSync(Buffer.from(item.gzip,'base64')).toString(),build)
  return {record,frames:reviewSortie(record,build).frames}
}))

test('六个空域对外统一四字名，地图编号保持不变，开场按显示名解说',()=>{
  assert.deepEqual(Object.keys(arenas),arenaIds)
  assert.equal(arenas.city.name,'霓湾新城')
  for(const map of arenaIds){
    const title=arenas[map].name
    assert.equal(title.length,4)
    const start=create(false,19,{map})
    assert.equal(start.p[0].map,map)
    assert.ok(evidence([start],0,['蓝','红'])[0].text.startsWith(title+'上空'))
  }
})

test('两套霓湾新城表演赛分开收藏，旅者与烛尾的换边赛由原程序实飞，第二局 1% 翻盘',async()=>{
  // Supply the same build-time constant that the single-file page sees.
  globalThis.CAST_EXAMPLE=recordings
  try{
    const regular=exhibitionProgramme(),special=exhibitionProgramme('voyager')
    assert.deepEqual(regular.episodes[0].duel,['烛尾','回声'])
    assert.equal(regular.episodes[0].tape,'harbour.1')
    for(const episode of [...regular.episodes,...special.episodes])
      assert.ok(episode.title.startsWith(arenas.city.name+'表演赛'))
    assert.equal(new Set([...regular.episodes,...special.episodes].map(e=>e.tape)).size,4)
    assert.deepEqual(special.episodes.map(e=>e.duel),[['旅者','烛尾'],['烛尾','旅者']])
    assert.deepEqual(special.episodes[1].before,[0,3])
    assert.deepEqual(special.episodes[1].after,[3,3])
    assert.equal(special.episodes[1].award,undefined)
    for(const [i,item] of special.episodes.entries()){
      const film=exhibitionFilm(special.example,i)
      const record=await decodeSortie(gunzipSync(await film.arrayBuffer()).toString(),build)
      assert.deepEqual(record.fixture.players.map(p=>p.callsign),item.duel)
      assert.equal(record.fixture.players[i].identity,'id:voyager')
      assert.equal(record.fixture.players[i].kit.missile,'horizon')
      const {corrections,frames}=reviewSortie(record,build)
      assert.equal(corrections,0)
      assert.equal(record.decision.score.tick,[1362,2142][i])
      assert.deepEqual(record.decision.score.life,[i?1:68,0])
      if(i===1)assert.deepEqual(frames[1467].p.map(p=>p.life),[1,9])
    }
  }finally{delete globalThis.CAST_EXAMPLE}
})

test('锦标赛按总分给竞技王牌颁发本人徽记，不取最后一局的蓝方',async()=>{
  const {fixture}=await decodeSortie(gunzipSync(Buffer.from(recordings.voyager[0].gzip,'base64')).toString(),build)
  const cup=createCup(fixture.players,'league','city',build.fingerprint)
  const tie=upcoming(cup)
  for(const game of tie.games){
    const winner=cup.players[tie.seats[game.swap]].identity==='id:voyager'?0:1
    settle(cup,tie,game,{score:{winner,points:winner?[0,3]:[3,0],life:winner?[0,88]:[88,0],verdict:'elimination'},failures:[]})
  }
  const award=programme(cup).episodes.at(-1).award
  assert.equal(award.name,'旅者')
  assert.equal(award.crest,'voyager')
})

test('表演赛双局真实裁决、换边。任意逐帧回退和跳转都命中连续的镜头区间',()=>{
  assert.deepEqual(legs[0].record.fixture.players.map(p=>p.sha256),legs[1].record.fixture.players.map(p=>p.sha256).reverse())
  for(const {frames,record} of legs){
    const end=record.decision.score.tick
    const copy=structuredClone(frames.at(-1))
    const plan=rundown(frames)
    assert.equal(plan.shots[0].start,0)
    assert.equal(plan.shots.at(-1).stop,end+1)
    for(let i=1;i<plan.shots.length;i++)assert.equal(plan.shots[i].start,plan.shots[i-1].stop)
    for(let t=end;t>=0;t--){
      const shot=shotAt(plan,t)
      assert.ok(shot.start<=t&&shot.stop>t)
      assert.ok([0,1].includes(shot.focus))
      if(shot.mode===15)assert.equal(trailShot(frames[t],frames,shot.focus,shot.missile)?.piece.id,shot.missile)
      assert.ok(!cueAt(plan,t)||cueAt(plan,t).tick<=t)
    }
    assert.deepEqual(frames.at(-1),copy)
    assert.deepEqual(plan,rundown(frames))
  }
})

test('导播可识别连续机炮中的真实反超，预判机位不提前显示命中字幕',()=>{
  const {frames}=legs[0],plan=rundown(frames)
  assert.ok(plan.turn)
  const t=plan.turn.tick
  const a=plan.turn.side,b=1-a
  assert.ok(frames[t].strikes[a].gun)
  assert.ok(plan.deficit>0)
  assert.ok(frames[t].p[a].life>frames[t].p[b].life)
  assert.ok(frames[t-1].p[a].life<=frames[t-1].p[b].life)
  assert.equal(cueAt(plan,frames.length-1).title,'击毁')
  assert.notEqual(cueAt(plan,frames.length-2)?.title,'击毁')
  assert.ok(paceAt(plan,frames.length-2)<1)
  assert.ok(plan.shots.some(s=>s.mode===15))
  assert.ok(plan.shots.every(s=>s.stop-s.start>=(s.mode===15?35:92)))
})

function validateScript(script,beats,end){
  for(const list of [script.full,script.edited]){
    let seconds=0
    for(let i=0;i<list.length;i++){
      const c=list[i]
      assert.notEqual(lineAt(list,c.tick-.001),c)
      assert.equal(lineAt(list,c.tick),c)
      assert.equal(lineAt(list,c.stop-.001),c)
      assert.equal(lineAt(list,c.stop),undefined)
      assert.ok(c.tick>=0&&c.stop<end)
      if(i)assert.ok(c.tick>list[i-1].stop)
      let duration=0
      for(let t=c.tick;t<c.stop;t++)duration+=1/60/(list===script.edited?beats[t]:1)
      assert.ok(duration>=2.3&&duration<5.1)
      seconds+=duration
    }
    assert.ok(seconds<beats.reduce((n,r)=>n+1/(list===script.edited?r:1)/60,0)*.65)
  }
}

test('精编与全程为解说留出可读时间，反超和致命命中只取自当时的真实证据',()=>{
  for(const [leg,{record,frames}] of legs.entries()){
    const names=record.fixture.players.map(p=>p.callsign)
    const plan=rundown(frames),edit=programmeEdit(frames,0,plan,!!leg)
    const prior=leg?[...legs[0].record.decision.score.points].reverse():[0,0]
    const script=callMatch(frames,0,names,edit.beats,prior)
    validateScript(script,edit.beats,frames.length-1)
    assert.ok(script.edited.length>=3)
    assert.ok(script.edited.some(c=>c.topic==='反超'&&c.tick===plan.turn.tick))
    for(const c of script.edited){
      assert.doesNotMatch(c.text,/获胜|拿下本局/)
      const prefix=evidence(frames.slice(0,c.tick+1),0,names,prior)
      assert.ok(prefix.some(p=>p.tick===c.tick&&p.text===c.text))
    }
    assert.equal(script.closing.tick,frames.length-1)
    assert.match(script.closing.text,/最后一击/)
    if(leg)assert.match(script.edited[0].text,/换边再战/)
  }
})

test('同时在空的两枚弹，追踪指定弹直到实际接触，远失不抢镜',()=>{
  const first=create(false,22)
  const frames=Array.from({length:500},(_,tick)=>({...clone(first),tick}))
  const missile=id=>({kind:'chaser',owner:0,id,born:100,dx:1,dy:0,dz:0,lured:false,card:'standard',
    x:first.p[1].x+(id===2?12:960),y:first.p[1].y,z:first.p[1].z})
  for(let t=100;t<250;t++)frames[t].projectiles=[missile(1),missile(2)]
  frames[250].contacts=[{...missile(2),part:'port',surface:'wing'}]
  frames[250].projectiles=[missile(1)]
  const shot=shotAt(rundown(frames),220)
  assert.equal(shot.missile,2)
  assert.equal(trailShot(frames[220],frames,0).piece.id,1)
  assert.equal(trailShot(frames[250],frames,0,2).impact,true)
  assert.equal(trailShot(frames[250],frames,0,2).piece.id,2)
  assert.ok(!rundown(frames).shots.some(s=>s.missile===1))
})

test('转播追弹与来弹按弹目距离淡出，命中后不把标记跳回远处战机',()=>{
  const frames=legs[0].frames,plan=rundown(frames),edit=programmeEdit(frames,0,plan)
  const trail=plan.shots.find(s=>s.missile!==undefined)
  const incoming=cameraAt(plan,edit,trail.start+6,true,true)
  const pair=plan.shots.find(s=>s.mode===9)
  assert.equal(incoming.lens,'incoming')
  for(const shot of [trail,incoming]){
    const alphas=[800,230,190,160,65,0,undefined].map(gap=>targetOpacity(shot,2000,gap))
    assert.equal(alphas[0],1)
    for(let i=1;i<=3;i++)assert.ok(alphas[i]>0&&alphas[i]<alphas[i-1])
    assert.deepEqual(alphas.slice(4),[0,0,0])
    assert.equal(targetOpacity(shot,2000,190),alphas[2])
  }
  assert.equal(targetOpacity(pair,330),0)
  assert.equal(targetOpacity(pair,400),1)
  assert.equal(targetOpacity(trail,200,450),0)
  assert.equal(targetOpacity(incoming,200,450),1)
})

test('交会固定在同侧，横屏与竖屏都为两架战机保留可见空间',()=>{
  const {frames}=legs[0]
  const shot=rundown(frames).shots.find(s=>s.cross)
  assert.ok(shot)
  for(const aspect of [16/9,9/16]){
    const cam=new PerspectiveCamera(45,aspect,.4,30000)
    for(let tick=shot.start;tick<shot.stop;tick+=3){
      const s=frames[tick]
      crossingCamera(cam,s,frames[shot.cross],Math.max(1,1.34/aspect))
      cam.updateProjectionMatrix();cam.updateMatrixWorld()
      for(const p of s.p){
        const screen=position(p).project(cam)
        assert.ok(Math.abs(screen.x)<.93&&Math.abs(screen.y)<.78&&screen.z<1,'交会时飞机出画 '+tick)
      }
    }
  }
})

test('零秒判负和截断回放仍有有效镜头，不会制造导弹或命中',()=>{
  const initial=create(false,42)
  const plan=rundown([{...initial,winner:2,reason:'双方违规'}])
  assert.equal(plan.shots.length,1)
  assert.equal(plan.slow.length,0)
  assert.equal(plan.cues.length,0)
  const frames=legs[0].frames.slice()
  const from=frames.length-40
  frames.fill(undefined,0,from)
  const late=rundown(frames,from)
  assert.equal(late.shots[0].start,from)
  assert.equal(late.shots.at(-1).stop,frames.length)
})

test('转播顺序与晋级图一致，比分跟随换边，打完之前不透露冠军',()=>{
  const cup=createCup(legs[0].record.fixture.players,'knockout','city',build.fingerprint)
  const tie=upcoming(cup)
  const victory={score:{winner:0,points:[3,0],life:[88,0],verdict:'elimination'},failures:[]}
  settle(cup,tie,tie.games[0],victory)
  let list=programme(cup)
  assert.equal(list.episodes.length,1)
  assert.deepEqual(list.episodes[0].before,[0,0])
  assert(!list.episodes[0].result.includes('冠军'))
  settle(cup,tie,tie.games[1],victory)
  settle(cup,tie,tie.games[2],victory)
  settle(cup,tie,tie.games[3],{score:{...victory.score,winner:1,points:[0,3],life:[0,88]},failures:[]})
  list=programme(cup,tie)
  assert.deepEqual(list.episodes.map(e=>e.before),[[0,0],[0,3],[3,3],[3,6]])
  assert.deepEqual(list.episodes[3].after,[3,9])
  assert.match(list.episodes[1].result,/加赛/)
  assert.equal(list.episodes.filter(e=>e.result.includes('冠军')).length,1)
  assert.equal(list.episodes.filter(e=>e.award).length,1)
  assert.equal(list.episodes[3].award.name,cup.players[tie.seats[0]].callsign)
  assert.match(list.episodes[3].result,/冠军/)
  assert.equal(new Set(list.episodes.map(e=>e.tape)).size,4)
})

test('精编只压缩平淡区间，换挡不改变真实的导弹、命中、加时和终场',async()=>{
  const r=await decodeSortie(gunzipSync(Buffer.from(await courtExample(build),'base64')).toString(),build)
  const frames=reviewSortie(r,build).frames,plan=rundown(frames)
  const edit=programmeEdit(frames,0,plan),before=JSON.stringify(r.decision)
  assert.ok(edit.passages.some(x=>x.chart))
  let seconds=0
  for(let i=0;i<frames.length-1;i++){
    const s=frames[i],speed=edit.beats[i]
    assert.ok(speed>0&&speed<=5)
    seconds+=1/60/speed
    if(i===9000||s.contacts.length&&s.contacts.some(c=>c.part)||
        s.projectiles.some(m=>m.kind==='chaser'&&m.born===i)||
        i>0&&s.p.some((p,k)=>p.life<frames[i-1].p[k].life))assert.ok(speed<=1,'交锋没有退出快进 '+i)
  }
  assert.ok(seconds<165)
  const script=callMatch(frames,0,r.fixture.players.map(p=>p.callsign),edit.beats)
  validateScript(script,edit.beats,frames.length-1)
  assert.equal(script.edited.find(c=>c.topic==='加时').tick,9000)
  assert.equal(script.full.find(c=>c.topic==='加时').tick,9000)
  assert.ok(script.edited.some(c=>c.text.includes('双方互相命中')))
  assert.equal(r.decision.score.verdict,'elimination')
  assert.ok(r.decision.score.tick>9000&&r.decision.score.tick<r.decision.score.end)
  assert.match(script.closing.text,/加时绝杀.*最后一击.*驰笺/)
  assert.doesNotMatch(script.closing.text,/加时结束|剩余机况/)
  for(const p of edit.passages.filter(p=>p.chart)){
    assert.equal(cameraAt(plan,edit,p.start+10,true,false).mode,2)
    assert.notEqual(cameraAt(plan,edit,p.start+10,false,false).mode,2)
  }
  assert.equal(JSON.stringify(r.decision),before)
})

test('不同显示帧率跨越慢动作边界时进度相同，拖动回原位置可以复现',()=>{
  const {frames}=legs[0],edit=programmeEdit(frames,0,rundown(frames))
  const advance=(p,parts)=>{
    for(let i=0;i<parts;i++)p=playThrough(edit,p,12/parts)
    return p
  }
  for(const p of [0,294.5,663,954,1312]){
    assert.ok(Math.abs(advance(p,15)-advance(p,1440))<1e-5)
    assert.ok(Math.abs(advance(p,100)-playThrough(edit,p,12))<1e-5)
  }
  assert.equal(playThrough(edit,0,2000),frames.length-1)
})

test('转播终场在掉帧和倍速下保留爆燃、断件与胜方掠过，战报照常推进',()=>{
  assert.equal(advanceCredits(undefined,1,.2),1.2)
  for(const {frames} of legs){
    const last=frames.at(-1),finish=endingPlan(last,0,null,frames)
    assert.ok(finish.ignition)
    const after=finish.duration-finish.pre
    const times=[]
    let t=0
    while(t<after){
      const next=advanceCredits(finish,t,.24)
      assert.ok(next>t)
      times.push(next+finish.pre)
      t=next
    }
    for(const moment of [finish.burst,finish.flare,finish.tear+.155,finish.hero]){
      if(moment<finish.duration)assert.equal(times.filter(time=>Math.abs(time-moment)<1e-8).length,1)
    }
    assert.equal(advanceCredits(finish,t,.24),t+.24)
    assert.equal(last.tick,frames.length-1)
  }
})

test('局后换角度回看只播放真实交战，原速直接进入胜方镜头',()=>{
  for(const [i,{frames}] of legs.entries()){
    const end=frames.at(-1),plan=rundown(frames)
    const edit=programmeEdit(frames,0,plan,i===1),moment=edit.insert
    assert.ok(moment)
    assert.ok(moment.start<moment.beat&&moment.beat<moment.stop&&moment.stop<end.tick)
    assert.equal(studioShot(edit,frames,3,2.9,true),undefined)
    assert.equal(studioShot(edit,frames,3,3.5,false).kind,'portrait')
    let last=-1
    for(let t=0;t<replayLength;t+=1/30){
      const tick=replayTick(moment,t)
      assert.ok(tick>last&&tick<=moment.stop)
      const cut=studioShot(edit,frames,3,t+3,true)
      assert.equal(cut.kind,'review')
      assert.equal(frames[Math.floor(cut.tick)].winner,null)
      last=tick
    }
    const hero=studioShot(edit,frames,3,replayLength+4,true)
    assert.equal(hero.kind,'portrait')
    assert.equal(hero.shot.focus,end.winner)
    assert.ok(hero.tick<end.tick)
  }
})

test('回程换边通过同一枚导弹拍来袭，胜者放在战报留白处，摄像机不更改飞行状态',()=>{
  const {frames}=legs[0],plan=rundown(frames),edit=programmeEdit(frames,0,plan)
  const t=plan.shots.find(s=>s.missile).start+6
  const shot=cameraAt(plan,edit,t,true,true)
  assert.equal(shot.lens,'incoming')
  assert.equal(shot.missile,shotAt(plan,t).missile)
  assert.notEqual(shot.focus,shotAt(plan,t).focus)
  for(const aspect of [16/9,4/3,9/16]){
    const cam=new PerspectiveCamera(45,aspect,.25,32000)
    for(let k=0;k<=10;k++){
      const hero=studioShot(edit,frames,0,k*.56,false),f=frames[Math.floor(hero.tick)]
      const prior=structuredClone(f)
      const id=hero.shot.focus
      assert(airCamera(cam,f,frames,hero.shot,Math.max(1,1.34/aspect),hero.tick))
      cam.updateProjectionMatrix();cam.updateMatrixWorld()
      const centre=position(f.p[id]).project(cam)
      if(aspect>1)assert(centre.x>.22&&centre.x<.67)
      else assert(centre.y>.25&&centre.y<.73)
      assert.deepEqual(f,prior)
    }
  }
})

test('双方判负不剪出虚假英雄镜头，极短回放和截断历史不越界',()=>{
  const last={...create(false,20),winner:2,reason:'双判负'}
  const e=programmeEdit([last],0,rundown([last]))
  assert.equal(e.insert,undefined)
  assert.equal(studioShot(e,[last],0,2,true),undefined)
  const frames=legs[0].frames.slice(),from=frames.length-43
  frames.fill(undefined,0,from)
  const tail=programmeEdit(frames,from,rundown(frames,from))
  assert.equal(tail.insert,undefined)
  assert.equal(studioShot(tail,frames,0,2,true),undefined)
})
