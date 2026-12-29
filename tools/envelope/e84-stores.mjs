// node tools/envelope/e84-stores.mjs --out .cache/e84-stores-before.json
// Fixed player inputs. Only the initial pose is scripted. No pilot AI,
// artificial lock, tracking correction, private opponent data or future frames.
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {parseArgs} from 'node:util'
import {e8Step as fly} from './physical.mjs'
import {HZ,skyDist} from '../../src/core.ts'
import {recordSight} from '../../src/sight.ts'
import {glyph,widthOf} from '../../src/payload.ts'
import {missiles,runs} from '../../src/e8/weapons.ts'
import {warning,warningBand} from '../../src/warning.ts'

const {values:{out}}=parseArgs({options:{out:{type:'string'}}})
const cards=['twin','comet','standard','swift','horizon','nova']
const modes=['straight','turn','flare']
const angles={tail:0,head:Math.PI-.08,cross:-Math.PI/2}
const distances=[900,1750]
const attacker=200,target=180,lock=36
const round=n=>+n.toFixed(3)
function run(card,aspect,distance,mode){
  const key=glyph[card],pack=key.repeat(widthOf(key)).padEnd(8,'-')
  const base={jet:'falcon',gun:'classic',pack:'--------',missile:'standard'}
  const s=fly.create(false,18254,{physics:'realistic',map:'coast',
    blue:{...base,pack,missile:card},red:base})
  const [a,b]=s.p,angle=angles[aspect],delay=(lock+1)/HZ
  // Start the crossing target left of the nose. A modest fixed lead
  // lets the target move across the sight while the lock builds.
  for(const p of s.p){
    Object.assign(p,{x:0,y:1900,z:2400,yaw:0,speed:attacker,lever:.26,throttle:.26})
    if(p===b)Object.assign(p,{speed:target,yaw:angle,
      x:target*Math.sin(angle)*delay-(aspect==='cross'?.12*distance:0),
      z:p.z-distance-(attacker-target*Math.cos(angle))*delay})
    fly.trim(p)
  }
  s.sight=null
  recordSight(s)
  const cruise={thrust:.26}
  assert.equal(missiles[card].lock,lock)
  for(let i=1;i<=lock;i++){
    fly(s,[cruise,cruise])
    assert.equal(a.lock,i,card+' '+aspect+' lock at '+i)
  }
  fly(s,[{...cruise,missile:true},cruise])
  const born=s.tick,fired=s.projectiles.length,range=round(skyDist(a,b)),flares=b.flares
  assert.ok(fired===missiles[card].cost&&s.projectiles.every(p=>p.card===card&&p.born===born))
  let turnAt=null,flareAt=null,firstHit=null,clear=null,splash=0
  const seconds=()=>round((s.tick-born)/HZ)
  while(s.projectiles.length){
    const risk=warning(s,1).threat
    const band=risk&&warningBand(risk.time,card,b,s.tick-risk.piece.born)
    if(mode!=='straight'&&band&&band!=='far')turnAt??=seconds()
    const flare=mode==='flare'&&band==='break'&&flareAt===null
    if(flare)flareAt=seconds()
    fly(s,[cruise,{...cruise,right:turnAt===null?0:1,flare}])
    if(a.rocketHits)firstHit??=seconds()
    for(const c of s.contacts)if(c.splash)splash++
    if(!s.projectiles.some(p=>!p.passed))clear??=seconds()
    assert.ok(!s.collision&&s.winner===null&&s.tick-born<=runs[card].ticks+1)
  }
  assert.equal(flares-b.flares,Number(flareAt!==null))
  assert.equal(a.rocketHits>0,b.life<100)
  return {card,aspect,distance,range,mode,fired,hits:a.rocketHits,splash,damage:100-b.life,
    turnAt,flareAt,firstHit,clear,elapsed:seconds()}
}
const rows=[]
for(const card of cards)for(const aspect of Object.keys(angles))for(const distance of distances)
  for(const mode of modes)rows.push(run(card,aspect,distance,mode))
function summary(list){
  const sum=k=>list.reduce((s,r)=>s+r[k],0)
  const evaded=list.filter(r=>!r.hits).length
  return {salvos:list.length,evaded,fired:sum('fired'),hits:sum('hits'),splash:sum('splash'),
    damage:sum('damage'),flares:list.filter(r=>r.flareAt!==null).length,meanClear:round(sum('clear')/list.length)}
}
const results={}
console.log('每格为 命中枚数/发射枚数，完全避开波数/总波数，平均威胁秒数')
for(const card of cards){
  const parts=results[card]={}
  for(const mode of modes)parts[mode]=summary(rows.filter(r=>r.card===card&&r.mode===mode))
  console.log(card,...modes.map(mode=>{
    const r=parts[mode]
    return mode+' '+r.hits+'/'+r.fired+' '+r.evaded+'/'+r.salvos+' '+r.meanClear+'s'
  }))
}
if(out)await writeFile(out,JSON.stringify({edition:fly.revision,hz:HZ,lock,attacker,target,angles,distances,
  description:'同型隼影。36帧正常锁定，第37帧单次发射。尾追、近迎头、横穿各两档纵距。平飞、首次变向提示起持续右转、同样右转再按首次诱饵提示投放一次。时间均从离架算起，单位秒。clear 为全组命中、飞过或消失，elapsed 含飞过后残留。evaded 为全波无伤，含原本脱靶的情形。固定场景不代表实战命中率。',
  results,rows},null,2)+'\n')
