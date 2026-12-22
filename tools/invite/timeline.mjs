import {createReadStream} from 'node:fs'
import {publicFile} from './io.mjs'
import {fleet} from '../../src/fleet.ts'
import {describePack} from '../../src/payload.ts'
import {guns,missiles} from '../../src/catalog.ts'

// Stream only the trusted producer's fixed-format CSV, without blocking an
// active submission clock by re-running a whole match on the HTTP thread.
// All fields here are numbers, seat codes and closed engine enums.
async function losses(path,no){
  const start='"'+no+'","',next='"'+(no+1)+'","'
  let pending=''
  const hits=[]
  for await(const chunk of createReadStream(path,{encoding:'utf8'})){
    const lines=(pending+chunk).split('\r\n')
    pending=lines.pop()??''
    for(const line of lines){
      if(line.startsWith(next))throw Error('缺少终局事件')
      if(!line.startsWith(start))continue
      const [,tick,,kind,by,to,weapon,part,loss,blue,red,range]=line.slice(1,-1).split('","')
      if(+loss>0)hits.push({tick:+tick,kind,by,to,weapon,part,loss:+loss,life:[+blue,+red],range:+range})
      if(kind==='end')return hits
    }
  }
  throw Error('缺少终局事件')
}
const weapon=k=>guns[k]?.name??missiles[k]?.name??(k==='joint'?'联合命中':k)
export async function timeline(dir,phase,game,kits,events=publicFile(dir,phase,'events.csv')){
  const hits=await losses(events,game.no)
  const ids=[game.blue,game.red]
  const life=[100,100]
  let last=0,deficit=0,turn=null,largest=null
  for(const h of hits){
    const target=ids.indexOf(h.to)
    if(target<0||h.tick<last||h.tick>game.tick||!Number.isInteger(h.loss)||!Number.isInteger(h.tick))
      throw Error('事件顺序或席位不符')
    life[target]-=h.loss
    last=h.tick
    if(!largest||h.loss>largest.loss)largest=h
    // Same-tick impacts share both resulting life values. Use that complete
    // pair to avoid inventing a temporary lead between simultaneous hits.
    if(game.winner){
      const gap=(h.life[1]-h.life[0])*(game.winner===game.blue?1:-1)
      if(gap>deficit){deficit=gap;turn=h}
    }
    h.weapon=weapon(h.weapon)
  }
  if(!life.every((v,k)=>v===game.life[k])||deficit!==game.comeback)throw Error('事件与机况不一致')
  const seats=ids.map((id,k)=>{
    const kit=kits[id],s=game.stats[k]
    return {id,jet:fleet[kit.jet].name,gun:weapon(kit.gun),pack:describePack(kit.pack),
      weapons:[...new Set([...Object.keys(s.shots),...Object.keys(s.damage)])].map(key=>({
        name:weapon(key),shots:s.shots[key]??0,hits:s.hits[key]??0,loss:s.damage[key]??0}))}
  })
  return {no:game.no,seats,hits,largest,turn}
}
