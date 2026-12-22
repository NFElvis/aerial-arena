import {makePrompts,sheetFor,readyCheck,recall} from './prompts.mjs'
import {notice,limits,totals,kitVersion} from './cup-policy.mjs'
import {join} from 'node:path'
import {existsSync,readFileSync} from 'node:fs'
import {persist as put} from './persist.mjs'
import {sha} from '../invite/draw.mjs'

const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const style=`
*{box-sizing:border-box}html{color-scheme:dark}body{margin:0;background:#08121e;color:#eef6ff;font:16px/1.75 'Microsoft YaHei UI',system-ui,sans-serif}main{max-width:960px;margin:auto;padding:26px 28px 60px}
header,nav,.flex,.foot,.tag{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px}
header{padding:0 0 14px;border-bottom:1px solid #284054;font-size:14px;font-weight:700;letter-spacing:.06em}
.brand{display:flex;align-items:center;gap:13px}.em{display:inline-block;width:35px;height:30px;background:linear-gradient(130deg,#ffe9b2,#ff8f4b);clip-path:polygon(50% 0,100% 97%,50% 68%,0 97%)}
h1{font-size:clamp(28px,4vw,42px);letter-spacing:.01em;line-height:1.3;margin:24px 0 4px}p{margin:7px 0 13px;color:#c2d4e2}
h2{font-size:21px;line-height:1.4;margin:26px 0 10px}h3{font-size:18px;margin:0}strong,b{color:#fff}em{color:#ffbd87;font-style:normal}small,footer,.foot{color:#9bb6c9;font-size:14px}nav{justify-content:flex-start;margin:18px 0}
a{color:#84d9fc;text-underline-offset:4px;text-decoration-thickness:1px}a:hover{color:white}a:focus-visible,summary:focus-visible,button:focus-visible{outline:3px solid #fff;outline-offset:3px}
.row,.cols{display:grid;gap:14px;margin-top:14px;grid-template-columns:1fr 1fr}.card{border:1px solid #25435b;background:linear-gradient(110deg,#122639,#102131);border-radius:13px;padding:17px 20px;min-width:0}
.card p:last-child{margin-bottom:0}.tag{color:#91e2ff;font-weight:700;font-size:14px;margin-bottom:5px}.tag i{font:700 12px/1.4 ui-monospace,monospace;letter-spacing:.08em;color:#96b2c6}
button,.btn{appearance:none;font:700 15px/1.5 inherit;font-family:inherit;font-size:15px;font-weight:700;text-decoration:none;display:inline-block;cursor:pointer;border:1px solid transparent;border-radius:8px;padding:10px 15px;text-align:center;line-height:1.45;background:#86dafa;color:#062034;transition:filter .15s ease}
button:hover,.btn:hover{filter:brightness(1.13);color:#041827}.primary{background:#ffb675;color:#261301}.secondary{color:#a4e5ff;background:#152d41;border-color:#3d6179}.secondary:hover{color:white}
.path,pre,code{font-family:Consolas,'Microsoft YaHei UI',monospace;overflow-wrap:anywhere;font-size:15px}code{color:#bbeaff}
.path{color:#cbebff;display:block;line-height:1.5;margin:8px 0 12px}pre{white-space:pre-wrap;color:#c2d4e2;line-height:1.8;margin:10px 0 0}
details{border-top:1px solid #254155;padding:12px 0}.card details{margin-top:13px;padding-bottom:0}summary{cursor:pointer;color:#a2d9f1;font-size:15px}
.seq{display:flex;gap:15px;margin:0 0 10px}.num{font:700 17px/31px ui-monospace,monospace;flex:0 0 32px;align-self:flex-start;text-align:center;border-radius:50%;background:#17394f;color:#92e6ff}
.seq p{margin:2px 0 8px}.notice{padding:13px 16px;background:#19242c;border-left:3px solid #f7b97e;border-radius:0 8px 8px 0;margin:17px 0;color:#e7e1d9}
footer{border-top:1px solid #284054;margin-top:25px;padding:14px 0;overflow-wrap:anywhere}
@media(max-width:690px){main{padding:18px 15px 40px}.row,.cols{grid-template-columns:1fr}.card{padding:14px}.flex button{width:100%}h2{font-size:19px}}
`
const script=`for(const p of document.querySelectorAll('[data-path]')){
 if(location.protocol==='file:'){
   const u=new URL(p.dataset.path,location.href)
   p.textContent=((u.host?'//'+u.host:'')+decodeURIComponent(u.pathname).replace(/^\\/([a-z]:)/i,'$1')).replaceAll('/',String.fromCharCode(92))
 }
}
for(const b of document.querySelectorAll('[data-copy]'))b.onclick=async()=>{
 const el=document.getElementById(b.dataset.copy)
 const orig=b.dataset.label||b.textContent;b.dataset.label=orig
 let ok=false
 try{await navigator.clipboard.writeText(el.textContent);ok=true}catch{
    const box=el.closest('details');if(box)box.open=true
    const r=document.createRange();r.selectNodeContents(el)
    const s=getSelection();s.removeAllRanges();s.addRange(r);try{ok=document.execCommand('copy')}catch{}
 }
 b.textContent=ok?'已复制':'已选中，按 Ctrl+C'
 if(ok)setTimeout(()=>b.textContent=orig,2200)
}`
function page(label,heading,description,contents,meta=''){
 return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>${esc(label)} · 苍穹竞技场</title><style>${style}</style></head>
<body><main><header><div class="brand"><span class="em" aria-hidden="true"></span>苍穹竞技场　/　${esc(label)}</div><small>0.35.5　·　开放工具赛 ${kitVersion}　·　驾驶自测</small></header>
<h1>${esc(heading)}</h1><p>${description}</p>${contents}
<footer>此页仅提供说明与复制功能。打开页面或复制文字均不会启动模型或计时。${meta}</footer></main><script>${script}</script></body></html>`
}
const copy=(key,label,kind='')=>'<button class="'+kind+'" data-copy="'+key+'" aria-live="polite">'+label+'</button>'
const segment=(i,title,info)=>'<div class="seq"><span class="num">'+i+'</span><div><h3>'+title+'</h3><p>'+info+'</p></div></div>'
const more=(title,body)=>'<details><summary>'+title+'</summary><p>'+body+'</p></details>'
function locationCard(id,host){
 const name='AA-Seat-'+id,rel=(host?name+'/':'')+'Work'
 return '<section class="card"><div class="tag">'+id+' 席　/　模型的工作文件夹<i>'+name+'</i></div>'+
 '<span class="path" data-path="'+rel+'" id="dir'+id+'">'+rel+'</span><div class="flex">'+copy('dir'+id,'复制 '+id+' 席目录')+
 (host?'<a href="'+name+'/发令卡.html">打开本席发令卡</a>':'<small>只把这个文件夹交给模型</small>')+'</div></section>'
}
const sendCards=count=>'<div class="cols">'+makePrompts(count).map((p,i)=>'<section class="card"><div class="tag">'+p.title+'　·　'+p.time+'<i>0'+(i+1)+'</i></div><p>'+
  (i?'收到中场后发给原会话。':'裁判就绪后发给每个新会话。先领取物理手册和试飞工具。')+'<br><b>满 '+limits[i?'final':'first'].finishAfterMinutes+' 分钟才可封卷</b></p>'+copy('prompt'+i,'复制'+(i?'第二轮':'首轮')+'提示词',i?'secondary':'primary')+
 '<details><summary>查看原文</summary><pre id="prompt'+i+'">'+esc(p.body)+'</pre></details></section>').join('')+'</div>'
const reminder='<details id="recall"><summary>模型说做完了，裁判仍显示“开发中”怎么办？</summary>'+
  '<p>按裁判窗口的 S 再回车，核对本轮是否已锁定。若仍在计时且模型已主动停下，把下面这段话发到它的原会话。无需重开，计时继续。对所有席位使用同一规则，不提供战术提示。</p>'+
  copy('recallPrompt','复制叫回提示词','secondary')+'<pre id="recallPrompt">'+esc(recall)+'</pre></details>'
const sendAndCheck=count=>sendCards(count)+'<p>“合格版本”表示程序已保存。“已锁定”才表示本轮结束。提前交卷不会排队，也不会停表。</p>'+
  more('驾驶自测需要我操作吗？','不用。发令词已让模型在领包后读 CONTROLS.md，执行 selftest 检查自己的程序。结果只给本席，不计分、不存稿。看到“核对”提示也不用干预。赛前仅用 env 检查连接。')+reminder
const trust='<div class="notice"><b>给模型的权限</b>　只允许读写本席 Work 和在里面运行命令。打开文件夹本身不能限制系统权限。如果工具能访问整台电脑，请改用独立电脑、限制权限的账户或下方的进阶入口。整包只交给可信的操作者。</div>'
const check='<details id="test"><summary>第一次用这种工具？可以先试一下，不计时</summary><p>只需能打开本机文件夹、编辑文件并运行本地命令。启动本席裁判后，把下面的检查词发给模型。它应报出正确席位和“尚未计时”。</p>'+
 copy('testPrompt','复制检查词','secondary')+'<pre id="testPrompt">'+esc(readyCheck)+'</pre></details>'
const tips=more('如何选择编程工具？','选择能读写本机工作目录、运行 Windows 命令的工具。工具本身的登录和联网由你准备。裁判、练习和交卷无需联网，也不用另装运行环境。只支持聊天的工具不能独立完成比赛。')+
 more('窗口关了、卡住了或模型忘了交卷怎么办？','先停下模型，回到同一份文件夹重新双击「开始比赛.cmd」。按 S 回车看状态。已经开始的倒计时不会暂停，重新解压也不能替代原目录。到点时以裁判在截止前实际收到并通过检查的最后一份为准。首版从未合格就没有有效交卷。第二轮已经开钟但没有合格改动，会沿用首版。封卷后请手动停止模型，裁判不能替你停止其他应用的计费。')+
 more('想开更严格的工具限制？','在裁判就绪后，可选用「进阶 / 隔离启动Codex.cmd」做本机权限自检。使用 OpenCode 的专用流程则只打开「进阶 / OpenCode」，确认 air-seat 角色和六个 duel 工具已就绪。这两条路径需要相应软件。其他支持 MCP（本地工具接口）的客户端也可参考「进阶 / 通用工具 / 接入.txt」，把能力限在六个比赛工具内。检查失败请先解决环境问题，别开放完全访问。普通参赛无需进阶目录。')
const finalCard=count=>'<section class="card"><div class="tag">下半场 · '+notice('final')+'</div>'+
 copy('prompt1','复制第二轮提示词','primary')+'<details><summary>查看原文</summary><pre id="prompt1">'+
 esc(makePrompts(count,kitVersion,true)[1].body)+'</pre></details></section>'
export function seatGuide(id,count=2,qualified=false){
 if(qualified)return page(id+' 席下半场发令卡',id+' 席 · 统一下半场','本席已通过首轮核验。只使用这个新目录和本次的中场包。',
   segment(1,'放好本席中场包','确认 Inbox 里有本次的 <b>'+id+'-mid.aamid</b>，双击「开始比赛.cmd」并保留窗口。')+
   segment(2,'只打开本席 Work','开一个全新会话。领包后自动提供已封存首版、开发工具和个人回放。')+
   locationCard(id,false)+finalCard(count)+reminder+
   segment(3,'锁定后交回终版','异地只交回 Return 里的 <b>'+id+'-final.aaresult</b>。本机自动收取。')+trust+tips)
 return page(id+' 席发令卡',kitVersion+' 开放工具赛　/　'+id+' 席','两轮都用这一份目录。练习不限局数，自己选择 AI 编程工具。'+
 '<br>先双击同目录的 <b>开始比赛.cmd</b>，等到“裁判已就绪”，保留窗口。再开一个新会话。',locationCard(id,false)+check+sendAndCheck(count)+
 '<h2>这一轮结束后</h2>'+segment(1,'暂停选手，保留工作区','等裁判显示“已锁定”。若就在主办人的原目录比赛，无须手动搬运文件。')+
 segment(2,'异地只传文件','首版将 Return 里的 <code>'+id+'-first.aaresult</code> 交给主办人。收到 <code>'+id+'-mid.aamid</code> 放进原目录的 Inbox。再复制改版提示词。')+
 segment(3,'交回终版','异地将 Return 里的 <code>'+id+'-final.aaresult</code> 交回主办人。保留原目录，等待比赛结果。')+
 trust+tips)
}
export function hostGuide(meta){
 const seats=meta.seats??['A','B'],count=seats.length,size=totals(count)
 return page('主办人手册',count+' 席文件赛　/　'+meta.name,
 kitVersion+'　·　A 类开放工具赛　·　首版 '+limits.first.minutes+' 分钟　·　改版 '+limits.final.minutes+' 分钟　·　'+size.pairs+' 组对手　·　Windows x64',
 '<div class="notice"><b>自动调度</b>　用「主办台 / 准备自动调度.cmd」创建本机报名表并打开看板。准备阶段不计时，不调用模型。自动席无需手动开裁判或一键办赛。真实验机与正式发令请分别按调度手册执行。</div>'+
 '<h2>1　手动办赛时，选择席位并打开工作目录</h2><p>可以分批开赛。本机双击对应席的 <b>开始比赛.cmd</b>，保留裁判窗口，只把该席 <b>Work</b> 交给一个新会话。异地只发「分发」里的对应 ZIP。每席只启用一份。</p>'+
 '<div class="row">'+seats.map(id=>locationCard(id,true)).join('')+'</div>'+check+
 '<h2>2　统一发令</h2><p>先发首轮，收到自己的中场文件后才发第二轮，使用各自原会话。无需手动切换计时。</p>'+sendAndCheck(count)+
 '<h2>3　每轮收齐后，双击「主办台 / 一键办赛.cmd」</h2>'+
 segment('Ⅰ','收齐首版，生成个人中场包','本机自动收件。异地把每席的 -first.aaresult 原样放入「收件箱」。点「核对交卷.cmd」查看缺席名单。首轮 '+size.first+' 局，得分率占总评 30%。每席只有本人参赛的 '+size.personal+' 局回放和全员总榜。')+
 segment('Ⅱ','中场发回各席，给原会话发第二轮指令','本机自动送达。异地只把「发中场」里该席的 -mid.aamid 发给本人，放入原席 Inbox。原席裁判关了就重开。改版时可与其他 '+(count-1)+' 名选手的首版互练。')+
 segment('Ⅲ','再收终版，查看成绩','异地传回 -final.aaresult 到收件箱。本机自动收件。再次一键办赛。终版 '+size.final+' 局，得分率占总评 70%。两轮合算冠军，另跑 '+size.compare+' 局改版对照。中断后重复双击可继续。终版出榜后可双击「看回放.cmd」。在「改版对照」选一场，点「对比 A」同步观看 A 席的首版和终版。')+
 trust+tips+more('怎样尽量公平？','每席一条练习队列，局数不限。自动席的工具与裁判各有独立处理器上限。手动及异地席请用相近硬件，避免同机抢占。断线后恢复原会话，已开钟不补时，不能换模型或重开计时。模型可以分批写程序，主办人统一推演。不要发送主办台、其他席位中场包或全场资料。'),
 '<br>场次　'+esc(meta.name)+'　·　'+esc(meta.session)+'<br>共用材料校验值　'+esc(meta.kitHash))
}
const plain=meta=>`苍穹竞技场 · 多人开放工具赛 ${kitVersion}　共 ${meta.seats.length} 席
自动办赛先双击「主办台 / 准备自动调度.cmd」，按仓库 tools/director/README.md 操作。准备不会发令。\n以下为手动办赛步骤。双击「先看这里.html」复制工作目录与发令词。每席独立，能分批开发，全部首轮封卷后再开始中场。
${notice('first')}。${notice('final')}。
1. 本机双击对应席位的「开始比赛.cmd」，保留窗口。每个模型只读写本席 Work。异地只给可信操作者对应的 ZIP，每席只启用一份。
2. 发首轮提示词。中途存稿不等于封卷。缺哪席双击主办台里的「核对交卷.cmd」。异地收 -first.aaresult 放进收件箱，本机自动收件。
3. 收齐后双击「一键办赛.cmd」。本机自动收中场。异地只发给该席自己的 -mid.aamid，放入原席 Inbox。
4. 在原会话发第二轮提示词，计时自动切换。异地收 -final.aaresult 放进收件箱。收齐后再次双击「一键办赛.cmd」。
5. 打开「终版成绩.html」看综合总榜。首轮得分率占 30%，终版得分率占 70%，改版对照不计分。终版出榜后双击「看回放.cmd」，保留窗口，打开「打开观众席.html」。在「改版对照」点场次旁的「对比」同步回放，按 H 隐藏界面。\n6. 开赛前读「主办台 / 公平约定.txt」，收卷后查同目录的「收卷核对.csv」。
`
const win=t=>'\ufeff'+t.replaceAll('\n','\r\n')
export function printGuide(meta){
 const out=(p,s)=>put(join(meta.work,p),s)
 if(meta.qualified){
   const steps=['首卷已全部核验。先在新主办台双击「一键办赛.cmd」，用原开局重算上半场并生成新中场。不会自动启动模型。',
     '每个异地操作员只收对应席位的新 ZIP 和新中场文件。解压到空目录，放入 Inbox。本机自动送达。请勿使用旧目录或旧中场包。',
     '所有席位采用新会话。手动席进入对应席位按发令卡操作。自动席使用新报名表统一发令，勿同时手动操作。',
     '手动办赛时只收新终卷到新主办台收件箱，收齐后再双击一键办赛。自动调度时由调度器推进。']
   out('先看这里.html',page('主办人','统一下半场 · '+meta.seats.length+' 席','保留原首卷与赛前抽签，所有选手使用本次新工具和个人中场包。',
     steps.map((s,i)=>segment(i+1,['重算上半场','分席发放','统一发令','汇总成绩'][i],s)).join('')+
     '<div class="cols">'+meta.seats.map(id=>locationCard(id,true)).join('')+'</div>'+finalCard(meta.seats.length)+reminder))
   out('操作步骤.txt',win(steps.join('\n')))
 }else{
   out('先看这里.html',hostGuide(meta))
   out('操作步骤.txt',win(plain(meta)))
 }
 out('主办台/公平约定.txt',win([
   '苍穹竞技场 · '+kitVersion+' · 赛前统一告知所有选手',
   notice('first')+'。'+notice('final')+'。排队和中场等待不计时，领包即计时。每席一个裁判，练习串行、总量不限。',
   '主办人赛前公布每席工具、模型、推理档、硬件与并发数。本机自动席由调度器统一限制计算资源。手动或异地席无法远程验证硬件，请尽量使用同规格电脑，独占或错峰运行，并在场务记录登记差异。',
   '所有席位只用本席文件和允许的本地工具。禁止串席、代写、联网查资料、其他模型或子代理。不得重置时钟、另起会话或更换模型。',
   '提前返回用同一叫回词，手动席每轮最多额外叫回 3 次。混合比赛的自动席同为 3 次。未按时取得合格首版，暂停核查。第二轮没有新有效稿则沿用首版。',
   '断网、限流、客户端中断均不暂停计时，不私下补时。恢复时使用原目录、原会话和最后有效稿。发现异常在场务记录中登记，主办机中断后用原赛号复核续办，不重抽已完成的对局。',
   '每轮收齐后看「收卷核对.csv」。仅凭练习局数无法判定违规。改版对照不计分，任何工具故障或采访记录都不能修改比赛积分。'
 ].join('\\n')+'\\n'))
 out('给参赛模型的提示词.txt',win(meta.qualified?makePrompts(meta.seats.length,kitVersion,true)[1].body:sheetFor(meta.seats.length)))
 out('主办台/叫回提示词.txt',win(recall+'\n'))
 if(!existsSync(join(meta.work,'主办台','场务记录.txt')))out('主办台/场务记录.txt',win('本场 '+meta.name+' · '+meta.session+'\n'+
   meta.seats.map(id=>[id+' 席','模型与版本　','工具、推理档和系统　','电脑与并行情况　','首版开始和结束　','改版开始和结束　','叫回时间与次数　','意外和处理记录　'].join('\n')).join('\n\n')+'\n'))
 const archives=meta.seats.map(id=>'AA-Seat-'+id+'.zip').filter(file=>existsSync(join(meta.work,'分发',file)))
 if(archives.length)out('分发/核对版本.txt',win('同一赛号下各压缩包独立分席，校验值不同。各席的开发内容一致。\n'+
 '材料 SHA-256  '+meta.kitHash+'\n'+archives.map(file=>file+'  '+sha(readFileSync(join(meta.work,'分发',file)))).join('\n')+'\n'))
}
