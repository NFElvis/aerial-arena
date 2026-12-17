import {jetIds,type Airframe} from './fleet.ts'

export type BuiltinPilot='rookie'|'hunter'|'ace'
export const flyingStyles={
  rookie:{name:'平缓转弯',notes:{
    falcon:'慢慢压坡度，贴得太久就拉开。',
    wisp:'肯降速跟转，换方向时偏慢。',
    volt:'直线加速，入弯留出较大空间。',
    orca:'缓慢压翼，偏爱走大弧线。',
    raven:'小幅修正方向，少做连续反打。'}},
  hunter:{name:'贴弯跟飞',notes:{
    falcon:'短放襟翼收紧转弯，出弯再加速。',
    wisp:'放慢速度，沿小半径持续跟转。',
    volt:'拉开时保持高速，缠绕过久会主动改线。',
    orca:'提前开始滚转，稳住坡度跟飞。',
    raven:'快速换边，接近目标方向就收杆。'}},
  ace:{name:'错层反打',notes:{
    falcon:'迎面交会先抬高，再换向跟转。',
    wisp:'入弯时用加力保住速度，有余速才放襟翼。',
    volt:'有余速就爬升，连续转弯后借直线恢复。',
    orca:'提前压翼，拉开后借高度差完成换向。',
    raven:'快速反打，借高度差重新入弯。'}}
} satisfies Record<BuiltinPilot,{name:string,notes:Record<Airframe,string>}>

// Reproducible 1000 m trials in docs/reports/flight-v30.json.
// Only pilot preferences depend on this small calibration table. It has
// no authority over the aircraft, its control limits or the other pilot.
export const trials={
  falcon:[480,718.14, .63333,43,92.37],
  wisp:  [360,653.928,.61667,58,67.001],
  volt:  [500,595.17, .65,   62,138.554],
  orca:  [500,749.572,.96667,82,84.207],
  raven: [450,670.94, .55,   36,96.097]
} satisfies Record<Airframe,[number,number,number,number,number]>

function profile(jet:Airframe){
  const [speed,exit,bank,reverse,gain]=trials[jet]
  const [base,carry,roll,swap,accel]=trials.falcon
  // A large speed loss in a half turn only favours a longer straight
  // when the engine can earn back the speed. Keep tight slow turns viable.
  const sprint=Math.min(1,Math.max(0,(carry-exit)/105)*Math.max(0,(gain-accel)/42))
  const agility=Math.max(0,(swap-reverse)/7)
  const patience=Math.max(0,(base-speed)/120)
  return {
    corner:(speed-base)/10+sprint,cruise:(gain-accel)*(.27-.19*sprint),
    pass:Math.max(0,bank-roll)+.06*sprint,look:(reverse-swap)/640,
    response:Math.min(.1,Math.max(-.09,(roll-bank)*.6)),
    breakAfter:1.65*patience-.8*sprint-1.8*agility,
    // Slow roll-in needs room to finish. A rapid wing needs time to
    // settle after a full reversal, especially if already rolling fast.
    rollIn:bank,swapTime:reverse/60,
    carry:Math.max(0,(exit-carry)/32),patience,sprint,agility
  }
}
export const handling=Object.fromEntries(jetIds.map(j=>[j,profile(j)])) as Record<Airframe,ReturnType<typeof profile>>
