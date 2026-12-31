import {since} from './rules.ts'
import type {Raid} from './types.ts'
declare const R8_EDITION:boolean
declare const R7_EDITION:boolean
declare const R5_EDITION:boolean
declare const R6_EDITION:boolean

// The mission log belongs to the arena broadcast. Only the debrief changes
// with the outcome, never the flight result or the controller's input.
const logbook=`<div class="archive">
<div class="code">苍穹杯　／　无人机决赛　　赛前十分钟</div>
<h2>最后一课</h2>
<p>周衡退役整一年，今天第一次穿回飞行服。右边口袋有张折了四折的纸，去年的退役令。名单上一共十二人，他排最后。</p>
<p>七年前，第一代无人机跟着他学飞。每次落地，他都得向录音机报姓名，再把刚才的动作讲一遍。后来程序学会了互相对练。有人把录音开头那两秒剪掉了。</p>
<p>第七课剪得更多。一次交会，僚机小梁没跟上，周衡掉头打掉了咬住小梁的追兵。那半圈在训练库里只剩三个字。<b>离群值。</b></p>
<p>最后一支有人机中队解散那晚，机务林岚没交机库钥匙。旧座舱、封存的翼盒、两台报废发动机，一群没了工牌的人花了一年，拼出这架「余烬」。</p>
<p>看台第一排坐着签退役令的人。周衡要当着他们的面，把接替他那支中队的无人机一架架打下来。</p>
<blockquote>林岚把记录仪塞进座舱。“这回，开头两秒归我保管。”</blockquote>
<p>接管参赛无人机，或让你的程序参战。150 秒内拦住折锋。</p>
</div>`
const interceptCard=`<div class="archive">
<div class="code">云岬群岛　／　作战简报</div>
<h2>迎战余烬</h2>
<p>150 秒内击落这名王牌，己方至少一架战机生还。</p>
<p><b>高速交会</b>　他会迎面开炮。错开航线，留足转弯速度。</p>
<p><b>近距缠斗</b>　他展开机翼后能急转反咬。别冲到他前面。</p>
<p><b>迎头截击</b>　他拉开距离还会掉头。电磁炮锁线后马上横切，趁他散热时反击。</p>
<p><b>空爆预警</b>　爆点固定，3 秒后起爆。鼠标向一侧移，平飞也可以按住 S 拉起。等提示变绿，保持航向通过。</p>
</div>`
const lessonCard=`<div class="archive">
<div class="code">苍穹杯决赛　／　空域遭到侵入</div>
<h2>最后一课</h2>
<p>第一代无人机用余烬的飞行记录学会了空战。最后一支有人机中队解散后，他再也没上过天。</p>
<p>今天，这名退役教官驾驶一架改装截击机闯进了决赛。他只提了一个要求。</p>
<blockquote>把你们最好的程序派上来。</blockquote>
<p><b>限时 150 秒</b>　击落余烬，至少一架友机生还。保留加力，他会突然减速，让追兵冲到前面。</p>
<p><b>迎头交锋</b>　等贯星锁线再横切，避过弹道后转回，瞄准散热中的机身和发动机。飞得太近时让僚机接替。</p>
<p><b>断层空爆</b>　预警后有 3 秒。平飞按住 S 拉起或向一侧横切，提示变绿后保持航向。</p>
</div>`
const reversalCard=`<div class="archive">
<div class="code">苍穹杯决赛　／　云岬群岛</div>
<h2>最后一课</h2>
<p>退役前，余烬给每一架无人机上过同一堂课。今天他驾驶一架有人机闯进决赛，要求所有程序一同起飞。</p>
<p><b>限时 240 秒</b>　击落余烬，至少一架友机生还。整备时每个机位都能自定义八格挂载。</p>
<p><b>咬尾</b>　机头突然拉起时，别跟着冲过头。减速错开航线或召僚机接替。看到机背弹射，立即横切，配合诱饵避开越肩霜刃。</p>
<p><b>断层</b>　爆点会封住一侧航线，预警后固定。看橙圈和倒计时，避开密集的一侧，变绿后先稳住航线。</p>
<p><b>贯星</b>　等炮口锁线再侧切，趁散热时攻击机身或发动机。</p>
</div>`
declare const R9_EDITION:boolean
declare const R10_EDITION:boolean
const guardCard=reversalCard.replace('<p><b>咬尾</b>', '<p><b>转段</b>　交会至少 18 秒。缠斗满 30 秒且余烬机况降到 40% 才会提前转段。满 42 秒后，他也会抓反咬或对头机会截击。僚机被击落不会触发转段。</p><p><b>星弦</b>　持续照射同一部位，升温后伤害更高。贯星开炮后散热口敞开，可以直击发动机。</p><p><b>咬尾</b>')
const coopCard=guardCard.replace('<p><b>限时 240 秒</b>', '<p><b>AI 僚机工坊（R10）</b>　整备席位旁点击「初训 / AI」即可在网页内直接粘贴或导入你让 AI 编写的僚机脚本，与浏览器外命令行裁判逐帧同构。支持友机双向电台通信、数据链共享视野与子系统目标锁定。</p><p><b>物理与协同战术（M2）</b>　余烬面对单轴追尾可主动反咬并快速翻滚撤离散热窗口；双机拉出 60°–155° 交叉火力可物理锁死眼镜蛇反咬、绕开定向热诱饵及盲区预警；拆毁要害部件会触发气动失稳，蓄力期协同集火可强断大招并敞开散热口。</p><p><b>限时 240 秒</b>')
declare const R12_EDITION:boolean
const returnCard=`<div class="archive returnCard">
<div class="code">XF-01　／　云岬群岛　　回锋</div>
<h2>最后一课</h2>
<p>第一代无人机跟着余烬的飞行记录学会了空战。今天，这位退役教官亲自驾驶改装截击机，闯进了苍穹杯决赛。</p>
<blockquote>“今天换你来教我。你会怎么接下一招？”</blockquote>
<p>带一到三架飞机出击。240 秒内击落余烬，至少一架生还。机库下方有七段试炼，每一段都可以从动作起手接管，暂停能重练。</p>
<h3>Ⅰ　高速交会</h3>
<p><b>斜掠突进</b>　喷口亮起后，他会向侧前方加速。别让两架飞机同时交掉第一轮挂弹。尽量把第二架留在他要飞去的地方。</p>
<h3>Ⅱ　近距缠斗</h3>
<p><b>矢量回锋</b>　看他的机头和翼尖白烟。烟迹还在向前，炮口可能已经转了回来。橙弧指向机炮来向，预转后改变飞行方向。看到青色回正提示，抢占他出口的一侧。回正时仍能开火。</p>
<p><b>眼镜蛇和越肩霜刃</b>　靠近太快会冲到他前面。收油错开，留出横向距离。越肩弹先出舱再折返，等它转向你再投诱饵。</p>
<p><b>赤潮和断层</b>　看到开舱就横切，分两拨时别急着转回。空爆看橙色危险区，向空隙飞。</p>
<h3>Ⅲ　余烬燃尽</h3>
<p><b>贯星</b>　追瞄时留住速度，出现“已锁线”就偏离原航迹。机翼接近平放、机头不陡时可按住 S 拉起。开炮后散热板会打开，趁机打机身和发动机。</p>
<p><b>拆件</b>　雷达损毁会阻止新的赤潮和霜刃，拆掉喷口能废掉突进和回锋。受损的尾舵会影响短扫。第三幕右上角的心率是剧情演出，过载来自本局飞行数据。</p></div>`
export const archiveCard=typeof R12_EDITION!=='undefined'&&R12_EDITION?returnCard:typeof R10_EDITION!=='undefined'&&R10_EDITION?coopCard:typeof R9_EDITION!=='undefined'&&R9_EDITION?guardCard:typeof R8_EDITION!=='undefined'&&R8_EDITION?reversalCard:typeof R7_EDITION!=='undefined'&&R7_EDITION?lessonCard:typeof R6_EDITION!=='undefined'&&R6_EDITION?interceptCard:
  typeof R5_EDITION!=='undefined'&&R5_EDITION?logbook:`<div class="archive">
<div class="code">苍穹杯　／　公开赛中断　　档案 001</div>
<h2>最后一课</h2>
<p>七年前，试飞员周衡把自己飞过的每条航线交给苍穹计划。第一代无人战斗机还不会拉起时，他每天带着一台记录仪升空，落地后再逐帧圈出它们会犯错的地方。</p>
<p>后来，程序开始互相对练。一次救回僚机的反咬动作，被新训练库标成了「离群值」。审核人问，谁会冒这个险？周衡在备注里写下了自己的名字。</p>
<p>去年，最后一批有人机中队集体退役。教官的名字从教材上消失了。老机务林岚、两名试飞员和一群被裁撤的工人，把封存的翼盒、两台报废发动机和一副旧座舱重新接在一起，给它取名「余烬」。</p>
<p>今天，苍穹杯第一次全球直播无人机决赛。周衡闯入赛场，点名挑战每一份参赛程序。批准退役令的人坐在看台第一排。</p>
<blockquote>“你们拿我的手教会它们飞。今天我就在这块大屏幕上，把它们一架架打下来。”　—— 折锋</blockquote>
<p>你可以接管一架参赛无人机，也可以交给自己写的程序。150 秒内拦住折锋。记住，他见过你们学的每一个动作。</p>
</div>`
export function closing(s:Raid){
  if(!s.p[0].relic)return ''
  if(since(s.config.rules,10)){
    const size=s.p.length-1,alive=s.p.slice(1).filter(p=>p.life>0).length
    const flanks=s.events.filter(e=>e.type==='flank').length
    const mods=s.events.filter(e=>e.type==='module'&&e.target===0).length
    let own=0,cover=0,unknown=0,locked=0
    for(const e of s.events){
      if(e.type==='warning'&&(e.weapon==='lance'||e.weapon==='salvo'))locked=e.target
      if(e.type==='burst'&&e.weapon==='interrupt'){
        if(!locked)unknown++
        else if(e.actor===locked)own++
        else cover++
        locked=0
      }
    }
    const text=s.winner==='team'?('余烬已被击落。'+(size===1?'单机挑战成功。':
      alive===size?(size===2?'双机协同完成，全员返航。':'三机编队全员返航。'):'编队完成拦截，'+alive+' 架生还。')):
      s.winner==='draw'?'双方同时出局。':alive?'余烬脱离拦截空域。':'编队全灭，余烬仍在空中。'
    const tally='<p class="small">侧翼压制 '+flanks+' 次 · 拆毁部件 '+mods+' 处 · 打断蓄力 '+(own+cover+unknown)+
      ' 次'+(own+cover?'（自身 '+own+' · 掩护 '+cover+'）':'')+'</p>'
    return '<div class="archive"><p>'+text+'</p>'+tally+'</div>'
  }
  if(since(s.config.rules,6)){
    const line=s.winner==='team'?'余烬已被击落。空域安全。':
      s.winner==='draw'?'双方同时坠毁。':
      s.p.slice(1).some(p=>p.life)?'余烬脱离了拦截。':'余烬仍在空中。'
    return '<div class="archive"><p>'+line+'</p></div>'
  }
  if(s.config.rules==='R5'){
    const first='林岚把录音倒回开头。扬声器里，塔台问机上人数。'
    const outcome=s.winner==='team'?'训练库收到一份新的第七课。小梁照着老规矩，把获胜程序的名字念进录音机。林岚按住了暂停键。“前头给我留两秒。”':
      s.winner==='draw'?'两条航迹同时中断。林岚又呼叫了一次折锋。只有机库里那段录音能回答她的问题。':
      s.p.some((p,i)=>i&&p.life)?'拦截窗口关闭。机库门开了一条缝。林岚打开引导灯，小梁举着两根旧指挥棒，站回一年前的位置。':
      '最后一架参赛机失去信号。裁判在冠军栏里输入「折锋」。林岚拿起话筒。“再听一遍，他报了姓名。”'
    return '<div class="archive"><p>'+outcome+'</p><blockquote>'+first+'“一人。周衡。”</blockquote></div>'
  }
  const line=s.winner==='team'?'机务林岚收到一段返传录像。系统把最后那次交会标成了「离群值」。这一回，参赛程序保留了它。署名栏里是周衡和他的机组。':
    s.winner==='draw'?'两条航迹同时中断。会场的屏幕还亮着，林岚把十二名退役飞行员的名字一个个敲了上去。':
    s.p.some((p,i)=>i&&p.life)?'拦截超时。余烬退出赛区，直播切回看台。签署退役令的那排座位已经空了。':
    '最后一架参赛机失去信号。周衡绕过看台，压低左翼。屏幕上第一次打出了操纵者的名字。林岚关掉话筒，听见了掌声。'
  return '<div class="archive"><p>'+line+'</p></div>'
}

// Describe the recorded loss only. A missile in flight can outlive a
// target switch or a warning, so avoid attributing it to a guessed tactic.
export function reviewLoss(s:Raid,events:readonly import('./types.ts').RaidEvent[],focus=1){
  if(!s.p[0].drive||s.network)return
  const losses=events.filter(e=>e.target>0&&(e.type==='kill'||e.type==='crash'))
  const event=losses.find(e=>e.target===focus)??losses[0]
  if(!event)return
  const common:Record<string,[string,string]>={
    talon:['鹞击短扫','留意橙弧。对方预转后再变向，别在一条直线上和他换火。'],
    frost:['霜刃','先横切来袭方向，看到近距告警再放诱饵。'],
    salvo:['赤潮','开舱就拉开角度，第二拨点火之前别急着转回。'],
    lance:['贯星','等瞄点固定再拉离，别沿原来的航线继续对冲。'],
    fence:['断层空爆','预警圈变橙就转向空隙，看到变绿再稳住。'],
    classic:['猎隼机炮','尽量让对手从机翼侧面掠过，别长时间留在他的机头前。'],
    standard:['青隼','转向来弹侧面，接近时配合诱饵。']
  }
  const [cause,hint]=event.type==='crash'?(event.detail==='触地'?
    ['触地','高速俯冲要多留一段拉起距离。低空先把机翼滚平。']:['相撞','接近太快时向一侧错开，飞过再回头。']):
    event.actor?['友机误击','避免穿过友机与目标之间的火线。']:
    common[event.weapon??'']??['遭到击落','先看清最后一次交会的来向。']
  return {seat:event.target,tick:event.tick,cause,hint}
}