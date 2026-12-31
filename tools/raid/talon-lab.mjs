import {FlightControls} from '../../src/controls.ts'

// Fork the unchanged match after the chosen reaction delay. Only seat 1's
// keyboard input changes. Opponents, wing pilots, ammunition and all shots
// already in the air continue from the cloned simulation.
function escape(engine,source,opt,end,bank,pull=true,keysHeld){
  const s=structuredClone(source),a=s.p[1],keys=new FlightControls(),start=s.tick
  const side=a.bank>0?'bankLeft':'bankRight'
  keys.resumePower(a)
  if(bank)keys.down(side,false)
  if(keysHeld)for(const code of keysHeld)keys.down(code,false)
  const hp=a.life
  let talon=0,lance=0,crash=false
  while(!s.winner&&a.life&&s.tick<end){
    const k=s.tick-start
    if(pull&&k===(bank?14:0)){
      keys.keys.delete(side);keys.down('pull',false)
    }
    const action={...keys.steer(a,false,[0,0]),flaps:!!a.flaps}
    const overrides=[undefined,action]
    if(opt.wing==='rookie')for(let id=2;id<s.p.length;id++){
      if(!s.p[id].life)continue
      overrides[id]=s.tick%6===0?engine.rookiePilot(engine.senseRaid(s,id),s.config.rules):s.actions[id]
    }
    engine.stepRaid(s,overrides)
    for(const e of s.events){
      if(e.target===1&&e.type==='hit'&&e.weapon==='talon'&&!e.actor)talon+=e.value
      if(e.type==='hit'&&!e.actor&&e.target===1&&e.weapon==='lance')lance+=e.value
      if(e.type==='crash'&&e.actor===1)crash=true
    }
  }
  return {talon,lance,lost:hp-a.life,killed:!a.life,crash}
}

export function talonTrials(engine,opt){
  const windows=[],rails=[]
  let active,rail
  return {windows,rails,afterStep(s){
    const t=s.tick,a=s.p[1],r=s.p[0].arsenal
    if(!rail&&a.life&&r?.kind==='lance'&&r.target===1&&r.age===0){
      rail={start:t,end:t+r.charge+38,life:a.life,keep:0}
      rails.push(rail)
    }
    if(rail){
      if(s.events.some(e=>e.type==='launch'&&e.weapon==='lance'&&e.target===1))rail.fired=t
      if(!rail.lock&&r?.kind==='lance'&&r.target===1&&r.charge-r.age===opt.commit){
        rail.lock=t
        rail.straight=escape(engine,s,opt,rail.end,false,false)
        rail.pull=escape(engine,s,opt,rail.end,false)
        rail.roll=escape(engine,s,opt,rail.end,true)
      }
      if(t===rail.lock+12&&a.life)rail.late=escape(engine,s,opt,rail.end,false)
      for(const e of s.events)if(e.type==='hit'&&e.weapon==='lance'&&e.target===1)rail.keep+=e.value
      if(t>=rail.end||s.winner||!a.life||!rail.fired&&!r)rail=undefined
    }
    if(!active&&a.life&&s.events.some(e=>e.type==='warning'&&e.weapon==='talon'&&e.target===1)){
      active={start:t,end:t+115,stage:s.p[0].stage,mode:s.p[0].tactics?.mode,life:a.life}
      windows.push(active)
    }
    if(!active)return
    if(t===active.start+opt.react){
      active.pre=a.life
      if(opt.evasion&&a.life&&s.p[0].talon?.id===1){
        const b=s.p[0]
        active.flight={g:a.normalG,alpha:a.alpha,roll:a.bank,v:a.speed,h:a.y,
          d:Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),fix:!!b.talon.fix,lag:t-b.talon.since}
        // Only inputs that the player can actually hold. Results are not
        // supplied to the controller, including when another window follows.
        const keys={relax:[],push:['dive'],right:['yawRight'],left:['yawLeft'],
          downLeft:['dive','bankLeft'],upRight:['pull','bankRight'],
          yawUp:['pull','yawRight'],yawDown:['dive','yawLeft']}
        for(const [key,held] of Object.entries(keys))active[key]=escape(engine,s,opt,active.end,false,false,held)
      }
      active.pull=escape(engine,s,opt,active.end,false)
      active.roll=escape(engine,s,opt,active.end,true)
      active.keep={talon:0,lost:0,killed:!a.life,crash:false}
    }
    if(active.keep){
      active.keep.lost=active.pre-a.life
      active.keep.killed=!a.life
      if(t>active.start+opt.react)for(const e of s.events){
        if(e.type==='hit'&&e.target===1&&!e.actor&&e.weapon==='talon'){
          active.keep.talon+=e.value
          active.hit??=t
        }
        if(e.type==='crash'&&e.actor===1)active.keep.crash=true
      }
    }
    if(t>=active.end||s.winner||!a.life)active=undefined
  }}
}
