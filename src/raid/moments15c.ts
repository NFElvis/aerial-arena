import type {Raid} from './types.ts'

type Point={x:number,y:number,z:number,vx:number,vy:number,vz:number,speed:number}
type Line={hidden?:number,seen?:number,chase?:number,tail?:number,close?:number,out?:number,shot?:number,hit?:number}
export type Moment={tick:number,kind:'遮蔽后侧击'|'命中追兵'|'拉开反击'|'交叉命中',target:number,mate?:number}
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const cos=(a:Point,b:Point)=>((b.x-a.x)*a.vx+(b.y-a.y)*a.vy+(b.z-a.z)*a.vz)/Math.max(1,distance(a,b)*a.speed)

// Read-only. The competition never sees these observations while flying.
// Record geometry and hits, not assumptions about intent or a rescue's outcome.
export class Moments15c{
 readonly bySeat:Moment[][]
 private pairs:Line[][]
 private last:({tick:number,target:number,dir:number[]}|undefined)[]
 constructor(n:number){
   this.bySeat=Array.from({length:n},()=>[])
   this.pairs=Array.from({length:n},()=>Array.from({length:n},()=>({})))
   this.last=Array(n)
 }
 record(s:Raid){
   const tick=s.tick,p=s.p,side=s.sides,net=s.network
   if(!net||!side)return
   if(tick%15===0||tick===1)for(const [i,a] of p.entries())if(a.life){
     for(const [j,b] of p.entries())if(b.life&&side[i]!==side[j]){
       const l=net.lines[i][j],f=this.pairs[i][j],d=distance(a,b)
       const visible=l.sight?.tick===tick
       if(visible){
         if(tick-(f.hidden??Infinity)>=120)f.seen=tick
         f.hidden=undefined
       }else{
         if(!l.clouded&&d<=8000)f.hidden??=tick
         else f.hidden=undefined
         f.seen=undefined
       }
       if(visible&&d<1700&&s.target[j]===i&&cos(b,a)>.866&&cos(a,b)<-.4){
         f.chase??=tick
         if(tick-f.chase>=60)f.tail=tick
       }else f.chase=undefined
       if(visible&&d<800)f.close=tick
       if(tick-(f.close??-Infinity)<720&&d>1500&&cos(a,b)<-.25)f.out??=tick
       if(tick-(f.out??Infinity)>960)f.out=undefined
     }
   }
   for(const e of s.events){
     const {actor:i,target:j}=e
     if(e.type==='launch'){this.pairs[i][j].shot=tick;continue}
     if(e.type!=='hit'||(e.value??0)<=0||side[i]===side[j])continue
     const a=p[i],b=p[j],f=this.pairs[i][j],list=this.bySeat[i]
     function add(kind:Moment['kind'],mate?:number){
       if(!list.some(m=>m.kind===kind&&m.target===j&&tick-m.tick<360))list.push({tick,kind,target:j,mate})
     }
     f.hit=tick
     if(a.life&&net.lines[i][j].sight?.tick===tick){
       const seen=f.seen
       const gun=['classic','stream','heavy','pod','laser'].includes(e.weapon??'')
       if(seen!==undefined&&tick>seen&&tick-seen<360&&cos(b,a)<.5&&(this.pairs[j][i].hit??-1)<seen&&
          (gun||(f.shot??-Infinity)>=seen-15))add('遮蔽后侧击')
       if(f.out!==undefined&&tick-f.out<=960&&cos(a,b)>.5)add('拉开反击')
     }
     const d=Math.max(distance(a,b),1),dir=[(a.x-b.x)/d,(a.y-b.y)/d,(a.z-b.z)/d]
     for(const [k,m] of p.entries())if(i!==k&&side[k]===side[i]){
       if(m.life&&tick-(this.pairs[k][j].tail??-Infinity)<180)add('命中追兵',k)
       const h=this.last[k]
       if(h&&h.target===j&&tick-h.tick<300&&dir.reduce((n,v,q)=>n+v*h.dir[q],0)<.5)add('交叉命中',k)
     }
     this.last[i]={tick,target:j,dir}
   }
 }
}
