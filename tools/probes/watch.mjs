// Local-only visual inspection of a Node match. The game's watch=duel URL
// accepts built-ins only. Re-run here so the browser never re-simulates it.
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {arenaIds} from '../../src/catalog.ts'
import {arenas} from '../../src/venues.ts'
import {BRAIN,HZ,calls,skyDist} from '../../src/core.ts'
import {ground} from '../../src/terrain.ts'
import {play,probes,tiers} from './matches.mjs'

export async function flight(q,scripts){
  const blue=q.get('blue'),red=q.get('red'),map=q.get('map'),seed=Number(q.get('seed'))
  if(!arenaIds.includes(map)||!q.has('seed')||!Number.isSafeInteger(seed)||seed<0||
    !(probes.includes(blue)&&tiers.includes(red)||tiers.includes(blue)&&probes.includes(red)))return
  const frames=[]
  const result=await play({blue,red,map,seed},scripts,{},s=>{
    if(s.tick%BRAIN&&s.winner===null)return
    const planes=s.p.map(p=>({
      x:Math.round(p.x),z:Math.round(p.z),y:Math.round(p.y),yaw:+p.yaw.toFixed(4),
      speed:Math.round(p.speed*3.6),clearance:Math.round(p.y-ground(p.x,p.z,map)),life:p.life
    }))
    const pieces=s.projectiles.map(p=>[Math.round(p.x),Math.round(p.z),p.owner,p.kind==='chaser'?3:1])
    frames.push({time:s.tick/HZ,planes,pieces,range:Math.round(skyDist(...s.p)),touch:!!s.collision})
  })
  const names=[blue,red].map(id=>calls[id]??scripts[id].match(/^callsign: (.+)$/m)[1])
  return {names,seed,map:arenas[map].name,reason:result.reason,winner:result.winner,frames}
}

export function watch(scripts){
  const html=readFileSync(new URL('watch.html',import.meta.url))
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    try{
      const url=new URL(req.url,'http://127.0.0.1')
      if(url.pathname==='/'){
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'})
        return res.end(html)
      }
      if(url.pathname==='/flight'){
        const data=await flight(url.searchParams,scripts)
        if(data){
          res.writeHead(200,{'Content-Type':'application/json'})
          return res.end(JSON.stringify(data))
        }
      }
      res.writeHead(404).end()
    }catch(error){
      console.error(error)
      res.writeHead(500).end()
    }
  })
  server.listen(4187,'127.0.0.1',()=>console.log('本机静音观战 http://127.0.0.1:4187/?silent=1&map=coast&seed=0&blue=ram&red=hunter'))
}
