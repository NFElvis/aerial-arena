// Re-run matching starts and airframes on both courses. Vary only the map.
import {create,sense,bot,step,openView,BRAIN,HZ,LIMIT} from '../src/core.ts'
import {jetIds} from '../src/fleet.ts'

const count=30
for(const map of ['coast','pillars']){
  let rock=0,walls=0,stopped=0,events=0,hidden=0,samples=0,obscured=0,cuts=0,crash=0,early=0,limit=0,draw=0,seconds=0
  for(let k=0;k<count;k++){
    const blue={jet:jetIds[k%jetIds.length]},red={jet:jetIds[(k+2)%jetIds.length]}
    const s=create(false,1237+k,{map,blue,red})
    let visible=false,cut=false,wall=false,recorded=false,input
    while(s.winner===null){
      if(s.tick%BRAIN===0)input=[bot(sense(s,0),'hunter'),bot(sense(s,1),'ace')]
      if(s.tick%(HZ/2)===0){
        const clear=openView(...s.p)
        if(visible&&!clear){cut=true;cuts++}
        if(!clear)hidden++
        visible=clear;samples++
      }
      step(s,input)
      // Exclude water, buildings and flat ground from elevated rock contacts.
      for(const contact of s.contacts){
        if(contact.kind==='chaser'&&contact.surface==='ground'&&contact.y>50){rock++;wall=true}
      }
      // Count the game's existing '撞击地形' messages, once per event.
      for(const a of s.p)if(a.evadeAge===0&&a.evadeKind===3){events++;recorded=true}
    }
    if(cut)obscured++
    if(recorded)stopped++
    if(wall)walls++
    if(s.p.some(a=>a.crashed)){crash++;if(s.tick<HZ*15)early++}
    if(s.tick>=LIMIT)limit++
    if(s.winner===2)draw++
    seconds+=s.tick/HZ
  }
  console.log(map,{count,rock,walls,events,stopped,obscured,cuts,maskedPercent:100*hidden/samples,crash,early,limit,draw,averageSeconds:seconds/count})
}
