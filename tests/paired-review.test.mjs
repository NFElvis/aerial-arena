import test from 'node:test'
import assert from 'node:assert/strict'
import {changes,groups,paired,breakdown,combined} from '../tools/invite/change.mjs'
import {capacity,resources,fairnessReport,gatewayAccounting} from '../tools/director/fairness.mjs'
import {verifyCapacity} from '../tools/director/process.mjs'
import {policy,plan,totals} from '../tools/duet/cup-policy.mjs'
import {receiptTable} from '../tools/duet/cup-host.mjs'

test('叫回 · 网关零响应且未触发任何工具才免计，原始次数逐轮保留',()=>{
  const round=(attempt,events=[],result='网关拒绝请求',phase='first')=>[
    {type:'call',attempt,phase},...events.map(type=>({type,phase})),{type:'exit',phase,result}]
  const rows=[...round(1,['message'],'已返回'),...round(2,['tool-begin','tool']),
    ...round(3),...round(4),...round(5),...round(6),...round(7,['request'],'已返回'),
    ...round(1,['message'],'网关拒绝请求','final')]
  assert.deepEqual(gatewayAccounting(rows,'first',7),{charged:3,refused:[3,4,5,6]})
  assert.deepEqual(gatewayAccounting(rows,'final',1),{charged:1,refused:[]})
  for(const signal of ['message','tool','tool-begin','request'])
    assert.equal(gatewayAccounting(round(1,[signal]),'first',1).charged,1)
  assert.equal(gatewayAccounting(round(1,[],'登录失效'),'first',1).charged,1)
  assert.equal(gatewayAccounting([...round(1),...round(1)],'first',1).charged,1)
  assert.equal(gatewayAccounting(round(1).slice(0,-1),'first',1).charged,1)
  const report=fairnessReport({players:{C:{tool:'dsh'}}},{resources:resources({players:{C:{tool:'dsh'}},concurrency:1,recalls:3,idleMinutes:10}),
    seats:{C:{first:{used:0},firstCalls:7,firstGatewayMisses:[3,4,5,6]}}})
  assert.match(report,/C \| 上半场 \| 自动 \| — \| 0 \| 2 \|/)
  assert.match(report,/3、4、5、6/)
})

function pairRows(){
  const sample=plan(policy(2),'compare','a1'.repeat(32)).slice(0,8)
  return sample.map(g=>{
    const points={'11':[0,3],'12':[2,0],'21':[3,0],'22':[1,1]}[g.version]
    if(g.swap)points.reverse()
    return {...g,tick:150,points}
  })
}
test('同开局 · 双向固定首版和终版，红蓝独立配对，分母为每列实际满分',()=>{
  const rows=pairRows()
  const {A,B}=changes(rows,['A','B'])
  assert.equal(A.first.games,2);assert.equal(A.final.games,2)
  assert.equal(A.first.delta,6);assert.equal(A.final.delta,-2)
  assert.equal(A.first.better,2);assert.equal(A.final.worse,2)
  assert.equal(B.first.delta,-6);assert.equal(B.final.delta,2)
  assert.equal(A.first.pp,100);assert(Math.abs(A.gap-400/3)<1e-9)
  assert(Math.abs(A.average-100/3)<1e-9)
  assert.equal(B.average,-A.average)
  assert.equal(A.byEnemy.B.average,A.average)
  const [blue,red]=groups(rows).values()
  assert.deepEqual(paired(blue,'A','2').map(g=>g.no),[3,7])
  assert.deepEqual(paired(red,'B','2').map(g=>g.no),[6,8])
  assert.deepEqual(paired(red,'A','1').map(g=>g.no),[2,6])
  assert.throws(()=>paired(red,'C','2'))
  assert.throws(()=>groups(rows.slice(1)),/不完整/)
  assert.throws(()=>groups([...rows,rows[0]]),/重复/)
  for(const bad of [{draw:'drift'},{map:'bad'},{lane:8},{swap:1},{red:'A1'}])
    assert.throws(()=>groups([{...rows[0],...bad},...rows.slice(1)]))
})
test('十席 · 每人每列 432 局，打分相同无虚假进步，不生成判负空录像入口',()=>{
  const rows=plan(policy(10),'compare','ab'.repeat(32)).map(g=>({...g,points:[1,1],tick:300}))
  assert.equal(rows.length,totals(10).compare)
  for(const c of Object.values(changes(rows,policy(10).seats))){
    assert.equal(c.first.games,432);assert.equal(c.final.games,432)
    assert.equal(Object.keys(c.byEnemy).length,9)
    assert.equal(c.gap,0);assert.equal(c.average,0)
  }
  assert(!changes(pairRows().map(g=>({...g,tick:0})),['A','B']).A.first.clip)
})
test('胜率组成 · 撞地、违规、双负、普通平局和真正武器击毁分开',()=>{
  const data=[
    ['elimination','A','战机被击毁'],['elimination','A','触地坠毁'],['forfeit','A',''],
    ['extra','A',''],['stalemate',null,''],['doubleFault',null,''],['untouched',null,''],['lead','B','']
  ].map(([verdict,winner,reason])=>({blue:'A',red:'B',verdict,winner,reason}))
  const {A,B}=breakdown(data)
  assert.deepEqual(A,{games:8,wins:4,kill:1,out:1,forfeit:1,timed:1,draws:2,losses:2})
  assert.equal(B.losses,5);assert.equal(B.timed,1)
  assert.equal(combined(A,B).games,16)
})
test('调度 · 按本机并行能力分配相同上限，异地席不占本机容量',async()=>{
  const plan={concurrency:3,players:{A:{tool:'codex'},B:{tool:'dsh'},C:{tool:'file'}},idleMinutes:10,recalls:3}
  const b=resources(plan,capacity(6,6))
  assert.equal(b.parallel,2);assert.equal(b.remote,1)
  assert.equal(b.rate,1666);assert.equal(capacity(20,20).rate,500)
  assert.equal(b.rate,resources({...plan,concurrency:1},capacity(6,6)).rate)
  assert.throws(()=>resources(plan,capacity(4,4)),/并行|上限/)
  assert.equal(capacity(1,1).max,1)
  const r={began:1,closed:3000001,deadline:3600001,used:4}
  const state={resources:b,seats:{A:{first:r,firstCalls:2,incidents:[{phase:'first',kind:'限流',at:123}]},B:{},C:{}}}
  const report=fairnessReport(plan,state)
  assert.match(report,/3000 \| 4 \| 1 \| 1/)
  assert.match(report,/限流/)
  if(process.platform==='win32')await verifyCapacity(capacity().rate)
})
test('收卷表 · 计时来自已验收的锁定记录，区分相同交卷和自动沿用，不输出散列或身份',()=>{
  const v={used:2,reason:'deadline',spent:3600000,hash:'secret'}
  const config=policy(2)
  const text=receiptTable({config,locked:{first:{A:v,B:v},final:{A:{...v,carry:true},B:v}}})
  assert.match(text,/自动沿用首版/)
  assert.match(text,/交卷内容与首版相同/)
  assert(!text.includes('secret'))
  assert.equal(text.trim().split('\n').length,5)
})
