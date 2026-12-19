// Post-step observer. Bin each primary round by separation at release,
// then match the actual collision by id. A miss, including a round still
// airborne at the end, stays in the denominator. Pods use a separate count.
export function shotReview(){
  const bins=()=>[0,0,0,0]
  const sides=[0,1].map(()=>({shots:bins(),hits:bins(),pod:0,podHits:0}))
  const released=new Map()
  function frame(s,range){
    for(const p of s.projectiles){
      if(p.born!==s.tick||p.kind!=='bolt')continue
      const log=sides[p.owner]
      const band=p.gun==='pod'?-1:range<300?0:range<600?1:range<900?2:3
      if(band<0)log.pod++
      else log.shots[band]++
      released.set(p.id,band)
    }
    for(const c of s.contacts){
      if(!c.part||c.kind!=='bolt')continue
      const band=released.get(c.id)
      if(band===undefined)throw Error('命中弹丸缺少离膛记录')
      if(band<0)sides[c.owner].podHits++
      else sides[c.owner].hits[band]++
      released.delete(c.id)
    }
  }
  return {sides,frame}
}
