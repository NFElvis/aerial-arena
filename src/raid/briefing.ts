import type {Raid} from './types.ts'

// The mission log belongs to the arena broadcast. Only the debrief changes
// with the outcome, never the flight result or the controller's input.
export const archiveCard=`<div class="archive">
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
  const line=s.winner==='team'?'机务林岚收到一段返传录像。系统把最后那次交会标成了「离群值」。这一回，参赛程序保留了它。署名栏里是周衡和他的机组。':
    s.winner==='draw'?'两条航迹同时中断。会场的屏幕还亮着，林岚把十二名退役飞行员的名字一个个敲了上去。':
    s.p.some((p,i)=>i&&p.life)?'拦截超时。余烬退出赛区，直播切回看台。签署退役令的那排座位已经空了。':
    '最后一架参赛机失去信号。周衡绕过看台，压低左翼。屏幕上第一次打出了操纵者的名字。林岚关掉话筒，听见了掌声。'
  return '<div class="archive"><p>'+line+'</p></div>'
}
