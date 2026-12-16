import test from 'node:test'
import assert from 'node:assert/strict'
import {endTimeline,setEndTimeline} from '../src/endTitles.ts'

test('剪辑轨与播放时间同轴，接触和余波标记与回放事件一致',()=>{
  assert.deepEqual(endTimeline({duration:5,timed:false,pre:2,run:1,hero:4}),
    {mark:.4,slow:.2,hero:.8,hasHero:true})
  assert.deepEqual(endTimeline({duration:4,timed:false,pre:1.6,run:1.25,hero:Infinity}),
    {mark:.4,slow:.3125,hero:1,hasHero:false})
  assert.equal(endTimeline({duration:4,timed:true,pre:0,run:0,hero:Infinity}).mark,0)
})

test('打开新回放复位轨道，平局不沿用上一场胜方标记',()=>{
  const styles=new Map(),classes=new Map()
  const node={style:{setProperty:(k,v)=>styles.set(k,v)},classList:{toggle:(k,v)=>classes.set(k,v)}}
  setEndTimeline(node,{timed:false,duration:5,pre:2,run:1,hero:4})
  assert.equal(classes.get('hasHero'),true)
  styles.set('--playhead',.7)
  setEndTimeline(node,{timed:false,duration:4,pre:1.6,run:1.25,hero:Infinity})
  assert.equal(classes.get('hasHero'),false)
  assert.equal(styles.get('--playhead'),'0')
})
