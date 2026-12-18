import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {aftermath,lastContact} from '../src/aftermath.ts'
import {ends} from '../src/planform.ts'
import {endContact,damagedSpiral,heatEnvelope,endRim,tailClearance,paintEndWake,paintEndContact} from '../src/endGlow.ts'
import {exhibition,duelOpening} from '../src/exhibition.ts'
import {matchSetup} from '../src/catalog.ts'
import {endingPlan,endingShot} from '../src/duelEnd.ts'

function run(map,seed){
  const params=new URLSearchParams({watch:'duel',ending:'1',physics:'realistic',map,seed:String(seed)})
  const opening=duelOpening(params)
  const frames=exhibition(opening.seed,matchSetup(params),opening.pilots)
  const end=frames.at(-1), plan=endingPlan(end,0,null,frames)
  return {frames,plan,end,paths:aftermath(end)}
}

function ink(path){
  const camera=new PerspectiveCamera(46,848/478,.2,2000),out=[]
  camera.position.set(path.origin.x+23,path.origin.y+11,path.origin.z+22)
  camera.lookAt(path.origin.x,path.origin.y,path.origin.z);camera.updateMatrixWorld()
  return {out,art:{camera,px:488,height:478,
    smoke:(p,...seq)=>out.push(['smoke',p.toArray(),...seq]),
    light:(p,...seq)=>out.push(['light',p.toArray(),...seq])}}
}

test('the terminal ink is gated by presentation contact, never by motion age alone',()=>{
  const {frames,plan,end,paths}=run('coast',5)
  const prior=endingShot(plan,frames,plan.pre-.01),first=endingShot(plan,frames,plan.pre+.05)
  assert.equal(first.effect,0)
  assert.deepEqual(endContact(prior.image,{paths,age:-.01,quiet:false}),[])
  assert.deepEqual(endContact(end,{paths,age:NaN,quiet:false}),[])
  assert.deepEqual(endContact(end,undefined),[])
  const [terminal,...rest]=endContact(first.image,{paths,age:.05,quiet:false})
  assert.deepEqual(rest,[])
  assert.equal(terminal.p.kind,'burn')
  assert.equal(terminal.hit.id,lastContact(end,plan.subject).id)
  assert.deepEqual(endContact({...end,contacts:end.contacts.map(h=>({...h,splash:true}))},{paths,age:.05,quiet:false}),[])
  assert.deepEqual(endContact({...end,winner:null},{paths,age:.05,quiet:false}),[])
  assert.deepEqual(endContact({...end,reason:'空中相撞'},{paths,age:.05,quiet:false}),[])
  const normal=ink(terminal.p), quiet=ink(terminal.p)
  paintEndContact(terminal.p,terminal.hit,{paths,age:.05,quiet:false},normal.art)
  paintEndContact(terminal.p,terminal.hit,{paths,age:.05,quiet:true},quiet.art)
  assert.ok(normal.out.some(mark=>mark[0]==='light'))
  assert.ok(quiet.out.length>0&&quiet.out.every(mark=>mark[0]!=='light'))
  assert.ok(heatEnvelope(.05,true)<heatEnvelope(.05,false)*.33)
  assert.equal(heatEnvelope(.186,false),0)
})

test('replay ink does not mutate paths and is deterministic after reverse seeks',()=>{
  for(const [map,seed,kind] of [['coast',5,'burn'],['city',11,'spiral'],['canyon',21,'breakup']]){
    const {paths,plan,end}=run(map,seed)
    const track=paths[plan.subject]
    assert.equal(track.kind,kind)
    assert.equal(endContact(end,{paths,age:.05,quiet:false})[0].p,track)
    const b=JSON.stringify(paths)
    const stroke=(age,quiet=false)=>{
      const {out,art}=ink(track)
      paintEndWake(track,age,seed,quiet,art)
      for(const mark of out)assert.ok(mark.slice(1).flat().every(Number.isFinite))
      return out
    }
    const first=stroke(.19),later=stroke(.94)
    assert.ok(first.length>0&&later.length>0)
    assert.deepEqual(first,stroke(.19))
    assert.deepEqual(stroke(0),[])
    assert.deepEqual(stroke(-.2),[])
    assert.ok(stroke(.19,true).every(mark=>mark[0]!=='light'))
    assert.equal(JSON.stringify(paths),b)
  }
})

test('thermal footprint remains behind the aircraft planform for every silhouette',()=>{
  for(const [jet,z] of Object.entries(ends)){
    assert.equal(tailClearance(jet,z,4),0)
    assert.equal(tailClearance(jet,z+.02,3),0)
    for(const x of [0,.35,.85,1.22,-1.35,2.6,3.8,4.1]){
      const width=1.2,aft=endRim(jet,x,width)
      assert.equal(tailClearance(jet,aft-.02,width,x),0)
      const centre=aft+.60,d=tailClearance(jet,centre,width,x)
      assert.ok(d>0&&centre-d/2>aft)
    }
    for(const d of [.2,.4,1,2,3,5]){
      const width=tailClearance(jet,z+d,6)
      assert.ok(z+d-width/2>z)
    }
  }
})

test('only a recorded serious rear strike opens the spiral flame journal',()=>{
  for(const [map,seed,expected] of [['coast',123,true],['city',11,true],['canyon',4,false],['coast',180,true]]){
    const {end,paths,plan}=run(map,seed)
    const path=paths[plan.subject],hit=lastContact(end,plan.subject)
    assert.equal(path.kind,'spiral')
    assert.equal(damagedSpiral(path,hit),expected)
    assert.equal(damagedSpiral(path,{...hit,splash:true}),false)
    assert.equal(damagedSpiral({...path,origin:{...path.origin,tail:0,engine:0}},hit),false)
    const i=ink(path)
    paintEndWake(path,.18,seed,false,i.art,damagedSpiral(path,hit))
    assert.equal(i.out.some(mark=>mark[6]>1),false) // opacity stays bounded
    assert.equal(i.out.some(mark=>mark[7]===1),expected) // matte fire style
  }
})
