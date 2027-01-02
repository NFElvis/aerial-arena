import {Moments15c} from './moments15c.ts'
import type {Raid} from './types.ts'
import {seat13,pilot13,aircraft13,blue13,rowOrder13,stamp13,weapon13} from './show13Plan.ts'

type Row={fired:number,touch:number,damage:number,own:number,first:number,launch:number}
type Sample={tick:number,speed:number,height:number}
const empty=():Row=>({fired:0,touch:0,damage:0,own:0,first:0,launch:0})
const txt=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const fixed=(x:number)=>String(Math.round(10*x)/10)
const seconds=(n:number)=>(n/60).toFixed(2)+' 秒'
const color=(s:Raid,i:number)=>blue13(s,i)?'#88dcff':'#ff9f7e'

// Lives only in a completed report. The imported path receives the same
// simulated 60 Hz events as the live path, never input file metadata.
export class Board15{
  readonly rows:Map<string,Row>[]
  private samples:Sample[][]
  private used:number[]
  private burst:number[]
  private previous=0
  private moments?:Moments15c
  constructor(s:Raid){
    if(s.config.rules==='R15C'&&s.network)this.moments=new Moments15c(s.p.length)
    this.rows=s.p.map(a=>new Map([[String(a.gun),empty()]]))
    this.samples=s.p.map(a=>[{tick:s.tick,speed:a.speed,height:a.y}])
    this.used=s.p.map(a=>a.flares)
    this.burst=s.p.map(()=>0)
    this.previous=s.tick
  }
  record(s:Raid){
    if(!s.network||s.tick<=this.previous)return
    this.previous=s.tick
    this.moments?.record(s)
    const row=(i:number,k:string)=>{
      const m=this.rows[i]
      if(!m.has(k))m.set(k,empty())
      return m.get(k)!
    }
    for(const q of s.projectiles)if(q.born===s.tick){
      const w=q.card??q.gun
      if(!w)continue
      const r=row(q.owner,w)
      r.fired++;r.launch||=s.tick
    }
    for(const [i,a] of s.p.entries()){
      if(!a.life&&!s.events.some(e=>(e.type==='crash'||e.type==='kill')&&e.target===i))continue
      if(a.gun==='laser'&&a.flash){
        const r=row(i,'laser')
        r.fired++;r.launch||=s.tick
      }
      if(a.boosting)this.burst[i]++
      if(s.tick%30===0||!a.life||s.winner)this.samples[i].push({tick:s.tick,speed:a.speed,height:a.y})
    }
    for(const c of s.contacts){
      const w=c.card??c.gun
      if(c.target<0||!c.part||!w)continue
      const r=row(c.owner,w)
      if(blue13(s,c.owner)===blue13(s,c.target)){r.own+=c.power??0;continue}
      r.touch++
      r.damage+=c.power??0
      if(c.power)r.first||=s.tick
    }
  }
  private lines(s:Raid,ids:number[],metric:'speed'|'height'){
    const max=Math.ceil(Math.max(1,...ids.flatMap(i=>this.samples[i].map(f=>f[metric])))/(metric==='speed'?50:250))*(metric==='speed'?50:250)
    const width=740
    const paths=ids.map((i,n)=>{
      const path=this.samples[i].map((f,k)=>(k?'L':'M')+(width*f.tick/s.tick).toFixed(2)+' '+(88-88*f[metric]/max).toFixed(2)).join('')
      return '<path d="'+path+'" fill="none" stroke="'+color(s,i)+'" stroke-width="2.2" vector-effect="non-scaling-stroke" '+(n?'stroke-dasharray="5 3"':'')+'/>'
    })
    const unit=metric==='speed'?'空速　m/s':'高度　m'
    return '<div class="curve15"><div><b>'+unit+'</b><small>'+max+'</small><small>0</small></div>'+
      '<svg viewBox="0 -3 740 94" preserveAspectRatio="none" aria-label="'+unit+'">'+
      '<path d="M0 0H740M0 44H740M0 88H740M185 0V88M370 0V88M555 0V88" stroke="#bfedff24"/>'+paths.join('')+'</svg></div>'
  }
  mount(root:HTMLElement,s:Raid,start:number,locate:(tick:number,seat:number)=>void){
    const render=(i:number,opponent?:number)=>{
      const foe=blue13(s,i)
      const other=rowOrder13(s).filter(k=>blue13(s,k)!==foe)
      const j=opponent!==undefined&&other.includes(opponent)?opponent:other[0]
      const unit=(k:number)=>seat13(s,k)+' '+aircraft13(s,k)
      const pilot=pilot13(s,i),me=s.p[i]
      const lines=[...this.rows[i]].map(([k,r])=>{
        const amount=(n:number)=>k==='laser'&&n?seconds(n):n
        const at=r.first||r.launch
        return '<div class="weapon15"><b>'+weapon13(k)+'</b><span>'+amount(r.fired)+'</span><span>'+amount(r.touch)+'</span>'+
          '<span>'+fixed(r.damage)+'</span><span>'+fixed(r.own)+'</span><span>'+(at?'<button data-jump="'+at+'">'+
          stamp13(at)+' '+(r.first?'首中':'首发')+'</button>':'—')+'</span></div>'
      }).join('')
      const times=[0,.25,.5,.75,1].map(f=>'<span>'+stamp13(s.tick*f)+'</span>').join('')
      const seen=new Set<string>()
      const cuts=this.moments?.bySeat[i].filter(m=>!seen.has(m.kind)&&seen.add(m.kind)).map(m=>
        '<button data-jump="'+m.tick+'" title="'+unit(m.target)+'">'+stamp13(m.tick)+' '+m.kind+'</button>').join('')
      root.innerHTML='<header><b>兵棋分析</b><small>'+s.config.rules+'　/　#'+s.config.seed+'</small></header>'+
        '<nav>'+rowOrder13(s).map(k=>'<button data-slot="'+k+'" aria-pressed="'+(i===k)+'" style="--team:'+color(s,k)+'">'+unit(k)+'</button>').join('')+'</nav>'+
        '<div class="info15"><b style="color:'+color(s,i)+'">'+unit(i)+(pilot?'　'+txt(pilot):'')+'</b>'+
        '<span>'+(me.pack??'')+'</span><span>加力 '+seconds(this.burst[i])+'</span><span>诱饵 '+(this.used[i]-me.flares)+' / '+this.used[i]+'</span></div>'+
        (cuts?'<div class="cuts15c">'+cuts+'</div>':'')+
        '<div class="weapon15 labels15"><span>武器</span><span>发射</span><span>命中敌机</span><span>伤害</span><span>误伤</span><span>回看</span></div>'+lines+
        '<div class="info15 compare15"><span>实线　'+unit(i)+'</span><label>虚线对照　<select aria-label="对照机位">'+
        other.map(k=>'<option value="'+k+'" '+(k===j?'selected':'')+'>'+unit(k)+'</option>').join('')+'</select></label></div>'+
        '<div class="graphs15">'+this.lines(s,[i,j],'speed')+this.lines(s,[i,j],'height')+'<section>'+times+'</section></div>'
      for(const el of root.querySelectorAll<HTMLButtonElement>('[data-slot]'))el.onclick=()=>render(+el.dataset.slot!,j)
      for(const el of root.querySelectorAll<HTMLButtonElement>('[data-jump]'))el.onclick=()=>locate(+el.dataset.jump!,i)
      const select=root.querySelector('select')!
      select.onchange=()=>render(i,Number(select.value))
    }
    render(start)
  }
}
