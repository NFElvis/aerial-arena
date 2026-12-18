// Compare the same scripted input over fixed starting positions.
// Historical scripted pursuit baseline. Live player controls no longer steer toward the rival.
import {create,bot,sense,step,relative,assist,inZone,BRAIN,HZ} from '../src/core.ts'
for(const level of ['rookie','hunter','ace']){
  for(const mode of [0,1,2]){
    const results=[0,0,0]
    let total=0
    for(let seed=0;seed<30;seed++){
      const s=create(false,seed)
      let red
      while(s.winner===null){
        if(!(s.tick%BRAIN))red=bot(sense(s,1),level)
        step(s,[{...assist(relative(...s.p)),fire:mode===0||inZone(...s.p),missile:mode>0,flare:mode>1&&sense(s,0).incoming},red])
      }
      results[s.winner]++
      total+=s.tick
    }
    console.log(level,['跟随连射','跟随+两种操作','跟随+两种操作+来袭时响应'][mode],'胜 / 负 / 平',results,'平均时长',Math.round(total/HZ/30)+'s')
  }
}
