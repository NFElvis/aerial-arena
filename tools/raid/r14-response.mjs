// Same formation and input except for the one radio call or order.
import {buildEngine,loadEngine} from './train.mjs'
const {createRaid,stepRaid,rookiePilot,senseRaid}=await loadEngine(await buildEngine())
const rules=process.argv.includes('--old')?'R13':'R14'
const seed=Number(process.argv.find(x=>/^\d+$/.test(x))??51001)
const side=()=>Array.from({length:2},()=>({jet:'falcon',gun:'classic',missile:'standard',pack:'MMMMSSLB'}))
// 'flight' compares the target and the trace only. A spoken acknowledgement
// alone can change 'different', but should not count as an interception.
const flight=list=>list.map(x=>{const [target,,...p]=JSON.parse(x);return [target,...p].join()}).join('|')
const tally={}
for(const rookie of [false,true]){
 for(const map of ['coast','canyon','fjord','city','caldera','pillars']){
  for(const time of [5,18]){
   const state=createRaid({seed,team:side(),rivals:side(),boss:'spar',limit:14400,map,rules})
   function advance(s,msg){
     const cmd=[undefined,{thrust:.80,targetId:4,...msg}]
     if(rookie)cmd[2]=s.tick%6===0?rookiePilot(senseRaid(s,2),rules):s.actions[2]
     stepRaid(s,cmd)
     const a=s.p[2]
     return JSON.stringify([s.target[2],s.actions[2],a.x,a.y,a.z])
   }
   for(let i=0;i<time*60;i++)advance(state,{})
   if(state.p.some(p=>!p.life))continue
   const id=state.target[2]===0?4:0
   function row(mode){
     const s=structuredClone(state),list=[]
     let event=false,visible=false,reply=false
     for(let i=0;i<300&&!s.winner;i++){
       const msg=i?{}:mode==='split'?{order:'split'}:mode==='cover'?{order:'cover'}:mode?{radio:{intent:mode,tag:mode==='evade'?'我被咬住，请掩护':'集火',data:[id,0,100,s.p[1].rockets]}}:{}
       if(!i&&rules==='R14'&&msg.radio){delete msg.radio;msg.request=mode==='evade'?'help':'focus'}
       list.push(advance(s,{targetId:id,...msg}))
       if(i>0&&/接应|集火|搜索/.test(s.actions[2].radio?.tag))reply=true
       if(!i)event=s.events.some(e=>e.actor===1&&(e.type==='radio'||e.type==='request'||e.type==='order'))
       if(i===5)visible=mode==='cover'||mode==='split'?senseRaid(s,2).order===mode:rules==='R14'?senseRaid(s,2).requests?.some(m=>m.from===1):senseRaid(s,2).allyStates?.some(m=>m.id===1&&m.radio?.intent===mode)
     }
     return {list,event,visible,reply}
   }
   const ref=row('')
   for(const op of ['evade','engage','cover','split']){
     const trial=row(op)
     const z=tally[(rookie?'rookie':'benchmark')+' '+op]??={calls:0,sent:0,delivered:0,different:0,flight:0,reply:0}
     z.flight+=+(flight(ref.list)!==flight(trial.list));z.reply+=+trial.reply
     z.calls++;z.sent+=+trial.event;z.delivered+=+!!trial.visible;z.different+=+(trial.list.some((l,i)=>l!==ref.list[i])||trial.list.length!==ref.list.length)
   }
  }
 }
}
console.log(rules,seed);console.table(tally)
