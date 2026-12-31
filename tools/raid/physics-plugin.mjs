// Keep the official match graph byte-for-byte intact. The R1 page and headless
// batch tool opt into the *same* E8.4 flight functions at bundle time. No source
// change in the regular build. R1 has a distinct aircraft profile.
import {registerVariant} from './airframe.mjs'
import {registerContacts} from './contacts.mjs'
import {basename,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readFile} from 'node:fs/promises'
import {energyFlight} from '../envelope/energy-plugin.mjs'
import {physicalFlight} from '../envelope/physical-plugin.mjs'

export const raidPhysics={name:'raid-physics',setup(build){
  registerVariant(build)
  registerContacts(build)
  // One virtual copy for all R1 missiles. Each missile owns its original
  // target ID for its entire lifetime, independent of the pilot's next lock.
  const guide=fileURLToPath(new URL('../../src/e6/guidance.ts',import.meta.url))
  build.onResolve({filter:/^arena:raid-guidance$/},()=>({path:guide,namespace:'raid-guidance'}))
  build.onLoad({filter:/\.ts$/,namespace:'raid-guidance'},async()=>{
    const code=await readFile(guide,'utf8'),anchor='s.p[1-p.owner]'
    if(code.split(anchor).length!==3)throw Error('R1 导弹目标接入点已变化')
    const law='const budget=r.turn*active*grip*authority*aspect'
    if(code.split(law).length!==2)throw Error('R1 弹药接入点已变化')
    const aim='aim.sub(from).normalize()'
    if(code.split(aim).length!==2)throw Error('霜刃导引接入点已变化')
    const motor='const v=nextSpeed(id,age,speed,effort,density)'
    if(code.split(motor).length!==2)throw Error('越肩霜刃动力接入点已变化')
    return {loader:'ts',resolveDir:dirname(guide),watchFiles:[guide],contents:
      "import {forkAim,shoulderTurn,shoulderMotorDelay,tideAuthority,tideLook} from '../raid/duelistGuidance.ts'\n"+
      code.replace('age=s.tick-p.born','age=s.tick-p.born-(p.ignite??0)').replaceAll(anchor,'s.p[p.target]')
        .replace('const look=r.lead*', 'const look=p.ignite?tideLook(aim,from,b,age,grip):r.lead*')
        .replace(aim,"if(p.special==='frost')forkAim(p,aim,from,age,grip)\n    "+aim)
        .replace(motor,"const v=nextSpeed(id,p.overShoulder?age-shoulderMotorDelay:age,speed,effort,density)")
        .replace(law,law.replace('const budget','let budget')+"*(p.special==='frost'?(s.config.boss==='elite'?1.72:1.54):s.p[p.owner].zf?(s.config.boss==='elite'?1.48:1.28):1)*(s.p[p.owner].interceptor?(p.special==='salvo'?(p.ignite?tideAuthority(age,s.config.boss==='elite'):1.53):1.14):1)\n    if(p.overShoulder)budget=shoulderTurn(age,speed,grip,active,budget)")}
  })
  energyFlight.setup(build)
  physicalFlight.setup({
    onResolve:build.onResolve.bind(build),
    onLoad(options,load){
      if(options.namespace!=='physical-flight-e8')return build.onLoad(options,load)
      build.onLoad(options,async args=>{
        const r=await load(args)
        if(basename(args.path)==='core.ts'){
          // XF-01's enlarged fuel supply only extends burn time. Leave the
          // common two-second wait and the stock recharge rate unchanged.
          const fuel='reserveRate(a,!!c.boost,spec)'
          if(!r.contents.includes(fuel))throw Error('加力模型接入点已变化')
          r.contents=r.contents.replace(fuel,'('+fuel+'*(a.interceptor&&a.boosting?.48:1))')
          r.contents+='\nexport {fly,deploy,checkGround,finishBreak,fire,sweepScene}\n'
        }
        if(basename(args.path)==='projectiles.ts'){
          // Fixed-length R3 beams and bolts can be exact multiples of the
          // 3 m sample interval. Recomputing their length after rotation may
          // round to either side of ceil() on different JS runtimes.
          const head='function sweepScene(from:Vector3,to:Vector3,map:Arena,stop:number)'
          const count='Math.ceil(from.distanceTo(to)*stop/3)'
          if(!r.contents.includes(head)||!r.contents.includes(count))throw Error('地形射线接口已变更')
          r.contents=r.contents.replace(head,head.slice(0,-1)+',fixedLength?:number)')
            .replace(count,'Math.ceil((fixedLength??from.distanceTo(to))*stop/3)')
        }
        return r
      })
    }
  })
}}
