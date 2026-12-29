// Deterministic production doubles. They supply dialogue and edits, never results.
import {double} from './link/double.mjs'
import {need} from '../duet/files.mjs'
const identity={
  Astra:['回声','蓝白机翼，尾翼画一圈蓝星轨','我不想再等两盏灯一起亮了。'],
  Opus:['橘子汽水','橙色护目镜，机腹画两道斜线','别看我先转弯，第二趟我还会回来。'],
  Self:['铅笔头','原版头套，尾翼上画一支红铅笔','我不请家教。我给上次的自己挑错。']
}
const work={
  Astra:[
    [['&& view.inRange!==false','']],
    [['r<150 && closing>260','r<325 && closing>260']],
    [['jet: falcon','jet: wisp'],['gun: classic','gun: stream'],['pack: MMMMSSFB','pack: PPSSNNFF'],['first: standard','first: swift']],
    [['aimErr<0.04','aimErr<0.035']]
  ],
  Opus:[
    [['inT<=2.2','inT<=1.65']],
    [['r<150 && closing>260','r<265 && closing>215']],
    [['gun: classic','gun: stream'],['pack: MMMMSSFB','pack: PPRRSSFF'],['first: standard','first: swift']],
    [['&& view.inRange!==false','']]
  ],
  Self:[
    [['r<150 && closing>260','r<390 && closing>190']],
    [['&& view.inRange!==false','']],
    [['jet: falcon','jet: volt'],['pack: MMMMSSFB','pack: MMSLFFBB']],
    [['inT<=2.2','inT<=1.42']]
  ]
}
const topics={
  Astra:['我老想着两盏灯一起亮。要是敌人从侧面冲过去呢？','迎头这一下还是太近，我想早点让开。','老师，你喜欢的飞萤，借我试一圈？','我想把开火窗口收窄一点。'],
  Opus:['每次警报一响我就忙着躲，哪还有空瞄准？','快相撞才让，跟没让差多少？','机体我不换了，先换一套火力。','我再试试不用当前准星提示会怎样。'],
  Self:['我先给迎头的自己多留一点反应时间。','打横着飞的对手，我只认提前瞄准的位置试试。','这次试一下逐电，我想知道能不能驾驭。','我想少躲那么一会儿，能不能多打一轮？']
}
export function scripted(lane,kind,prompt,meta){
  const {round=1,draft=1,scene,trial}=meta
  const [name,paint,tag]=identity[lane]
  const extra=lane==='Astra'&&round===1
  if(kind==='teacher')need(!prompt.includes('@aerial-pilot')&&!prompt.includes('AA_MEM'),'源码进入教练通道')
  else need(prompt.includes('@aerial-pilot')&&prompt.includes('function pilot(view)'),'学生没有收到自己的完整源码')
  if(scene==='teach'&&prompt.includes('点播单')){
    if(kind==='teacher'&&lane==='Opus')return double({scene,round,prompt,points:trial?.stats.all.points??null})
    if(kind==='teacher'&&extra&&draft===1&&!prompt.includes('查雨燕离架'))return '先查雨燕离架前后，别猜锁定条件。【回放 下626 17.6 18.4 0.1】'
    if(kind==='teacher'&&extra&&draft===1&&!prompt.includes('真能多打中吗')&&prompt.includes('18.217 A 发射'))return '18.217 秒雨燕已经离架。回去分清楚机炮的准星和导弹锁定。'
    if(kind==='teacher'&&extra&&draft===2&&!prompt.includes('别光盯发射总数'))return '别光盯发射总数，对比第十六局的两稿。【对比 0 1 16 10 14 1】'
    if(kind==='teacher'&&lane==='Astra'&&round===3&&trial&&!prompt.includes('老师来出题'))return '老师来出题，原装和换装都去峡谷练一对。【加练 0,1 赤砂峡谷 intercept 1】'
    if(kind==='student'&&extra&&draft===1&&!prompt.includes('看完四十八局'))return '我想先看完四十八局，找一局最别扭的。【目录 0】'
    if(kind==='student'&&extra&&draft===2&&!prompt.includes('我也想看第47局'))return '我也想看第47局，看看两稿最早从哪儿分道扬镳。【对比 0 1 47 12 14 0.5】'
    if(kind==='student'&&lane==='Opus'&&round===1&&draft===2&&!prompt.includes('轮到我选考题'))return '轮到我选考题，去峰林看看会不会撞山。【加练 1 天柱峰林 pressure 1】'
    if(kind==='student'&&lane==='Opus'&&round===1&&draft===2&&!prompt.includes('把刚才的第二条倒回来'))return '把刚才的第二条倒回来，我想看自己摆脱时的动作。【回放 加1.2 10 12 0.5】'
    if(kind==='student'&&lane==='Self'&&round===1&&!prompt.includes('我想看首届赢过的那局'))return '我想看首届赢过的那局，自习也有教材。【回放 下1507 80 84 0.5】'
    if(kind==='student'&&lane==='Self'&&round===4&&!prompt.includes('和第一堂交的作业再比一次'))return '和第一堂交的作业再比一次，谁能离山远点？【对比 1.1 0 16 14 17 1】'
  }
  if(scene==='identity')return [name,paint,tag].join('｜')
  if(scene==='forecast')return kind==='teacher'?'我猜这次先手能比刚才多。':'我押这轮能多赢一局。'
  if(scene==='mastersBet')return kind==='teacher'?'我猜她能在天柱峰林先开张。':'我要争取至少赢一回。'
  if(scene==='break'){
    if(kind==='teacher')return lane==='Astra'?'我刚刚想夸她敢试。看了原稿那一栏，我得听听她怎么想。':'我倒想问问自习室，课间铃响了你还在画什么？'
    return {Astra:'我敢不敢试，得看下一堂您舍不舍得把飞萤借给我。',Opus:'回声，你真打算开老师那架？我觉得原来的机翼挺好。',Self:'画航线。还有，谁说一个人没有同桌？我左边坐的是上一稿。'}[lane]
  }
  if(scene==='letter')return lane==='Astra'?'推荐第1稿｜猜原样保留｜我怕她为了省子弹又错过炮线。':'推荐第1稿｜猜独立改稿｜我怕她又在最后一次交会里犹豫。'
  if(scene==='interview'){
    if(kind==='teacher')return lane==='Astra'?'我想知道，她最后试过别的办法，为什么又换回来了？':'我想收回那句“先开张”。赢一局和亲手打下来，还差一段。'
    return {Astra:'老师，我换回来是因为不想再错过一次能开炮的机会。',Opus:'多给十分钟，我想把自己和回声交手的录像倒回去。',Self:'我想把成绩单拿回桌上，跟上一稿再飞一回。'}[lane]
  }
  if(kind==='code'){
    const plan=extra&&draft===2?[['aimErr<0.04','aimErr<0.06']]:work[lane][round-1]
    for(const [from] of plan)need(prompt.includes(from),'脚本起点不符 '+from)
    return JSON.stringify(plan.map(([from,to])=>({from,to})))
  }
  if(kind==='teacher'){
    if(trial){
      if(extra&&draft===2)return '刚才你问，多打就能多中吗？现在有了第一行数字，敢不敢给我第二行？'
      if(extra)return '先把两稿的命中次数并排写下来，再把子弹数写在下面。你还想留哪一版？'
      if(round===3)return '飞下来拿了 '+trial.stats.all.points+' 分。你准备带着这套装备毕业吗？'
      return '看完这次的 '+trial.stats.all.points+' 分，你最想留下哪一点？'
    }
    if(extra&&prompt.includes('真能多打中吗'))return '我也不敢保证。要不要先记发射数，再看命中数？'
    if(round===1)return lane==='Astra'?'先把准星指的地方和你想打的地方分开看。':'别急着躲，先问问你每次放完诱饵是不是还得继续转。'
    if(round===2)return '你在担心那次相撞。换个时机试，回来看看代价。'
    return '我喜欢的飞机你未必喜欢。试完再挑，原来的别丢。'
  }
  if(prompt.includes('先读自己的源码'))return topics[lane][round-1]
  if(prompt.includes('先聊聊，再决定')){
    const x=trial.stats.all
    if(extra)return '老师，这版打了 '+x.gun.shots+' 发，命中 '+x.gun.hits+' 发。'+(draft===2?'让我再试一次。':'我好像知道刚才那个问题的答案了。')
    return '这稿打了 '+x.win+' 场胜仗。我想看看少拿分的局。'
  }
  if(extra&&draft===1&&!prompt.includes('真能多打中吗'))return '可是开火次数多，就真能多打中吗？【聊】'
  if(extra&&draft===2)return '再放宽点，让我试一版大胆的。【试飞1】'
  if(draft===1){
    if(lane==='Self'||round===4)return topics[lane][round-1]+'【试飞0】'
    return (round===3?lane==='Astra'?'借一架飞萤，再试试流光。':'保留机体，试试流光配新挂载。':
      round===2?'我先把迎头让路的时机提前试试。':extra?'我先把要求准星也亮的那道门拿掉。':'我先试试晚一点才猛拐。')+'【试飞0】'
  }
  if(round===4&&lane==='Astra')return '试过了，还是带着老师离开前那一稿上场。【收工0】'
  return (extra?'这次不贪了，回到第一稿。':'这回我想留着自己的新写法。')+'【收工1】'
}
