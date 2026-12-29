import {need} from '../duet/files.mjs'

// The shared conversation contains public material only.
export const cases=[
  '首届下半场1507，豆包对季军 Sonnet。83.883秒，豆包以满机况击毁对手。谈谈你最想留住什么？',
  '首届下半场626，豆包对Astra。机况均按豆包在前。13.017秒豆包2702米发青隼，14.150秒对手发碎云，双方先后放干扰弹，16.750秒豆包先受伤。18.217秒豆包762米发雨燕，18.533秒炮击后84比92，19.117秒雨燕命中时15比68，19.250秒豆包被击毁。',
  '首届下半场1708，豆包对Opus。58.367秒豆包右翼被命中，58.933秒豆包青隼命中后76比66领先，60秒相距261米时28比66，60.5秒相距66米时25比58，60.633秒两机相撞，0比9。'
].join('\n')
export const selectionMinutes=5
export const lessons=[
  {title:'打开自己的老程序',minutes:30,topic:'从旧程序和一次满机况获胜和两场败仗里找最想折腾的地方。先把自己原来怎么飞讲给对方听，挑最想问的事聊。先用原来的飞机和武器。'},
  {title:'再来一把',minutes:30,topic:'把上节课最意外的一幕拿出来聊。想不通就反问，想翻案就去飞。继续用原装备。'},
  {title:'机库开放',minutes:40,topic:'可以自由换飞机、主炮和挂载，也可以坚持原装。亲自试试哪套最顺手。'},
  {title:'终场独立改稿',minutes:20,topic:'老师离场。保留上节课结束时的装备，自己拿主意。'}
]
export const goals='三个豆包从第一届同一份交卷出发，分别跟 Astra、Opus 和独立自学。第二堂后原装期中会公开分数，第三堂可换装，最后独立交卷。两班徒弟直接交手192局，三位学生各打其余七人336局争全场第一，再各打原版两位师父共384局。七人赛两位徒弟的积分评最佳教练，擂台和师父首胜单列。'
export const handbook='游戏每秒判断10次。inRange 看当前目标是否可见、在炮程内且接近准星，不预判未来位置。pointer 是相对地平线的方向偏差。incomingTime 是预计接近时间。发出开火或干扰弹请求和实际生效可能有差别。'
export const classRules='像在机库并肩看回放一样聊。数字、参数、字段名、具体建议、不同意见和玩笑都可以。别背流程，不必强行争吵或每句话都问问题。课堂只谈做法，不贴源代码。老师不能代写或替学生交卷。'
export const submission='私下交作业。你是唯一程序作者，直接修改随附的完整源码，想调一行或重写一段都行。只交一个 JSON 数组，每项有 from 和 to 两个字符串，from 是当前文件里仅出现一次的原文，to 是你写的替换内容，按顺序替换。也可以直接交带原始文件头的完整 .pilot.js 文件。保留身份、版本和入口 pilot(view)，不要贴解释。'
export const kitContract='本课可改文件头里的 jet、gun、pack、first。机型 falcon 隼影、wisp 飞萤、volt 逐电、orca 苍鲸、raven 逆翎。主炮 classic、stream、heavy、laser。挂载占八格，M 青隼、S 雨燕、L 长空、N 碎云、DD 叠羽、RR 岩鹰、PP 双岚、F 诱饵舱、B 加力舱。首选导弹 standard、swift、horizon、nova、twin、comet 要和挂载匹配。'

// Block pasted code and copied source, not ordinary coaching language or
// discussion of a threshold. No model gets to moderate another model's files.
export function screen(raw,sources=[]){
  if(typeof raw!=='string'||!raw.trim())return '空发言'
  const text=raw.normalize('NFKC').replace(/[\p{Cf}]/gu,'')
  if(/[\x60~]{3}|=>|(?:function\s+\w+|if|for|while|switch)\s*\(|\b(?:const|var|let)\s+\w+\s*=|\breturn\s+[\w{]+[;}]|(?:[a-z_$]\w*\.)+[a-z_$]\w*\s*=(?!=)|["'](?:from|to)["']\s*:|@aerial-pilot|(?:^|\n)\s*(?:import|export)\s+[\w{]/i.test(text))return '请口头解释，代码留在学生编辑器'
  const joined=text.replace(/\s/g,'')
  for(const file of sources){
    const compact=file.normalize('NFKC').replace(/\s/g,'')
    for(let i=0;i+32<=joined.length;i+=1)if(compact.includes(joined.slice(i,i+32)))return '请用自己的话描述源码'
  }
  return ''
}

export function instruction(raw){
  const text=String(raw??'').trim()
  const marker=text.match(/[【\[]\s*(聊|试飞|收工)\s*(\d*)\s*[】\]]\s*$/)
  return {text:marker?text.slice(0,marker.index).trim():text,
    action:marker?.[1]??'聊',index:marker?.[2]?Number(marker[2]):null}
}

export async function relay({role,task,ask,sources,history,log,decode}){
  for(let turn=1;turn<=2;turn++){
    const raw=await ask(turn)
    const msg=decode?decode(raw):role==='学生'?instruction(raw):{text:raw.trim()}
    const reason=screen(msg.text,sources)
    if(reason){log({role,task,turn,reason});continue}
    history.push({role,task,text:msg.text})
    log({role,task,turn,text:msg.text})
    return msg
  }
  return null
}

// Student answers are text only. Apply literal replacements locally.
// Only the existing competition interpreter may execute the result.
export function edit(base,raw){
  let answer=raw.trim().replace(/^\x60{3}(?:javascript|js|json)?\s*/i,'').replace(/\s*\x60{3}$/,'').replaceAll('\r\n','\n')
  let file=base
  if(answer.startsWith('/*'))file=answer+'\n'
  else{
    let edits
    try{edits=JSON.parse(answer)}catch{throw Error('请交合法的替换数组，或直接交整份程序')}
    need(Array.isArray(edits)&&edits.length,'还没提交修改')
    for(const pair of edits){
      need(typeof pair?.from==='string'&&pair.from.trim()&&typeof pair.to==='string','每项需要 from 和 to 两段文字')
      const from=pair.from.replaceAll('\r\n','\n')
      need(file.includes(from)&&file.indexOf(from)===file.lastIndexOf(from),'找不到唯一的原文，请多保留几字上下文')
      file=file.replace(from,()=>pair.to.replaceAll('\r\n','\n'))
      need(file.length<=32768,'超过比赛文件长度')
    }
  }
  need(file.length<=32768&&file.trim()!==base.trim(),'作业没有变化或超过比赛文件长度')
  return file
}
