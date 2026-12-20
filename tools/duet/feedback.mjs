// One pass per returned batch, never retain entire matches or re-run a pilot.
// Points come from the judge. Damage comes from weapon receipts alone.
const addValues=o=>Object.values(o).reduce((n,v)=>n+v,0)
const guns=new Set(['classic','stream','laser','heavy','burst','pod','bolt'])
const count=(o,gun)=>Object.entries(o).reduce((n,[k,v])=>n+(guns.has(k)===gun?v:0),0)
const ratio=(a,b)=>b?Math.round(1000*a/b)/1000:null

export function describe(r){
  const me=r.stats[r.me],other=r.stats[1-r.me],first=me.firstHitSeconds,against=other.firstHitSeconds
  const weapons=gun=>({shots:count(me.shots,gun),hits:count(me.hits,gun)})
  return {first:first==null?(against==null?'none':'them'):against==null||first<against?'me':first===against?'tie':'them',
    firstHitSeconds:first,damage30:me.damage30,dealt:addValues(me.damage),taken:addValues(other.damage),
    gun:weapons(true),missile:weapons(false),ground:me.ground>0,contact:r.contact}
}
export function accumulator(){
  const groups=new Map()
  function add(id,row){
    const d=row.feedback
    if(!groups.has(id))groups.set(id,{games:0,win:0,draw:0,loss:0,points:0,penalties:0,first:0,simultaneous:0,
      zeroDamage:0,hitTime:0,dealt:0,taken:0,damage30:0,ground:0,contacts:0,stall:0,border:0,
      gun:{shots:0,hits:0},missile:{shots:0,hits:0}})
    const a=groups.get(id)
    a.games++
    a[{W:'win',D:'draw',L:'loss'}[row.outcome]]++
    a.points+=row.points[row.me]
    a.penalties+=Number(row.faults.includes(row.me))
    a.first+=Number(d.first==='me')
    a.simultaneous+=Number(d.first==='tie')
    a.zeroDamage+=Number(d.dealt===0)
    a.hitTime+=d.firstHitSeconds??0
    for(const k of ['dealt','taken','damage30'])a[k]+=d[k]
    for(const k of ['stall','border'])a[k]+=row.stats[row.me][k]
    a.ground+=Number(d.ground)
    a.contacts+=Number(d.contact)
    for(const k of ['gun','missile']){
      a[k].shots+=d[k].shots
      a[k].hits+=d[k].hits
    }
  }
  function report(){
    return Object.fromEntries(Array.from(groups,([id,a])=>{
      const {hitTime,dealt,taken,damage30,stall,border,...v}=a
      const weapons=k=>({...a[k],hitRate:ratio(a[k].hits,a[k].shots)})
      return [id,{...v,meanFirstHitSeconds:ratio(hitTime,a.games-a.zeroDamage),
        meanDamage:ratio(dealt,a.games),meanReceived:ratio(taken,a.games),meanDamage30:ratio(damage30,a.games),
        meanStallSeconds:ratio(stall,a.games),meanBoundarySeconds:ratio(border,a.games),
        gun:weapons('gun'),missile:weapons('missile')}]
    }))
  }
  return {add,report}
}
export function line(id,v){
  const rate=a=>a.shots?a.hits+'/'+a.shots:'未发射'
  const when=v.meanFirstHitSeconds==null?'无命中':v.meanFirstHitSeconds.toFixed(1)+'秒'
  return id+'　胜/平/负 '+v.win+'/'+v.draw+'/'+v.loss+'　先手 '+v.first+'　零伤 '+v.zeroDamage+
    '　首次命中 '+when+'　前30秒伤害 '+v.meanDamage30.toFixed(1)+'　场均打出/承受 '+v.meanDamage.toFixed(1)+'/'+v.meanReceived.toFixed(1)+
    '　炮 '+rate(v.gun)+'　弹 '+rate(v.missile)+'　撞地 '+v.ground+'　接触 '+v.contacts+'　违规 '+v.penalties
}
