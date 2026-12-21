import test from 'node:test'
import assert from 'node:assert/strict'
import {policy,plan,totals} from '../tools/duet/cup-policy.mjs'
import {finalStandings} from '../tools/invite/summary.mjs'
import {cupScores} from '../tools/duet/cup-scores.mjs'
import {makePrompts} from '../tools/duet/prompts.mjs'

function standings(phase,a,b){
  const config=policy(2)
  const row=(id,points)=>({id,points,games:192,net:0,penalties:0,wins:0})
  const board=[row('A',a),row('B',b)].sort((x,y)=>y.points-x.points)
  return {phase,seats:config.seats,session:'example',kitHash:'same',config,
    scores:{board,pilots:[],maps:{},highlights:[]},rows:[]}
}

test('06.5 · 每对选手每半场 96 个双边开局，首轮、终版、对照独立',()=>{
  const p=policy(2),key='35'.repeat(32),seen=new Set()
  assert.deepEqual(totals(8),{n:8,pairs:28,first:5376,personal:1344,final:5376,finalPerSeat:1344,compare:5376})
  assert.equal(totals(16).personal,2880)
  for(const phase of ['first','final','compare']){
    const games=plan(p,phase,key),draws=new Set(games.map(g=>g.draw))
    assert.equal(games.length,192)
    assert.equal(draws.size,phase==='compare'?24:96)
    for(const d of draws){assert(!seen.has(d));seen.add(d)}
    for(let n=0;n<games.length;n+=2){
      const [x,y]=games.slice(n,n+2)
      assert.equal(x.draw,y.draw);assert.equal(x.blue,y.red);assert.equal(x.red,y.blue)
    }
  }
  for(const prompt of makePrompts(8)){
    assert.match(prompt.body,/30%.*70%/)
    assert.match(prompt.body,/192 局/)
    assert.match(prompt.body,/1344 局/)
    assert.doesNotMatch(prompt.body,/首轮分数不带入|只看终版/)
  }
})

test('06.5 · 上半场成绩可改变冠军，分榜保留各自顺序；两轮持平仅在完全相同时并列',()=>{
  const first=standings('first',432,144),final=standings('final',240,300)
  const overall=finalStandings(first,final)
  assert.equal(overall.max,576)
  assert.deepEqual(overall.board.map(p=>[p.id,p.rank,p.points]),[['A',1,(432*30+240*70)/576],['B',2,(144*30+300*70)/576]])
  assert.equal(final.scores.board[0].id,'B')
  const page=cupScores({...final,name:'test',overall})
  assert.match(page,/综合冠军　A/)
  assert.match(page,/51\.667/)
  assert.match(page,/下半场单独成绩/)
  const draw=finalStandings(standings('first',100,107),standings('final',103,100))
  assert.deepEqual(draw.board.map(p=>p.rank),[1,1])
  assert.match(cupScores({...final,name:'test',overall:draw}),/并列冠军/)
  const swing=finalStandings(standings('first',576,0),standings('final',0,576))
  assert.deepEqual(swing.board.map(p=>[p.id,p.points]),[['B',70],['A',30]])
})

test('06.5 · 同分比较两轮违规、胜局与净机况，未满轮、不同赛号和改版对照不参与',()=>{
  const a=standings('first',250,250),b=standings('final',240,240)
  const champion=()=>finalStandings(a,b).board[0].id
  a.scores.board[1].net=4
  assert.equal(champion(),'B')
  b.scores.board[0].wins++
  assert.equal(champion(),'A')
  a.scores.board[0].penalties++
  assert.equal(champion(),'B')
  assert.throws(()=>finalStandings(a,{...b,phase:'compare'}))
  assert.throws(()=>finalStandings({...a,session:'elsewhere'},b))
  b.scores.board[1].games--
  assert.throws(champion,/完整/)
})
