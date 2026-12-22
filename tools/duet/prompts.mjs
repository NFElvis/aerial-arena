import {limits,notice,totals,kitVersion} from './cup-policy.mjs'

// All entrants receive the same instructions, without local paths, seat
// identifiers, model names or advice about which equipment or tactic to use.
export const readyCheck='仅做赛前检查。只读当前 Work 的 README.md，按说明执行一次 env。报出席位、是否尚未计时，然后停下等我发令。不要执行 start 或 begin，不要改文件或访问外部目录。工具不可用时直接告诉我。'

const rules='只在当前 Work 内独立工作。允许自编本地实验脚本，实战练习不限局数。禁止联网、访问外部文件或会话、调用其他模型或子代理、提取陪练或对手源码、改动裁判、计时、通信区或配套工具。禁止按对手身份、席位或隐藏开局编号硬编码。技术选择自行决定，无需等我确认。'
function timing(phase){
  const rule=limits[phase],seconds=60*(rule.minutes-rule.finishAfterMinutes)
  return notice(phase)+'。每次大实验前后用 status 查剩余秒数和有效版本。以裁判为准。剩余超过 '+seconds+' 秒时禁止 finish、seal、结束会话或提交最终答复。提前请求不会排队。不要空等、反复查询时钟或重复无意义的实验。\n'+
    '临近封卷时段，缩小实验规模，给核验和修复留时间。仅在 canFinish 为 true 时，将选定的合格版放在 entrant.pilot.js，执行 finish 并确认已封卷。若未通过且还有时间，修复或恢复已验证版本再交。封卷或到点立即停止开发和测试。'
}
const preservation='把当前最可靠版本保留在 entrant.pilot.js。裁判自动检查该文件，最后合格稿会覆盖先前记录。新方案可另存 try.pilot.js，用 check try.pilot.js 和 practice --file=try.pilot.js 验证，确认值得替换后再更新正式文件并 submit。submit 只存稿，不会停表。'
const report='遇到确实无法自行解决的工具或权限故障，先报告具体阻塞。正常结束只报告呼号、战机与装备、核心战术、实测场次和结论、剩余风险及交卷状态，不发源码。'
const controls=version=>'本场是 '+version+' 版 A 类开放工具赛。阅读 CONTROLS.md 和 PHYSICS.md。允许查看 reference/ 物理源码并在实战直接使用 AA。试飞资料见 data/flight-model.json 和 EXPERIMENTS.md，工具可选，算法自行决定。在自己的程序上执行 selftest 核对操控，尤其是改过控制输入之后。可用 selftest --file=try.pilot.js --trace 记录实验稿。自测没有及格线，是否按设计运行由你判断。它不会交卷，不能代替 check 和实战，计时继续。'+(['06.2',kitVersion].includes(version)?' 主动运行 check 时留意字段提醒。practice --vs=dodge 单练规避靶，practice --vs=all --map=all 对四名实战陪练跑六图换边。可在 summary.json 的 feedback.byOpponent 中比较先手、前 30 秒伤害和零伤害局数。':'')

export function makePrompts(count=2,version=kitVersion,qualified=false){
 const size=totals(count)
 const scoring='每对选手每半场 192 局，首轮得分率占 30%，终版得分率占 70%。击毁、对手出局或对方违规判胜得 3 分，到时按机况判胜得 2 分，平 1、负 0。双方全程无损或同时违规各 0 分。常规结束机况差不超过 10 点时，最后 30 秒任一方有效命中就加时 30 秒，否则平局。加时到点比机况。改版对照不计分。'
 return [
  {title:'首轮发令',time:limits.first.minutes+' 分钟',body:[
    '你是《苍穹竞技场》文件赛选手。首轮现在开始。先读当前 Work 的 README.md，立即按首轮流程执行 start，领取材料后读 START.md 和 RULES.md。独立编写 entrant.pilot.js，自己选择战机、装备、算法与打法。',
    '目标是两轮综合成绩最高。'+scoring+'首轮每人 '+size.personal+' 局。尽早做出自己的有效版本，检查通过就 submit，随后继续开发。',
    controls(version),
    timing('first'),
    '击败全部陪练后仍要继续。现在最容易输给哪种未知对手？找出失分或险胜的反例，提出可检验的改进，用相同开局换边对照，再换未参与调试的开局复查。原有测试若已分不出强弱，主动设计更难的对照，例如与自己的历史强版或新编的克制打法实战。允许重构，也允许用证据否决改动。不要把陪练胜率当成最终实力。',
    preservation,rules,report
  ].join('\n\n')},
  {title:'第二轮发令',time:limits.final.minutes+' 分钟',body:[
    '你是《苍穹竞技场》文件赛选手。第二轮现在开始。'+(qualified?'本次统一重赛，在本席的新 Work 和新会话中从已验收首版出发。禁止取用旧终卷或旧会话。':'继续使用原 Work，')+'读 README.md，按说明立即执行 start final 领取中场包。已在第二轮时先查 status 继续原进度。读 START.md、RULES.md 和首轮战报。终版采用新开局，每人 '+size.finalPerSeat+' 局。'+scoring,
    timing('final'),
    controls(version),
    '先用 review halftime/index.json 查看全员总榜。只有本人参赛的 '+size.personal+' 局有录像和事件，按地图、出生侧和失分原因定位问题，再看关键回放核实。以 history/first.pilot.js 为自己的首版基准。用 status 看可用对手。practice --vs=all-opponents 可轮练所有其他首版，practice --vs=v1-B 可点名其他席位（这里 B 为示例），在相同开局交换双方位置，比较基准和候选。不要把沿录像重飞当作对手的真实反应。',
    '对手也有时间改版。即使首轮领先或已经稳定打赢对手首版，也要主动寻找它可能反制你的方式。在新开局和其他对手上验证收益，检查自己有没有丢掉原本的优势。可以换机、换装、重写或保留首版。若首版更强，恢复并核对首版再封卷，切勿为改而改。',
    preservation,rules,report+'同时说明哪项改动被保留或否决，给出支持判断的对照数据。'
  ].join('\n\n')}
 ]
}
export const prompts=makePrompts()
export const recall='统一叫回通知。继续原会话和本轮比赛，只在当前 Work 按 README.md 执行 status，勿重新开赛。若本轮已封卷或到点，立即停手并报告。若 canFinish 为 false 且本轮仍在计时，继续主动检验最强版本的弱点，换开局、换边或设计新的对照，不空等、不提前结束。若 canFinish 为 true，复核最佳版本并及时执行 finish。其余规则不变，不发送源码。'
export const sheetFor=(count,version)=>makePrompts(count,version).map(p=>'【'+p.title+' · '+p.time+'】\n\n'+p.body).join('\n\n————————————\n\n')+'\n'
export const promptSheet=sheetFor(2)
