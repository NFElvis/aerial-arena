import {advanceEnding,endingOffset} from '../duelEnd.ts'
import {endingCaption} from '../finishStory.ts'
import {sampleEnding141,buildEnding141,type Ending141,type Sample141} from './ending141.ts'
import {seat13,aircraft13} from './show13Plan.ts'
import type {Projection} from './tape.ts'

// The duel clock picks sub-frames. Only the projection advances simulation
// time. A render sample must never become a new pilot or recorder state.
export class FinishClock141{
  elapsed=0
  sample:Sample141
  static open(film:Projection,player:number){
    const frames=film.finishFrames()
    if(!frames?.length)return
    const entry=buildEnding141(frames[frames.length-1],frames,player)
    if(entry&&entry.plan.lead>0)return new FinishClock141(entry)
  }
  constructor(readonly ending:Ending141){
    this.sample=sampleEnding141(ending,0)
  }
  get tick(){return Math.floor(this.sample.renderTick)}
  get complete(){return this.elapsed>=this.ending.plan.duration}
  advance(delta:number){
    const plan=this.ending.plan
    // After a long browser frame still paint release, impact, breakup
    // and the salute separately, exactly as in the original duel player.
    this.elapsed=Math.min(plan.duration,advanceEnding(plan,this.elapsed,Math.min(delta,.075)))
    this.sample=sampleEnding141(this.ending,this.elapsed)
  }
  info(){
    const {plan,target}=this.ending,{cut,renderTick,reveal,state}=this.sample
    const caption=endingCaption(plan,this.elapsed,cut)
    const id=cut==='hero'?this.sample.camera.focus:target
    const label=seat13(state,id)+' '+aircraft13(state,id)
    const detail=cut==='hero'?label+'　'+Math.ceil(state.p[id].life)+'%':
      reveal?label+' 出局':label+'　'+endingOffset(Math.min(0,(renderTick-plan.tick)/60))
    return {caption,detail,progress:this.elapsed/plan.duration,verdict:reveal}
  }
}
