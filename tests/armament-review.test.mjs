import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {engine,fireControl,matches,play,summary} from '../tools/armament-review.mjs'

const game=await engine(fileURLToPath(new URL('../',import.meta.url)))
const list=matches(game,1,false)

test('筛选部分武器后仍连续编号并保留同一开局的双座',()=>{
  const few=matches(game,2,false,'both',['laser','horizon'])
  assert.equal(few.length,2*6*2*2*2)
  assert.ok(few.every((r,i)=>r.id===i))
  const expected=matches(game,2,false).filter(t=>['laser','horizon'].includes(t.key))
  assert.deepEqual(few,expected.map((t,id)=>({...t,id})))
})

test('武器评测仅调换主武或两个挂点，镜像对照不重复比赛，留出开局独立',()=>{
  const front=new Set(matches(game,40,false).map(t=>t.seed))
  assert.ok(matches(game,40,true).every(t=>!front.has(t.seed)))
  assert.equal(list.length,6*2*(2+9*2))
  const pairs=Object.groupBy(list,t=>[t.map,t.mode,t.key])
  for(const [a,b] of Object.values(pairs)){
    const {blue,red}=a
    assert.equal(blue.jet,'falcon')
    assert.equal(red.jet,'falcon')
    assert.equal(game.parsePack(blue.pack),blue.pack)
    if(game.primaryIds.includes(a.key)){
      assert.equal(blue.gun,a.key)
      assert.equal(red.gun,'classic')
      assert.equal(blue.pack,red.pack)
    }else{
      assert.equal(blue.gun,red.gun)
      assert.equal(red.pack,'MMMMMMFB')
      assert.equal(blue.missile,a.key==='pod'?'standard':a.key)
      const glyph=a.key==='pod'?'P':game.glyph[a.key]
      assert.equal(blue.pack.replace(glyph+glyph,''),'MMMMFB')
    }
    if(a.mirror){
      assert.equal(b,undefined)
      assert.deepEqual(blue,red)
    }else{
      assert.equal(a.seed,b.seed)
      assert.deepEqual([blue,red],[b.red,b.blue])
      assert.deepEqual([a.seat,b.seat],[0,1])
    }
  }
})

test('专项火控不取不可见敌机信息，不改驾驶或诱饵，长空近距换回青隼',()=>{
  const input=Object.freeze({right:.4,up:-.12,thrust:.5,boost:true,flare:true})
  const blind={visible:false,get other(){throw Error('hidden')}}
  assert.equal(fireControl(game,blind,input),input)
  const s=game.create(false,1,{map:'coast',physics:'realistic',blue:{pack:'MMMMLLFB',missile:'horizon'}})
  const [a,b]=s.p
  a.warming=0
  for(const [d,id] of [[1200,'standard'],[2400,'horizon']]){
    Object.assign(b,{x:a.x,y:a.y,z:a.z-d})
    const view=game.sense(s,0)
    const out=fireControl(game,view,input)
    for(const [k,v] of Object.entries(input))assert.equal(out[k],v)
    assert.equal(out.select,id)
  }
})

test('同一评测局可重算，六青隼对照只用前两格计分，其余归入储备',()=>{
  const task=list.find(t=>t.mode==='tuned'&&t.key==='standard')
  const row=play(game,task,'hunter')
  assert.deepEqual(play(game,task,'hunter'),row)
  const stat=summary([row])['tuned/standard']
  assert.equal(stat.games,1)
  assert.equal(stat.n,2)
  assert.deepEqual(stat.weapon,stat.reference)
  assert.ok(stat.weapon.shots<=4)
  for(const {weapons} of row.players){
    assert.ok((weapons.standard?.shots??0)<=2)
    assert.ok((weapons.reserve?.shots??0)<=4)
    if(weapons.reserve)assert.equal(weapons.standard.shots,2)
  }
})
