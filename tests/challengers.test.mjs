import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {build} from 'esbuild'
import {builtinPilot} from '../tools/builtin-pilot.mjs'
import {crew,isChallenger,isOpponent,isCompetitive,competitiveRoster,cardOwner,opponents,roster,assigned,legacyCrew,challengeSetup} from '../src/challengers.ts'
import {aceFrames,scorebook,recordLine,recoverPilot,featureChapter,drillResult} from '../src/aceMatch.ts'
import {ownerOf,paintNumber,badge,recognition,drawBadge} from '../src/acePaint.ts'
import {livery,serial} from '../src/livery.ts'
import {parse} from '../src/pilotFile.ts'
import {parsePack,defaultPack} from '../src/payload.ts'
import {matchSetup,arenaIds} from '../src/catalog.ts'
import {BRAIN,clone,create,sense,step} from '../src/core.ts'
import {compile} from '../src/brain.ts'

// Exercise the exact text-import path in the standalone build, including
// carriage returns from a Windows checkout. No globals or page code needed.
const bundled=await build({entryPoints:['src/aceReplay.ts'],write:false,bundle:true,format:'esm',target:'es2022'})
const {squad,isAce,aceLink,callsign}=await import('data:text/javascript;base64,'+Buffer.from(bundled.outputFiles[0].contents).toString('base64'))

test('历史五人继续读取原始程序，常驻八人各有独立身份',()=>{
  assert.equal(roster.length,8)
  assert.equal(new Set(roster.map(callsign)).size,8)
  assert.equal(Object.keys(legacyCrew).length,5)
  for(const [id,old] of Object.entries(legacyCrew)){
    assert.equal(squad[old],readFileSync('examples/aces/'+old+'.pilot.js','utf8'))
    assert.equal(callsign(old),crew[id].callsign)
    assert.notEqual(squad[old],squad[id])
    const p=new URLSearchParams('watch=aces&pilot='+old+'&map=fjord&frame=0')
    assert.deepEqual(aceLink(p),[old,'ace'])
    assert.equal(matchSetup(p).red.pack,defaultPack)
    assert.equal(p.get('frame'),'0')
  }
  for(const bad of [null,'__proto__','constructor','custom','../pilot.js','toString']){
    assert.equal(isAce(bad),false)
    assert.equal(isChallenger(bad),false)
    assert.equal(aceLink(new URLSearchParams({watch:'aces',pilot:bad})),undefined)
  }
  const q=new URLSearchParams({watch:'aces',pilot:'gull',rival:'__proto__',red_jet:'volt',bump:'head'})
  assert.deepEqual(aceLink(q),['gull','ace'])
  assert.equal(q.has('bump'),false)
  assert.equal(matchSetup(q).red.jet,'falcon')
})

for(const id of opponents)test('王牌 · '+crew[id].callsign+' 整备、导出、视野和决策',async()=>{
  const p=crew[id], file=await parse(squad[id])
  assert.deepEqual(file.errors,[])
  assert.deepEqual(file.warnings,[])
  assert.equal(squad[id],builtinPilot(id))
  assert.equal(file.identity,(isCompetitive(id)?'id:':'id:arena.')+id)
  assert.equal(file.meta.first,p.first)
  assert.equal(file.meta.callsign,p.callsign)
  assert.equal(file.meta.engine,'0.35.1')
  assert.equal(file.meta.rules,'arena-1v1-r3')
  assert.equal(file.meta.gun,p.gun)
  assert.equal(file.meta.jet,p.jet)
  assert.equal(parsePack(p.pack),p.pack)
  assert.equal(p.pack.includes('-'),false)
  assert.ok(crew[p.showcase.rival] && p.showcase.rival!==id)
  assert.ok(arenaIds.includes(p.showcase.map))
  const link=new URLSearchParams({watch:'aces',pilot:id,rival:p.showcase.rival,jet:'wisp',red_gun:'classic',
    pack:'MMMMMMMM',red_pack:'MMMMMMMM',physics:'classic',map:p.showcase.map})
  assert.deepEqual(aceLink(link),[id,p.showcase.rival])
  const setup=matchSetup(link)
  assert.deepEqual(setup.blue,assigned(id))
  assert.deepEqual(setup.red,assigned(p.showcase.rival))
  assert.equal(setup.physics,'realistic')
  const player=matchSetup(), snapshot=structuredClone(player)
  const match=challengeSetup(player,id,'city')
  assert.deepEqual(player,snapshot)
  assert.deepEqual(match.blue,player.blue)
  assert.notEqual(match.blue,player.blue)
  assert.deepEqual(match.red,assigned(id))
  assert.equal(match.map,'city')
  const ai=await compile(file.source)
  try{
    const hidden=sense(create(false,0,{...setup,map:'pillars'}),0)
    assert.equal(hidden.visible,false)
    const unseen=ai.tick(hidden)
    assert.ok(Number.isFinite(unseen.thrust))
    assert.ok(!unseen.fire&&!unseen.missile)
    // Use open water for the trigger test. A passive plane in the pillars
    // can fly straight into stone without offering a legal shot.
    const s=create(false,9,{...setup,map:'coast'})
    let action
    // Voyager climbs past 3 km before firing at this passive target (18.93 s).
    const window=id==='voyager'?20:18
    for(let i=0;i<window*60 && s.winner===null;i++){
      if(i%BRAIN===0)action=ai.tick(sense(s,0))
      step(s,[action,{}])
    }
    assert.ok(s.p[0].shots>0 || s.p[0].departure)
    assert.ok(Number.isFinite(s.p[0].x+s.p[0].speed+s.p[0].bank))
  }finally{ai.dispose()}
})

test('常驻八人与竞技王牌分别列名，已退出的旧编号不会计入战绩',()=>{
  assert.deepEqual(roster,['gull','wick','post','bell','shear','needle','echo','forge'])
  assert.deepEqual(competitiveRoster,['voyager'])
  assert.deepEqual(opponents,[...roster,...competitiveRoster])
  for(const id of [...roster,...competitiveRoster]){
    assert.equal(isChallenger(id),roster.includes(id))
    assert.equal(isCompetitive(id),competitiveRoster.includes(id))
    assert.equal(isOpponent(id)&&isAce(id),true)
  }
  for(const id of ['constructor','__proto__','../voyager','yaozi',''])assert.throws(()=>builtinPilot(id),/未知王牌/)
  const retired='yaozi'
  assert.ok(!isChallenger(retired)&&!isOpponent(retired)&&!isAce(retired))
  const q=new URLSearchParams({watch:'aces',pilot:retired,film:'1'})
  assert.equal(aceLink(q),undefined)
  assert.equal(paintNumber(retired,1),1)
  assert.equal(ownerOf('wisp',10),undefined)
  const save=()=>assert.fail('退役选手不能记分')
  assert.equal(scorebook(()=> '{}',save).award({challenge:retired,pilots:['user',retired]},0),undefined)
})

test('旅者的原程序、首发长空、正式身份和 77 号涂装不随换座改变',async()=>{
  const file=await parse(squad.voyager)
  assert.equal(squad.voyager,readFileSync('examples/challengers/voyager.pilot.js','utf8'))
  assert.equal(file.meta.first,'horizon')
  assert.equal(file.meta.pack,'PPDDLNFB')
  const card={identity:file.identity,callsign:file.meta.callsign,kit:assigned('voyager')}
  assert.equal(cardOwner(card),'voyager')
  assert.equal(cardOwner({...card,identity:'id:arena.voyager'}),undefined)
  assert.equal(cardOwner({...card,callsign:'访客'}),undefined)
  assert.equal(cardOwner({...card,kit:assigned('wick')}),undefined)
  const regular={identity:'id:arena.gull',callsign:crew.gull.callsign,kit:assigned('gull')}
  assert.equal(cardOwner(regular),'gull')
  assert.equal(cardOwner({...regular,identity:'id:gull'}),undefined)
  assert.equal(serial('volt',paintNumber('voyager')),'77')
  assert.equal(livery('volt',paintNumber('voyager')).lower,'#2c3445')
  assert.equal(livery('volt',paintNumber('post')).lower,undefined)
  for(const [pilot,rival] of [['voyager','wick'],['wick','voyager']]){
    const link=new URLSearchParams({watch:'aces',pilot,rival,missile:'swift',red_missile:'swift'})
    assert.deepEqual(aceLink(link),[pilot,rival])
    const setup=matchSetup(link)
    assert.deepEqual(setup.blue,assigned(pilot))
    assert.deepEqual(setup.red,assigned(rival))
  }
})

test('战胜竞技王牌单独记分，不解锁常驻进度，也不继承外部试飞记录',()=>{
  const raw=JSON.stringify({wins:7})
  const saved=new Map([['ace350.voyager',raw],['ace351.voyager',raw]])
  const ledger=()=>scorebook((k,s)=>saved.get(k)??s,(k,v)=>!!saved.set(k,v))
  const book=ledger(),duel={challenge:'voyager',pilots:['user','voyager']}
  assert.equal(book.previous('voyager'),undefined)
  assert.equal(book.score('voyager').wins,0)
  assert.equal(book.award({...duel,takenAt:840},0),undefined)
  book.award(duel,0)
  book.award(duel,0)
  assert.equal(ledger().score('voyager').wins,1)
  assert.equal(book.cleared(),0)
  for(const id of roster)book.award({challenge:id,pilots:['user',id]},0)
  assert.equal(ledger().cleared(),8)
  assert.equal(ledger().score('voyager').wins,1)
})

test('重训后的成绩与上期分开，历史记录按最新有成绩的版本回看',()=>{
  const old=JSON.stringify({wins:8,draws:2,losses:1})
  const saved=new Map([['ace324.needle',old]])
  const book=()=>scorebook((k,s)=>saved.get(k)??s,(k,v)=>!!saved.set(k,v))
  assert.deepEqual(book().previous('needle'),JSON.parse(old))
  assert.equal(book().previous('gull'),undefined)
  saved.set('ace340.needle',JSON.stringify({wins:2,losses:3,draws:0}))
  assert.deepEqual(book().previous('needle'),{wins:2,losses:3,draws:0})
  saved.set('ace350.needle',JSON.stringify({wins:5,losses:2,draws:1}))
  assert.deepEqual(book().previous('needle'),{wins:5,losses:2,draws:1})
  assert.equal(book().score('needle').wins,0)
  book().award({challenge:'needle',pilots:['user','needle']},0)
  assert.equal(book().score('needle').wins,1)
  assert.equal(saved.get('ace324.needle'),old)
  assert.equal(JSON.parse(saved.get('ace350.needle')).wins,5)
  assert.equal(JSON.parse(saved.get('ace351.needle')).wins,1)
})

test('两组王牌的识别涂装共用机翼与尾徽图样，不挤占常规红蓝涂装',()=>{
  const serials=new Set(),icons=new Set()
  for(const [i,id] of opponents.entries()){
    const {jet,paint}=crew[id],n=paintNumber(id)
    assert.equal(n,paintNumber(id,1))
    assert.equal(n,2+i)
    assert.equal(ownerOf(jet,n),id)
    assert.equal(livery(jet,n).base,paint[0])
    assert.equal(livery(jet,n).signal,paint[2])
    assert.ok(![0,1].some(side=>serial(jet,side)===serial(jet,n)))
    serials.add(serial(jet,n))
    icons.add(badge(id))
    let cuts=0, stripes=0
    drawBadge(id,points=>{
      assert.ok(points.length>=3 && points.flat().every(x=>Number.isFinite(x)&&Math.abs(x)<=22))
      cuts++
    },paint[2])
    const canvas={beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){stripes++}}
    for (const side of [-1,1])recognition(canvas,id,side,(s,t)=>{
      assert.ok(Math.min(s,t)>=0&&Math.max(s,t)<=1)
      return [s,t]
    })
    assert.ok(cuts>=2&&stripes>=2)
  }
  assert.equal(serials.size,opponents.length)
  assert.equal(icons.size,opponents.length)
  assert.equal(paintNumber('user',0),0)
  assert.equal(paintNumber('ace',1),1)
  assert.equal(paintNumber('falcon',1),1)
})

test('挑战只记完整真人局，结算重看、接管练习和 AI 互飞均不记分',()=>{
  const saved=new Map(),book=scorebook((k,s)=>saved.get(k)??s,(k,v)=>!!saved.set(k,v))
  const duel={challenge:'gull',pilots:['user','gull']}
  for(const kind of [{takenAt:0},{takenAt:804},{pilots:['wick','gull']},{pilots:['user','post']},{challenge:undefined}])
    assert.equal(book.award({...duel,...kind},1),undefined)
  assert.equal(saved.size,0)
  for(const winner of [0,1,2,0]){
    const round={...duel}
    assert.equal(book.award(round,null),undefined)
    assert.ok(book.award(round,winner))
    assert.equal(book.award(round,winner),undefined)
  }
  assert.equal(recordLine(book.score('gull')),'2 胜　1 负　1 平')
  assert.equal(recordLine(book.score('post')),'0 胜　0 负　0 平')
  const temp=scorebook(()=>'{',()=>false)
  temp.award({...duel},2)
  temp.award({...duel},0)
  assert.ok(temp.volatile())
  assert.deepEqual(temp.score('gull'),{wins:1,draws:1,losses:0})
})

test('同一地形扫描对所有程序开放，左右跟随机头，失去目视不会透露对手',()=>{
  const game=create(false,51043,{physics:'realistic',map:'pillars'})
  const a=game.p[0]
  Object.assign(a,{x:400,z:520,y:1600,yaw:0,vx:0,vz:-190,speed:190})
  const first=sense(game,0)
  assert.ok(first.terrainLanes.left>600 && first.terrainLanes.right<2)
  assert.ok(first.terrainAhead>=Math.max(...Object.values(first.terrainLanes)))
  first.terrainLanes.left=-1
  assert.ok(sense(game,0).terrainLanes.left>600)
  Object.assign(a,{yaw:Math.PI/2,vx:-190,vz:0})
  const second=sense(game,0)
  assert.ok(second.terrainLanes.right>850 && second.terrainLanes.left<1)
  game.p[1].x=16000
  const hidden=sense(game,0)
  assert.equal(hidden.visible,false)
  assert.deepEqual(hidden.terrainLanes,second.terrainLanes)
  assert.equal(sense(create(false,0,{map:'coast'}),0).terrainLanes,null)
})

test('命令行直取王牌和网页导出的选手文件哈希一致，装备不串座',async()=>{
  const {stdout}=await promisify(execFile)(process.execPath,['tools/duel.mjs','ace:needle','ace:echo','2','--map=city'])
  const result=JSON.parse(stdout)
  const files=await Promise.all(['needle','echo'].map(id=>parse(squad[id])))
  assert.deepEqual(result.pilots.map(p=>p.sha256),files.map(p=>p.sha256))
  assert.deepEqual(result.setup.blue,assigned('needle'))
  assert.deepEqual(result.setup.red,assigned('echo'))
  assert.equal(result.draws+result.wins[0]+result.wins[1],2)
})

test('代表战入口锁定原局、保留手动帧号，招牌书签不写入其他场次',()=>{
  for(const id of opponents){
    const {showcase:clip,signature}=crew[id]
    const q=new URLSearchParams({watch:'aces',pilot:id,film:'1',map:'city',seed:'88888',rival:id})
    const pair=aceLink(q)
    assert.deepEqual(pair,[id,clip.rival])
    assert.equal(q.get('map'),clip.map)
    assert.equal(q.get('seed'),String(clip.seed))
    assert.equal(q.get('view'),'pair')
    assert.equal(q.get('at'),String(clip.at))
    const fixed=new URLSearchParams({watch:'aces',pilot:id,film:'1',frame:'0',view:'cockpit'})
    aceLink(fixed)
    assert.equal(fixed.get('frame'),'0')
    assert.equal(fixed.has('at'),false)
    assert.equal(fixed.get('view'),'cockpit')
    const s=create(false,clip.seed,matchSetup(q))
    s.tick=9000
    const before=[{label:'机动',at:101},{label:'终局',at:8800}]
    const marks=featureChapter(before,pair,s)
    assert.equal(marks[0].label,signature)
    assert.equal(marks[0].at,Math.round(clip.at*60))
    assert.equal(marks[0].focus,0)
    assert.equal(before[0].label,'机动')
    assert.equal(featureChapter(before,[id,'user'],s),before)
    assert.equal(featureChapter(before,pair,{...s,seed:s.seed+1}),before)
    assert.equal(featureChapter(before,pair,{...s,tick:0}),before)
  }
})

test('破招练习以九段代表战的败方开场，固定双方整备和时刻，普通回放仍可指定镜头',()=>{
  for(const id of opponents){
    const {showcase:s}=crew[id]
    const q=new URLSearchParams({watch:'aces',pilot:id,drill:'1',frame:'1',at:'10',report:'1',
      clean:'1',view:'cockpit',ending:'1',map:'coast',pack:'LLLLLLLL',rival:id})
    assert.deepEqual(aceLink(q),[id,s.rival])
    const config=matchSetup(q)
    assert.equal(q.get('film'),'1')
    assert.equal(q.get('view'),'chase')
    assert.equal(q.get('frame'),String(s.at*60))
    assert.ok(['ending','report','at','clean'].every(k=>!q.has(k)))
    assert.equal(config.map,s.map)
    assert.deepEqual(config.blue,assigned(id))
    assert.deepEqual(config.red,assigned(s.rival))
    assert.ok(s.drill.length>8&&s.drill.length<=32)
  }
})

test('破招前后只在原始起点接管红方才比较，重飞、观战和换座不记通关',()=>{
  const id='shear',t=crew[id].showcase.at*60
  const original={winner:0,tick:t+600}
  const compare=(winner,tick)=>drillResult(id,1,t,{winner,tick},original)
  assert.equal(compare(1,t+200),'反败为胜')
  assert.equal(compare(2,t+600),'扳成平局')
  assert.equal(compare(0,t+720),'比原局多飞 2.0 秒')
  assert.equal(compare(0,t+540),'比原局早出局 1.0 秒')
  assert.equal(compare(0,t+602),'与原局几乎同时出局')
  for(const seat of [0,null])assert.equal(drillResult(id,seat,t,original,original),undefined)
  assert.equal(drillResult(id,1,t+1,original,original),undefined)
  assert.equal(drillResult(id,1,t,original),undefined)
  const book=scorebook(()=>'',()=>assert.fail('练习不应入账'))
  assert.equal(book.award({pilots:[id,'user'],takenAt:t,drill:id},1),undefined)
  assert.equal(book.score(id).wins,0)
})

function bridge(ai){
  return {async request({view,history}){
    if(view)return ai.tick(view)
    let result
    for(const frame of history)result=ai.tick(frame)
    return result
  }}
}

test('双程序回放与实时步进逐帧一致，任意帧接管不重置另一位王牌的战术记忆',async()=>{
  const pilots=['post','shear'],map='coast',seed=51043
  const config={blue:assigned(pilots[0]),red:assigned(pilots[1]),map,physics:'realistic'}
  const open=()=>Promise.all(pilots.map(id=>compile(squad[id])))
  const vms=await open()
  let frames
  try{
    frames=await aceFrames(seed,config,...vms.map(bridge))
  }finally{vms.forEach(p=>p.dispose())}
  const s=create(false,seed,config),fresh=await open(),actions=[]
  try{
    while(s.winner===null){
      if(s.tick%BRAIN===0)actions.push(fresh.map((ai,i)=>ai.tick(sense(s,i))))
      step(s,actions.at(-1))
      const frame=frames[s.tick]
      for(const i of [0,1]){
        assert.equal(frame.p[i].x,s.p[i].x)
        assert.equal(frame.p[i].life,s.p[i].life)
        assert.equal(frame.p[i].stock,s.p[i].stock)
      }
    }
    assert.deepEqual(frames.at(-1),clone(s))
  }finally{fresh.forEach(p=>p.dispose())}
  for(const at of [0,1,368,960,1037,1122]){
    assert.ok(at<frames.length-1)
    const bots=await open()
    try{
      const index=Math.floor(at/BRAIN)
      for(const [i,ai]of bots.entries()){
        const command=await recoverPilot(bridge(ai),frames,i,at)
        assert.deepEqual(command,at%BRAIN?actions[index][i]:undefined)
        const next=Math.ceil(at/BRAIN)
        for(let j=next;j<Math.min(actions.length,next+16);j++)
          assert.deepEqual(ai.tick(sense(frames[j*BRAIN],i)),actions[j][i])
      }
    }finally{bots.forEach(p=>p.dispose())}
  }
})

test('加力用尽时先松开回充，已经点火的短冲不截断',async()=>{
  const ai=await compile(squad.wick)
  try{
    const s=create(false,0,{map:'coast',physics:'realistic',blue:assigned('wick')})
    const [a,b]=s.p
    Object.assign(a,{x:0,y:1600,z:0,yaw:0,pitch:0,vx:0,vy:0,vz:-106,speed:106})
    Object.assign(b,{x:0,y:1600,z:-2450,vx:0,vy:0,vz:-142,speed:142,yaw:0,pitch:0})
    for(const [boost,boosting,wanted] of [[0,false,false],[9,false,false],[24,false,true],[5,true,true]]){
      Object.assign(a,{boost,boosting})
      assert.equal(ai.tick(sense(s,0)).boost,wanted)
    }
  }finally{ai.dispose()}
})

test('个人整备遵循射程、重炮蓄能、吊舱交汇及叠羽第二拍',async()=>{
  for(const id of ['post','needle','forge','echo','bell']){
    const ai=await compile(squad[id])
    try{
      const s=create(false,0,{physics:'realistic',blue:assigned(id),map:'coast'})
      const [a,b]=s.p
      Object.assign(a,{x:0,y:1500,z:0,yaw:0,pitch:0,vx:0,vy:0,vz:-160,speed:160})
      Object.assign(b,{x:0,y:1500,z:-430,vx:0,vy:0,vz:-140,speed:140,yaw:0,pitch:0})
      const act=(d,extra={})=>{
        b.z=-d
        Object.assign(a,extra)
        const v=sense(s,0)
        assert.equal(v.visible,true)
        return ai.tick(v)
      }
      if(id==='post'){
        assert.equal(act(1200).fire,false)
        assert.equal(act(800).fire,true)
        assert.equal(act(720,{overheat:50}).fire,false)
      }else if(id==='needle'){
        assert.equal(act(700,{charge:12}).fire,false)
        assert.equal(act(700,{charge:45}).fire,true)
        const near=act(145)
        assert.ok(near.thrust<0 && near.flaps && !near.boost,'同向追得过近时收油放襟翼')
      }else if(id==='forge'){
        const pod=act(430,{reload:35})
        assert.ok(pod.pod&&pod.fire)
        assert.equal(act(1040).pod,false)
      }else if(id==='echo'){
        assert.equal(act(1840,{departure:1}).select,'twin')
        b.life=12
        assert.equal(act(1350).select,'nova')
      }else if(id==='bell'){
        assert.equal(act(3350,{warming:0}).select,'horizon')
        assert.equal(act(1600,{departure:1}).select,'comet')
      }
    }finally{ai.dispose()}
  }
})
