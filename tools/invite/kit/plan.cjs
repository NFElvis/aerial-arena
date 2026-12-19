// Directly comparable runs. No decisions or access to the opponent program.
const lab=require('../physics.cjs')
const options=require('./plan.json')
const base=lab.start(options)
for(const route of options.routes){
  const result=lab.branch(base,route.plan)
  const p=result.track.at(-1).planes[0]
  console.log(route.name,{speed:p.speed,g:p.g,clearance:result.clearance[0],y:p.y})
}
