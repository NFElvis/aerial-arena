import type {Raid,RaidEvent} from './types.ts'
import {blue13,seat13,pilot13,rowOrder13,aircraft13,stamp13,weapon13,verdict13,map13} from './show13Plan.ts'
import {maxLife} from './ace.ts'
import {story141,type Story141} from './story141.ts'
import {Bearings141} from './bearings141.ts'
import {Board15} from './board15.ts'
import {review141,wargame15} from '../missionHost.ts'

type Frame={tick:number,red:number,blue:number}
const pct=(v:number)=>Math.round(v)+'%'
const encode=(v:string)=>v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function snapshot(s:Raid):Frame{
  const hp=[0,0],total=[0,0]
  s.p.forEach((a,i)=>{
    const side=+blue13(s,i)
    hp[side]+=Math.max(0,a.life)
    total[side]+=s.network?100:maxLife(s.config,i)
  })
  return {tick:s.tick,red:hp[0]*100/total[0],blue:hp[1]*100/total[1]}
}
// Keep only one health sample per second and the compact event log. No
// private flight data passes into the director or the contestant interface.
export class Review13{
  private rows:Frame[]=[]
  private log:RaidEvent[]=[]
  readonly bearings?:Bearings141
  readonly board?:Board15
  final:Raid
  constructor(s:Raid){
    this.final=s
    this.rows=[snapshot(s)]
    if(wargame15&&s.network)this.board=new Board15(s)
    if(review141&&s.config.rivals)this.bearings=new Bearings141()
  }
  sample(s:Raid,live=false){
    this.final=s
    if(live){this.bearings?.record(s);this.board?.record(s)}
    if(live)for(const e of s.events)if(['kill','crash','launch','hit','phase','module','command','end'].includes(e.type))this.log.push({...e})
    if(s.tick%60!==0&&!s.winner&&live)return
    if(s.tick>this.rows.at(-1)!.tick)this.rows.push(snapshot(s))
  }
  indexed(events:RaidEvent[]){
    this.log=events
  }
  private recap?:Story141
  get story(){
    if(review141&&this.final.winner&&this.final.config.rivals)return this.recap??=story141(this.final,this.log,this.bearings)
  }
  private tactics(story:Story141){
    const rows=story.beats.map((b,i)=>{
      const details=story.moments.filter(x=>x.tick>=b.first&&x.tick<=b.last)
      const title=b.terminal?details.find(x=>x.kind==='finish')?.title??'终场':b.name
      const extra=details.find(x=>x.kind==='after'&&!b.fact.includes(x.fact))
      const fact=extra?extra.fact+'，'+b.fact:b.fact
      return '<button type="button" data-beat="'+i+'"><time>'+stamp13(b.tick)+'</time>'+
        '<span><b>'+encode(title)+'</b><small>'+encode(fact)+'</small></span></button>'
    })
    const verdict=verdict13(this.final)
    const lead=story.title!==verdict?'<b>'+encode(story.title)+'</b>':''
    return '<aside class="tactics141"><header><strong>战术复盘</strong><button id="tactics141" class="hot">'+
      (rows.length===1?'回看':'连播 '+rows.length+' 段')+'</button></header>'+
      (lead?'<div class="lead141">'+lead+encode(story.fact)+'</div>':'')+
      '<div class="sequence141">'+rows.join('')+'</div></aside>'
  }
  private chart(){
    const width=600,height=72,ticks=this.final.tick||1
    const points=(side:'red'|'blue')=>this.rows.map((f,i)=>
      (i?'H'+(width*f.tick/ticks).toFixed(2)+'V':'M0 ')+(height*(100-f[side])/100).toFixed(2)).join('')
    const last=this.rows.at(-1)!
    return '<section class="graph13"><div><span>机况走势</span><b>蓝方　'+pct(last.blue)+'</b><em>红方　'+pct(last.red)+'</em></div>'+
      '<svg role="img" aria-label="双方存活机况占各自开局总机况的百分比" viewBox="-1 -3 602 78" preserveAspectRatio="none">'+
      '<path d="M0 0H600M0 36H600M0 72H600M150 0V72M300 0V72M450 0V72" stroke="#cfe9ff20"/>'+
      '<path d="'+points('red')+'" stroke="#ff8f77" stroke-width="3"/><path d="'+points('blue')+'" stroke="#7ee0ff" stroke-width="2"/></svg>'+
      '<div><small>00:00</small><small>'+stamp13(ticks)+'</small></div></section>'
  }
  content(){
    const s=this.final
    const table=rowOrder13(s).map(i=>{
      const hits=this.log.filter(e=>e.actor===i&&e.type==='kill'&&blue13(s,e.target)!==blue13(s,i)).length
      const fired=this.log.filter(e=>e.actor===i&&e.type==='launch').length
      const who=pilot13(s,i)
      const dead=this.log.find(e=>e.target===i&&(e.type==='crash'||e.type==='kill'))
      const state=dead?'<button data-event="'+dead.tick+'" data-seat="'+i+'">'+stamp13(dead.tick)+' 出局</button>':Math.ceil(s.p[i].life)
      return '<div class="unit13"><b class="'+(blue13(s,i)?'team13':'foe13')+'">'+seat13(s,i)+'</b><span>'+aircraft13(s,i)+'　'+encode(who)+'</span><span>'+hits+'</span><span>'+Math.round(s.damage[i])+'</span><span>'+Math.round(s.friendly[i])+'</span><span>'+fired+'</span><span>'+state+'</span></div>'
    }).join('')
    const milestones=this.log.filter(e=>e.type==='kill'||e.type==='crash'||e.type==='phase')
    const first=this.log.find(e=>e.type==='hit')
    if(first)milestones.unshift(first)
    const moments=milestones.sort((a,b)=>a.tick-b.tick).map(e=>{
      const phrase=e.type==='crash'?seat13(s,e.target)+' 坠毁':e.type==='phase'?e.detail??'阶段切换':
        e.type==='hit'?seat13(s,e.actor)+' 首次命中':seat13(s,e.actor)+' 击落 '+seat13(s,e.target)
      return '<button data-event="'+e.tick+'" data-seat="'+(e.type==='crash'?e.target:e.actor)+'"><small>'+stamp13(e.tick)+'</small> '+encode(phrase)+' '+weapon13(e.weapon)+'</button>'
    }).join('')
    const story=this.story
    const opener=story&&s.p.length>2&&first?'<button class="opener141" data-event="'+first.tick+'" data-seat="'+first.actor+
      '">'+stamp13(first.tick)+'　'+seat13(s,first.actor)+' 首次命中</button>':''
    return (story?'<section class="report13 report141" data-win="'+s.winner+'"><div class="units141">':'<section class="report13">')+'<small>'+map13(s)+'　/　'+stamp13(s.tick)+'　/　#'+s.config.seed+'</small><h2>'+verdict13(s)+'</h2>'+
      '<div class="by13">'+encode(s.reason.split(' · ')[0])+opener+'</div>'+this.chart()+
      '<div class="unit13 cols13"><span>机位</span><span>战机　/　驾驶员</span><span>击落</span><span>输出</span><span>误伤</span><span>发射</span><span>剩余机况</span></div>'+
      table+(story?'</div>'+this.tactics(story):'<div class="beats13">'+moments+'</div>')+'</section>'
  }
}
