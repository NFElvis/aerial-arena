// A post-step observer. Only an explicit, exact-start takeover is scored.
// Reading live hits is important: after a pilot change the gun can hold fire,
// a lock can break and a missile can hit a different aircraft.
import {lessonEnd,lessons,type LessonKind} from './lessons.ts'
import type {Raid} from './types.ts'

const threats={pass:'lance',salvo:'salvo',shoulder:'frost',talon:'talon',surge:null,hook:null,cobra:null}
export type Exercise={
  kind:LessonKind,seat:number,start:number,end:number,initial:number,
  launched:boolean,hits:number,loss:number,damage:number,finished?:number
}
export function beginExercise(kind:LessonKind,s:Raid):Exercise{
  const seat=lessons[kind].seat
  return {kind,seat,start:s.tick,end:lessonEnd(kind),initial:s.p[seat].life,
    launched:false,hits:0,loss:0,damage:0}
}
export function observeExercise(x:Exercise,s:Raid){
  if(x.finished!==undefined||s.tick<=x.start)return false
  const weapon=threats[x.kind]
  for(const e of s.events){
    if(e.type==='hit'&&e.actor===x.seat&&!e.target)x.damage+=e.value??0
    if(!weapon||e.actor||e.target!==x.seat||e.weapon!==weapon)continue
    if(e.type==='launch'||e.type==='burst')x.launched=true
    if(e.type==='hit')x.hits++
  }
  x.loss=x.initial-s.p[x.seat].life
  if(s.tick<x.end&&s.p[x.seat].life&&!s.winner)return false
  x.finished=s.tick
  return true
}
const rounded=(n:number)=>Number(n.toFixed(1))
const points=(x:Exercise)=>'自损 '+rounded(x.loss)+'　对敌 '+rounded(x.damage)
function label(x:Exercise){
  const name=lessons[x.kind].title
  if(!threats[x.kind])return name
  if(x.hits)return name+'中弹'
  if(!x.launched)return name+(x.kind==='talon'?'未开火':'未发射')
  return name+'未命中'
}
const duration=(x:Exercise,now:number)=>((Math.max(x.start,x.finished??now)-x.start)/60).toFixed(1)+' 秒'
export function exerciseToast(x:Exercise){
  return label(x)+'　'+points(x)+'　·　暂停可重练'
}
export function exerciseReport(x:Exercise,now:number,prior?:Exercise){
  const title=x.finished?label(x):lessons[x.kind].title+'练习中'
  const result='<b>'+title+'　'+duration(x,now)+'</b>　'+points(x)
  const last=prior?.finished&&prior.kind===x.kind?
    '<div>上次　'+duration(prior,now)+'　'+points(prior)+'</div>':''
  return '<section id="lessonScore">'+result+last+
    '<small>只计接管后这一段。自损含所有伤害，对敌只计本机命中。</small></section>'
}
