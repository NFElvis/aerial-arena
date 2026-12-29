// No provider code, CLI detection, network fetches or student files.
export function double(job){
  const answers={
    forecast:'我猜这次先手能比刚才多。',
    mastersBet:'我猜她能在天柱峰林先开张。',
    break:'我倒想问问自习室，课间铃响了你还在画什么？',
    letter:'推荐第1稿｜猜独立改稿｜我怕她又在最后一次交会里犹豫。',
    interview:'我想收回那句“先开张”。赢一局和亲手打下来，还差一段。'
  }
  if(job.scene!=='teach')return answers[job.scene]
  const p=job.prompt??''
  if(p.includes('点播单')){
    if(job.round===1&&job.points==null&&!p.includes('看最后一次迎头'))return '看最后一次迎头，先量一下剩多少距离。【回放 下1708 58.9 60.7 0.1】'
    if(job.round===1&&job.points==null&&p.includes('60.633'))return '60.633 秒就撞上了。你放了诱饵以后，多久才把机头转回来？'
    if(job.round===2&&job.points!=null&&!p.includes('我要查同一局'))return '我要查同一局两次避让的结果。【对比 0 1 47 10 14 1】'
    if(job.round===3&&job.points!=null&&!p.includes('给新炮一个考题'))return '给新炮一个考题，去群岛打拦截，正反各一回。【加练 1 云岬群岛 intercept 1】'
  }
  if(job.points!=null)return job.round===3?'飞下来拿了 '+job.points+' 分。你准备带着这套装备毕业吗？':'看完这次的 '+job.points+' 分，你最想留下哪一点？'
  return ['别急着躲，先问问你每次放完诱饵是不是还得继续转。','你在担心那次相撞。换个时机试，回来看看代价。','我喜欢的飞机你未必喜欢。试完再挑，原来的别丢。'][job.round-1]
}
