import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
import {plot} from '../raid/r15b-film.mjs'
import {read,tables} from './analyse.mjs'
const jobs=[['layoutHold',46,262],['tacticMix',321,417],['moves1',17,305],['tacticMix',23,215],['fire',169,25],['tacticMix',30,78],['tacticMix',329,425],['layout1',9,9,'finishCup'],['layout1',46,46,'finishCup']]
const refs=jobs.flatMap(([src,i,j,other=src])=>[read(src)[i],read(other)[j]])
if(process.argv[2]==='pick'){
 writeFileSync('.cache/study/reels.json',JSON.stringify(refs))
 process.exit(0)
}
const names={A:'Neon',B:'Sol',C:'Astra',D:'Flash',E:'均衡独飞',F:'流光吊舱',G:'越岭追射'}
const films=read('films3')
assert.equal(films.length,jobs.length*2)
films.forEach((r,i)=>{
 for(const k of ['winner','time','damage','map','seed','front','circle','blue','red','score'])assert.equal(r[k],refs[i][k],k+' '+i)
 for(const v of r.film.frames)assert.equal(v[1].length,4)
})
const clips=[
 [7,'二打一','二打一，为什么还要一起绕圈？','原驾驶程序','二号机拉起再切回',24,
  '25.98 秒蓝2击落红1。注意蓝2在 31 秒后的高度差。左屏最后一次伤害在 35.10 秒，随后一直绕到时限。右屏蓝2在 55.30 秒命中，蓝1接上，在 57.92 秒击落红2。'],
 [0,'山后出现','出山后的第一枪，谁先看见侧面？','原版入口','山侧进场与迎头缓锁',14,
  '右屏红2在 18 秒重新看见蓝1，20.43 秒第一次从侧面命中，23.95 秒击落。两侧都是原交卷，变化来自起点和锁定规则，不能据此断定程序有意伏击。'],
 [1,'一引一打','追兵咬上长机，僚机从侧面打进来','原驾驶程序','红队主动引敌与接应',17,
  '两边均用迎头缓锁。右屏红1侧切求援，蓝2追入；21.75 秒形成持续追击，23.63 秒起红2连续命中蓝2。左屏的红1在 18.50 秒已经出局。'],
 [2,'拉开再进','两架飞萤从同一场缠斗中脱开','原驾驶程序','红队改变盘旋平面',20,
  '两边都是现行地图和武器。右屏红队在持续绕圈后斜向拉起，28 秒左右先后拉到 1.5 公里外，36.60 秒红2重新命中。左屏最长平转 45 秒，右屏 2.75 秒。'],
 [6,'拖带回援','一次回头，能不能救下队友？','原驾驶程序','红队主动引敌与接应',29,
  '两边均用迎头缓锁。右屏红2在 30.25 秒与蓝1拉开，随后回头。红1在 33.82 秒求援，红2在 36.83 秒命中追兵，但红1仍在 38.10 秒被击落。命中追兵不等于救援成功。'],
 [5,'分线进场','两架飞机分别从哪里进入交战？','原版前后梯次','蓝队僚机另寻进场线',10,
  '两边都用原版武器。右屏仅给蓝队增加侧线进场和僚机转入动作。红2在 18.87 秒先打中蓝1，蓝2在 23.18 秒开始命中追兵。这个样本是赢局，整组采用该动作的得分下降。'],
 [4,'跟瞄差距','同样的飞机与武器，为什么一边绕了两分钟？','红队关闭额外跟瞄','红队原交卷',16,
  '只把红队的跟瞄补偿从 0.238 改到 0。左屏红2在 36.70 秒阵亡，剩下两架满血转到 150 秒平局。右屏红2在 20.10 秒和 37.28 秒先后击落两架对手。可拖到后段看左屏盘旋。'],
 [8,'配合失误','同一个二打一动作，也可能葬送优势','原驾驶程序','二号机拉起再切回',22,
  '红队都在 22.62 秒取得人数优势。原程序在 43.42 秒结束比赛。右屏红2拉起后错过这一轮进攻，后来红2和红1在 77.03 秒、78.58 秒先后触地。改变航迹有风险，不能断定直接触地的原因就是前面的拉起。'],
 [3,'失败案例','主动脱圈也会把原本的胜局送掉','原驾驶程序','红队固定加速脱圈',45,
  '两边都用原版规则。蓝队 16 秒左右先击落红2。右屏红1拉开再回攻，虽把最长平转从 30.5 秒压到 14 秒，却被蓝2反杀。左屏红1赢下残局。']
].map(([idx,tab,title,left,right,cue,intro])=>{
 const [a,b]=films.slice(idx*2,idx*2+2)
 const pair=[a.film,b.film]
 const rendered=pair.map((f,i)=>{
    const plate=plot(f,i?right:left)
    return {...plate,marks:f.marks}
 })
 // Identical camera bounds on identical initial lanes. Use the same scale
 // with separate map centres when measuring a different part of the map.
 const share=a.mode===b.mode&&!b.bot.includes('pocket')
 const span=Math.max(...rendered.map(p=>p.span))
 const view=pair.map((f,i)=>{
  let frames=pair.flatMap(q=>q.frames)
  if(!share){
    const {x,z}=rendered[i],m=(span-970)/2
    frames=f.frames.concat([[0,[[x-m,0,z-m,1],[x+m,0,z+m,1]]]])
  }
  const plate=plot({...f,frames},i?right:left)
  return {...plate,frames:f.frames,end:f.frames.at(-1)[0]}
 })
 return {tab,title,cue,intro,labels:[left,right],films:view,match:'蓝 '+names[b.blue]+'　对　红 '+names[b.red]}
})
const template=readFileSync('tools/tactics/deck.html','utf8')
const out=process.argv[2]
mkdirSync(out,{recursive:true})
writeFileSync(join(out,'双机战术试飞.html'),template.replace('/*DATA*/null',()=>JSON.stringify({clips,tables}).replaceAll('<','\\u003c')))
console.log('clips',clips.length)
