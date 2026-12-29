// The first-cup judge fingerprints core.ts and its entire import graph.
// Build an isolated E6 entry, reusing the same collision, trauma and flight
// code. Reject moved or duplicate hooks rather than silently mixing versions.
export function combatRevision(file,source,edition='e6'){
  let s=source.replaceAll('\r\n','\n')
  function at(key){
    const i=s.indexOf(key)
    if(i<0||i!==s.lastIndexOf(key))throw Error('E6 接入点变化 '+file+' '+key)
    return i
  }
  function replace(key,value){
    const i=at(key)
    s=s.slice(0,i)+value+s.slice(i+key.length)
  }
  function block(start,end,value=''){
    const i=at(start),j=at(end)
    if(j<=i)throw Error('E6 段落顺序变化 '+file)
    s=s.slice(0,i)+value+s.slice(j)
  }
  if(file==='aero.ts'){
    if(edition==='e8'){
      s="import {fineAim} from './e8/mouse.ts'\n"+s
      replace('  if(cursor&&c.skyTarget)supportTurn(a,cursor)',
        '  if(cursor&&c.skyTarget)supportTurn(a,cursor)\n  if(cursor&&c.mouseAssist)fineAim(a,cursor,cosPath)')
    }
    replace('a.flightModel="E5"','a.flightModel="'+edition.toUpperCase()+'";if(a.pack)a.warming=0')
  }
  if(file==='core.ts'){
    if(edition==='e8'){
      s="import {reserveRate} from './e8/afterburner.ts'\n"+s
      replace('burst:0,drain:0,x,y,z','burst:0,drain:0,boostWait:0,x,y,z')
      replace('a.boosting?-spec.drain:!c.boost?spec.charge:0','reserveRate(a,!!c.boost,spec)')
      replace('skyTarget:!!c.skyTarget','skyTarget:!!c.skyTarget,mouseAssist:!!c.mouseAssist')
      s="import {intercept} from './e8/interceptor.ts'\nimport {tactics} from './e8/tactics.ts'\n"+s
      replace("return {...flight,...combatPilot(o,skill),flare}",
        "return tactics(o,skill,intercept(o,skill,{...flight,flare}))")
    }
    s="import {illuminate} from './e6/laser.ts'\nimport {sweepScene} from './projectiles.ts'\n"+s
    s=s.replaceAll("from './catalog.ts'","from './e6/weapons.ts'")
    replace("import {inbound} from './inbound.ts'","import {inbound} from './e6/inbound.ts'")
    replace("import {playPrimary,continuePair,canBegin,beginGroup} from './armament.ts'",
      "import {playPrimary,canBegin,beginGroup,setStores} from './e6/armament.ts'")
    replace('storeView,setStores,rotateStores','storeView,rotateStores')
    replace('packFlares,pointsByCard,type Special','packFlares,type Special')
    s="import {pointsByCard} from './e6/weapons.ts'\n"+s
    replace("const long=o.other.missile==='horizon'","const long=o.incomingType==='horizon'")
    // Respond to every credible time-to-contact. The regular pilot still
    // reacts later, turns less hard and uses the same visible information.
    replace("eta<(skill==='ace'?1.26:1.03)&&(!defend||eta<1.08)&&(skill==='ace'||gesture<.63)",
      "eta<(skill==='ace'?1.26:1.15)&&(!defend||eta<1.08)")
    replace("eta<(skill==='ace'?.65:.81)&&a.flares>0&&!a.flareCD&&(skill==='ace'||defend||gesture<.72)",
      "eta<(skill==='ace'?.65:.72)&&a.flares>0&&!a.flareCD")
    if(edition==='e8'){
      // Start banking while there is still time to change the flight path.
      replace("eta<(skill==='ace'?1.26:1.15)&&(!defend||eta<1.08)",
        "eta<(long?(skill==='ace'?1.42:1.36):(skill==='ace'?1.86:1.72))")
    }
    replace('if(a.overheat)a.overheat--',"if(a.overheat&&!--a.overheat&&a.gun==='laser')a.heat=0")
    replace('if(a.heat)a.heat=',"if(a.heat&&a.gun!=='laser')a.heat=")
    replace('if(free||continuePair(s,i))return','if(free)return')
    replace('  const losses=advancePieces(s,before)',[
      '  const losses=advancePieces(s,before)',
      '  illuminate(s,0,inputs[0],losses[1],sweepScene)',
      '  if(!s.free)illuminate(s,1,inputs[1],losses[0],sweepScene)'
    ].join('\n'))
  }
  if(file==='projectiles.ts'){
    s="import {pursue,resolveRound} from './e6/guidance.ts'\nimport {grazePoints,novaRadius} from './e6/weapons.ts'\n"+s
    replace('pointsByCard,grazePoints,activeCount','pointsByCard,activeCount')
    replace('(a.pack?22:16)**2','novaRadius**2')
    replace('function sweepScene(','export function sweepScene(')
    block('// The flare stays on the old flight path.', 'function nextPoint(')
    replace('return pursuit(s,item,from,dir)','return pursue(s,item,from,dir)')
    replace('  const previous=s.p.map(a=>a.flight)\n','')
    replace('    if(item.order!==undefined)finishChain',[
      '    if(item.modern){',
      '      if(part){losses[j][part==="hull"?"body":part]+=points;losses[j].heavy+=points}',
      '      resolveRound(s,item,!!part,splash,!!scene,distance)',
      '      continue',
      '    }',
      '    if(item.order!==undefined)finishChain'
    ].join('\n'))
    block('  for(const i of [0,1] as const){\n    const a=s.p[i],b=s.p[1-i]\n    if(!a.flight)a.channel=0','  return losses',
      '  for(const a of s.p)a.diverted=!!a.flight&&a.nearest<0\n')
  }
  if(file==='combatPilot.ts'){
    replace("from './catalog.ts'","from './e6/weapons.ts'")
    replace('isSpecial,grazePoints,pointsByCard,type Special','isSpecial,type Special')
    s="import {grazePoints,pointsByCard} from './e6/weapons.ts'\n"+s
    replace('a.flight||a.salvo||a.lock||a.followUp','a.salvo||a.lock')
    replace("&&\n    !(id==='horizon'&&(a.warming||a.longRest))",'')
    replace('const dt=d/(travel[a.gun]*HZ)',"const dt=a.gun==='laser'?0:d/(travel[a.gun]*HZ)")
  }
  if(file==='fleetPilot.ts'){
    if(edition==='e8'){
      // A stale legEnd used to hold the same break for several seconds.
      replace("if(!widen&&!reverse&&!matched){","if(a.leg==='open'||a.leg==='reverse'||!widen&&!reverse&&!matched){")
      replace("  const straight=fast?2.85:h.patience>.5?1.7:2.1+.32*h.carry",
        "  const straight=fast?2.4:h.patience>.5?1.5:1.8+.25*h.carry")
      replace("  const duration=straight+.45*a.style+.38*a.wing+(stretch?1.8:0)",
        "  const duration=straight+.45*a.style+.38*a.wing+(stretch?.85:0)")
    }
    replace('.16+r.range/10800-normal','.16-normal')
    replace("right=(gesture<.27||gesture>.74?-1:1)*(skill==='ace'?1:.73)",
      "right=(skill==='hunter'&&Math.abs(a.bank)>.43?-Math.sign(a.bank):gesture<.27||gesture>.74?-1:1)*(skill==='ace'?1:.81)")
  }
  if(file==='fastTrack.ts'){
    if(edition==='e8'){
      s="import {strideOf} from './e8/rounds.ts'\n"+s
      replace('const pace=travel[a.gun]*HZ',"const pace=a.gun==='laser'?Infinity:strideOf(a,a.gun)*HZ")
    }else replace('const pace=travel[a.gun]*HZ',"const pace=a.gun==='laser'?Infinity:travel[a.gun]*HZ")
  }
  if(edition==='e8')s=s.replaceAll("from './e6/weapons.ts'","from './e8/weapons.ts'")
  return s
}
