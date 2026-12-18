import {sides,type Pair} from './contestRules.ts'
import {jetName} from './fleet.ts'
import {crew,isOpponent,type Opponent} from './challengers.ts'
import {table,champions,complete,resolution,roundName,tapeId,ties,titleReason,upcoming,type Cup,type Tie} from './tournament.ts'

export type Award={name:string,crest?:Opponent,jet:string,title:string,stats:string,field:string}
export type Episode={tape:string,title:string,round:number,index:number,before:Pair<number>,after:Pair<number>,result:string,duel:Pair<string>,champions?:string[],award?:Award}
export type Playlist={episodes:Episode[],cursor:number,example?:boolean}
export const currentEpisode=(list?:Playlist)=>list?.episodes[list.cursor]

// In a league the last game's winner need not be the champion. Use the
// full table, and never attach an award to an early or partial recording.
function prize(cup:Cup):Award|undefined{
  const ids=champions(cup)
  if(!ids.length)return
  const field=(cup.format==='league'?'循环积分赛':'单败淘汰赛')+'　/　'+cup.players.length+' 位选手'
  const name=ids.map(i=>cup.players[i].callsign).join('、')
  if(ids.length>1)return {name,title:'并列冠军',jet:'',field,stats:titleReason(cup)}
  const row=table(cup).find(r=>r.id===ids[0])!
  const card=cup.players[row.id]
  const id=card.identity.replace(/^id:arena\./,'')
  const crest=isOpponent(id)&&crew[id].callsign===name?id:undefined
  return {name,crest,field,title:'锦标赛冠军',jet:jetName(card.kit.jet),
    stats:row.wins+' 胜　'+row.draws+' 平　'+row.losses+' 负　/　'+row.points+' 积分'}
}

// Materialise only labels and media keys, never decoded frames. The score
// strip is in this game's actual blue/red order, including both extra legs.
export function programme(cup:Cup,selected?:Tie):Playlist{
  const episodes:Episode[]=[]
  const schedule=ties(cup),last=schedule.filter(t=>t.games.length).at(-1)
  for(const tie of schedule){
    if(selected&&selected!==tie)continue
    const totals:Pair<number>=[0,0]
    const stage=roundName(cup,tie.round)+(cup.rounds[tie.round].length>1?' · 第 '+(tie.index+1)+' 组':'')
    for(const [i,g] of tie.games.entries()){
      if(!g.decision)break
      const score=()=>[totals[g.swap],totals[1-g.swap]] as Pair<number>
      const before=score()
      for(const s of sides)totals[s^g.swap]+=g.decision.score.points[s]
      let result='下一局交换蓝红双方',podium:string[]|undefined
      if(i===1&&tie.games.length>2)result='双方同分 · 进入换边加赛'
      if(i===tie.games.length-1&&complete(tie)){
        if(cup.format==='knockout'){
          const {winner,reason}=resolution(tie)
          result=winner===null?reason:cup.players[winner].callsign+' 晋级 · '+reason
        }else result='双局结束 · 积分已计入排行榜'
        if(last===tie&&!upcoming(cup)){
          const names=podium=champions(cup).map(id=>cup.players[id].callsign)
          result=names.length?(names.length>1?'并列冠军　':'冠军　')+names.join('、')+' · '+titleReason(cup):'本届无冠军'
        }
      }
      episodes.push({tape:tapeId(cup,tie,g),round:tie.round,index:tie.index,before,after:score(),result,champions:podium,award:podium?prize(cup):undefined,
        duel:[cup.players[tie.seats[g.swap]!].callsign,cup.players[tie.seats[1-g.swap]!].callsign],
        title:stage+' · '+(i<2?'第 '+(i+1)+' 局':'加赛 '+(i-1))})
    }
  }
  return {episodes,cursor:0}
}

declare const CAST_EXAMPLE:{gzip:string,points:Pair<number>}[]
export function exhibitionProgramme():Playlist{
  const [a,b]=CAST_EXAMPLE
  const total:Pair<number>=[a.points[0]+b.points[1],a.points[1]+b.points[0]]
  const result=total[0]===total[1]?'本组打平':(total[0]>total[1]?'烛尾':'回声')+' 赢得表演赛'
  const id=total[0]>total[1]?'wick':'echo'
  const award=total[0]===total[1]?undefined:{title:'表演赛优胜',name:crew[id].callsign,crest:id as Opponent,
    jet:jetName(crew[id].jet),field:'维港　/　双局表演赛',stats:'总比分　'+Math.max(...total)+'  –  '+Math.min(...total)}
  return {example:true,cursor:0,episodes:[
    {tape:'harbour.1',round:0,index:0,title:'维港表演赛 · 第 1 局',duel:['烛尾','回声'],before:[0,0],after:a.points,result:'下一局交换蓝红双方'},
    {tape:'harbour.2',round:0,index:0,title:'维港表演赛 · 第 2 局',duel:['回声','烛尾'],before:[a.points[1],a.points[0]],after:[total[1],total[0]],result,award}
  ]}
}
export function exhibitionFilm(i:number){
  const bytes=Uint8Array.from(atob(CAST_EXAMPLE[i].gzip),c=>c.charCodeAt(0))
  return new Blob([bytes],{type:'application/gzip'})
}
