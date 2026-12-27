# 苍穹竞技场 · 实测与验收清单

## 0.35.5 · 第一届苍穹杯挑战

- 运行 `node cups/01/verify.mjs` 核对公开归档。运行 `node --test tests/skyCup.test.mjs` 复核版本选择、独立计分、执行环境和归档打包。
- 在默认离线版逐一启动 10 席的两个版本。核对初始装备、150 秒赛钟、参赛程序及前 6 次动作。用同一网页执行器让每个版本在六张地图各飞一局，共 120 局均完成结算。这组检查只验证运行。
- 在 Edge 的桌面和手机尺寸视口检查列表、换图、整备、13 套涂装、暂停和重开。结算后返回原半场，切换半场再刷新，核实个人分榜和普通王牌进度分开。手机尺寸是模拟视口，未覆盖实体手机或手柄。
- 构建选项见[分发说明](PUBLIC-SITE.md#cup01)。核对精简网页不嵌入首届飞行程序，启用后名单和两轮装备对应公开清单。

## 0.35.5 · 06.5 近分加时

1. Windows x64 和 Node.js 24.22.2。类型检查、999 项自动测试通过。覆盖红蓝任一方或双方命中、刚好第 120 秒不计、150 秒最后一步先结算、10 点及 11 点的分界、加时最多一次、停火平局各 1 分、双方全程无损各 0 分和同时违规各负。
2. 复跑历史试验中 29 局末段单方命中且差距至多 10 点的开局，150 秒时机况均与原记录吻合，全部进入加时，其中 2 局提前结束。此样本专为核查争议分支挑选，不能推算全赛加时率。
3. 在独立目录运行 `tests/duet/cup-smoke.mjs` 和 `tests/director/rehearse.mjs`，覆盖三席个人录像与复核、四席本机脚本 72 局及重启恢复。Chromium 静音检查「赛果与规则」的 R7 文案和第 9001 步加时判例。十席签发只用 `tests/duet/inspect.mjs` 核对原始档案。不得在真实席位上试跑。


## 0.35.4 · 06.4 文件赛

1. Windows x64、Node.js 24.22.2。类型检查、998 项自动测试和两种网页构建均通过。新裁判复算 29 局近分单方命中试验，机况与原始记录一致，命中方 17 胜、12 平。双边测试覆盖命中后仍差 11 点、刚好 10 点、持平、反超、最后一步出局和加时。
2. 在独立目录执行 `node tests/duet/portable.mjs`、`node tests/duet/cup-smoke.mjs`、`node tests/duet/rehearse.mjs`。验证离线迁移、收卷时段、三席换边与个人中场资料、无改版时的零增益。双席完整排练首轮、终版、对照各 192 局。未调用真实模型。
3. `node tests/director/rehearse.mjs` 使用四个本机脚本，两个并行席，包含停机恢复、8 次叫回、4 次模拟采访和 72 局比赛。Windows 进程限额写入与读回通过。十席只测试排程、材料和数据聚合，不据此断定远程模型吞吐量。
4. 构建网页后，`node tests/browser/paired.mjs .cache/duet/director-演练编号` 只接受上述演练的隔离目录。Chromium 静音验证观众席、同开局同侧、逐帧、拖动、短局定格、切镜头、界面开关及普通大厅。另用 41.65 秒和 63 秒的实战录像，验证 22.5 秒、41.65 秒及更晚位置。未做真实显卡帧率、音质或实体手机验收。

## 0.35.3 · 新文件赛与裁判计分

1. Node.js 24.22.1，类型检查、独立网页构建和 992 项测试通过。核对最后一步击毁、单边命中、双双违规、普通平局、全程无损和打满加时。每对选手每半场 96 个开局，交换座次共 192 局。[综合分测试](../tests/weighted-cup.test.mjs)覆盖上半场改变冠军、同分顺序、并列及不完整数据。
2. 在临时目录运行 `node tests/duet/rehearse.mjs`。双席完整演练首轮 192 局、终版 192 局、对照 192 局。A 席两轮 303 和 336 分，B 席 273 和 240 分，综合分 56.615 和 43.385。对照未进入总榜。使用演练程序，不涉及真实模型排名。
3. `node tests/duet/portable.mjs`、`node tests/duet/cup-smoke.mjs` 和 `node tests/director/rehearse.mjs` 验证迁移、个人中场资料、复核、静态看板和中断恢复。三席和四席使用缩小赛程，四席 72 局仅供演练，没有调用真实选手。八至十六席只验证排程及回放数量。
4. 独立无窗口 Edge 静音复查综合总榜、上下半场分榜、隐藏和显示赛果、390 像素宽的主办人战报。天柱峰林相同开局的三个案例分别为击毁 3 分、打满 150 秒按机况获胜 2 分、100 比 99 停火平局各 1 分。内置峡湾判例在 174.6 秒击毁，计 3 分。打满 180 秒的 2 分判定另有自动测试。

## 0.35.2 · A 类开放工具赛与真人训练

1. 运行 `npm.cmd run check`、`npm.cmd test` 和 `npm.cmd run build`。单独验证版本请用 `node --test tests/frozen.test.mjs`。
2. 先检查[训练和工具对照记录](reports/season-0352.md)。在大厅打开「开始对战」，依次切换三档对手和整备。切回困难时要恢复真实挂载。检查进入王牌后修改地图、返回整备仍选中同一人，退出名册后保留原难度。
3. 运行 `node tests/duet/cup-smoke.mjs`，Windows 可加 `node tests/duet/portable.mjs --timing-only`，只用生成的临时目录。新建包在发令前按[手册](../tools/duet/README.md)运行 inspect。不得用真实席位执行 start 来验收。

<a id="touch-controls"></a>
## 横屏触控和手柄

1. `node --test tests/touch-flight.test.mjs tests/gamepad.test.mjs tests/pad-menu.test.mjs tests/flightUI.test.mjs tests/frozen.test.mjs` 覆盖多指、取消触点、待放和收回、装填计时、斜按、断连和恢复。核对紧凑布局仍能看到受损后的实际可用推力。
2. 先构建标准单文件。可选浏览器检查使用 Playwright，按本机安装位置设置 `PLAYWRIGHT` 模块地址和 `CHROME` 可执行文件路径。运行 `node tests/browser/touch.mjs`，它在独立浏览器中直接读本机成品，模拟横屏、三指操作、暂停转屏、自由飞行、手柄以及观战。运行 `node tests/browser/gamepad.mjs` 另需先启动本机预览。两项均静音。
3. 电脑可用[双岚与多组导弹对战](http://127.0.0.1:4179/?fly=duel&pack=PPDDRRMN&seed=2&silent=1)复查。手机请在可访问的试玩页地址后加 `?fly=duel&pack=PPDDRRMN&seed=2`。确认摇杆偏转时点襟翼仍能转弯。主武器打出几发后点装填，检查读秒、弹量和吊舱联动。触控专家下按住回正再松手，横推应继续滚转。做一次横竖屏往返，观察刘海和系统手势区。实体设备手感和屏幕安全区需单独验证。

<a id="shared-music"></a>
## 本机与公开版配乐

1. 运行 `node --test tests/library.test.mjs tests/public-build.test.mjs tests/frozen.test.mjs`。分别构建两版。核对两组默认曲、完整连播顺序、旧选曲与音量保留、暂停和结算续播、署名与个人歌单隔离。
2. 用独立浏览器打开 [4179 选曲页](http://127.0.0.1:4179/?settings=music&silent=1) 和 [4189 公开预览](http://127.0.0.1:4189/?settings=music&silent=1)。两版大厅各两首，默认《天际线》。战斗各五首，默认《终点》。两组选单均可手选全部七首。换歌后刷新应保留选择，点「恢复默认配乐」应保留两处音量并重开连播。
3. 标准单文件只含七首内置录音。公开版的七个同站点文件应支持分段读取，浏览器不请求本机精选。若本机有私人曲库，核对 4179 与个人离线副本中的额外曲数。个人录音、曲名及清单不得进入标准网页、公开目录或版本库。
4. 用内置示例在独立网页验证观众席回放，检查能定位到指定帧，战斗音乐显示《终点》。不使用进行中的比赛目录或选手交卷。

以下按历史版本归档。退役场景和原命令需在对应版本复现。

<a id="duet04"></a>
## 0.35.1 · 双席选手包 04

1. `node --test tests/duet.test.mjs tests/duet-driving.test.mjs` 核对两轮时限、审批和交接。驾驶自测涵盖五机、八项姿态首指令、三段固定校准、左右横穿 / 后方 / 交会六段无武器试飞、错误动作定位、回执不变和程序隔离。测试中主动远离或不用襟翼不影响参赛资格。
2. `node tests/duet/portable.mjs` 在临时中文目录使用真实打包的 Windows 命令，分别完成 26、48 局。领包前禁止自测。核对中文摘要、机器可读简报、单独文件试飞和逐步记录。 `node tests/duet/rehearse.mjs` 在两个临时席位中同时覆盖命令行和受限接口、全部中场材料、首版互练、自动沿用和 48 + 192 + 192 局逐局复核。不要用真正参赛目录排练。
3. 按[主办人步骤](../tools/duet/README.md)用新编号发包，启用前用 `inspect.mjs` 只读核对本机与外发 ZIP、共用材料、签名、提示词和未开钟状态。打开主办说明和两张发令卡检查路径、两轮复制内容与驾驶自测说明。
4. 2026-12-20 本机实测。公开主分支 0fa23d2 的独立源码副本加通用补充包，用 Windows x64 Node 24.22.2 在无许可证缓存的环境里完成安装、构建、32 项相关测试、生成双席和只读验收。整套项目复跑 964 项通过。首次在系统临时目录并发测试时旧邀请赛替换 event.json 曾出现 EPERM，独立重跑和改用项目临时目录复跑均通过。未更改旧邀请赛文件写入实现。
5. 旧邀请赛另行验证了 2、4、6、8、16 席启动包、共用开局和全量配对计划。此次没有运行 16 席全部比赛，也没有做异地物理机测试。

## 0.35.1 邀请赛 · 校验与观众席

1. 运行 `node --test tests/invite.test.mjs tests/frozen.test.mjs`。核对同阶段共用开局、不同阶段独立、净机况并列、违规双方各负、异常文案不外泄、截止前 1 毫秒交卷和重启恢复。改一项事件或战报时复核应拒绝。仅检查连接不会开钟。
2. 构建后用 `node tests/invite/rehearse.mjs dry01` 跑两个独立目录。四席全量另用新名和 `--full`。真实客户端领取、交卷、重领不覆盖、终版沿用、二次互练应可重复。所有比赛都需有对应的换边局和独立复核。[实测基线](reports/invite-v351.md)
3. 打开观众席，切阶段、地图、席位和场号。点换边应交换同一开局两席。未显示赛果时不应看见榜单、曲线和胜者。显示后检查武器、机况曲线、伤害与受损部位。拖至最后伤害，点「提前 2 秒看回放」，进度应是事件步减 120，早于开局按 0。
4. 浏览器验收用 `silent=1`，普通游玩入口保留声音设置。进入回放，暂停后改当前战机涂装，确认回到原帧。在换边局切回该机，核对同机同涂装。两次检查后恢复原厂。复查大厅无赛事标记，普通试赛和锦标赛保留各自的返回路径。
5. `node tools/invite.mjs film dry01 first 1 0` 在本机生成离线网页。检查单场内嵌录像与原匿名文件逐字节相同，不含席位密钥。浏览器测试可用仅返回该文件的本机静态入口。此次未在资源管理器实测双击离线文件，未用实体手机、扬声器或真实参赛模型。

## 0.35.1 冻结版 · 炮门与涂装

1. 运行 `node --test tests/frozen.test.mjs tests/paint.test.mjs tests/primary.test.mjs`。原比赛内核指纹保持不变，旧版 288 场本机排练的记录重放、胜者和机况全部一致，校准 0 次。未将私人记录加入仓库。
2. 看[五机正面、侧面和试射](media/v351-stance.webp)及[开闭对照](media/v351-hatches.webp)。机库和未开火状态不能有外置凸包，关门接缝与机身共享原材质。对照隼影左肩、逐电与苍鲸右翼根、飞萤左下进气道、逆翎右下进气道。特写里手动开关炮门，试射时应自动控制。舵面满偏、残骸回拨、四种武器与挂架的判定分开检查。
3. 在整备里试原厂与四款新涂装，模板导出与导入、透明图、损坏文件、超大图片、移除、保存和取消。测试用图片只在本地。比赛时两席同款同机也必须是两架独立的战机。
4. 导入新身份的固定整备程序，给它加整张机身涂装，换双方、开锦标赛、在报名处切回预设，回到裁判试赛看第二局。比较程序原文件及登记签名。另测无文件头的脚本，确认不影响真人装备。
5. 桌面和 667 × 320 横屏检查赛事中心、固定程序涂装和逆翎星弦特写。实机截图来自游戏模型，专用检查场景使用固定光照。浏览器横屏模拟不能替代真实触摸设备。

## 0.35.1 内埋炮位与霓湾新城

- 在[隼影特写](http://127.0.0.1:4179/?silent=1&hangar=jets&jet=falcon&pose=weapon&gun=stream)切换星弦和雷鸣，试射中途按机腹，确认特效立即消失。返回整备仍为流光。对照[五机炮门](media/v351-hatches.webp)和[首段曳光](media/v351-stance.webp)。照片来自游戏模型与特效的固定机位检查，使用检查场景照明。
- 从右前方近水平观察[隼影](http://127.0.0.1:4179/?silent=1&hangar=jets&jet=falcon)，对照[翼根修正](media/v351-wing-root.webp)。前缘的深色包边要在翼根外收住，挂架贴在固定翼下，弹翼和导轨错开。机库检查静态细节，飞行中用简化版。
- 运行 `node --test tests/primary.test.mjs tests/contact.test.mjs tests/broadcast.test.mjs`，覆盖五机四炮、前翼满偏、双岚联射、首段插帧和残骸回拨。若改出弹规则，要另测代表战和破招片段。隔离试改五个判定起点时，170 项中 19 项结果改变，本轮保留原判定。
- [选图](http://127.0.0.1:4179/?silent=1&hangar=maps&map=city)和[转播](http://127.0.0.1:4179/?silent=1&watch=cast&frame=1007)均显示「霓湾新城」。六个名字各四字。地图编号 `city`、双局影片编号、航线与裁判版本不变。

## 0.35.1 隼影与名册

[新旧对照与复跑命令](reports/falcon-v351.md) · [509 行分组统计](reports/falcon-v351.csv) · [第 21 号提案与旅者实测](reports/voyager-pr21.md)

- Node.js 24.22.2。类型检查、894 项测试、单文件构建、12 局正式试赛及录像复核通过，复核修正 0 次。五机三档高度共 1,959 个采样点，固定速度校验通过 45 / 45。每个机型和高度从候选中选出一个可持续盘旋的点，共 15 个。
- [王牌挑战](http://127.0.0.1:4179/?silent=1&hangar=aces&pilot=gull)常驻分组应显示八人、进度 0 / 8 或本机实际战绩。列表、普通观战换人和锦标赛都不含退役身份。锦标赛初选界鸥、孤针、剪霞、烛尾。检查了 1280 × 720 和 667 × 375 的横屏布局。小尺寸是浏览器视窗模拟，未用实体手机。
- [界鸥代表战](http://127.0.0.1:4179/?silent=1&watch=aces&pilot=gull&film=1)从赤砂第 18 秒看反打。看完切到[孤针破招](http://127.0.0.1:4179/?silent=1&watch=aces&pilot=needle&drill=1)，第 68 秒红方逆翎机况 38%，动力舱耐久 0%，应急推力 30%。按 T 可以接管。测试中，在 1280 × 720 视窗用 0.2 秒向左 265、向下 295 像素，来弹剩约半秒时放一次诱饵。原击坠时刻仍有 38% 机况。后续岩鹰仍会威胁这架动力受损的逆翎。
- [隼影自由飞行](http://127.0.0.1:4179/?silent=1&fly=free&map=coast&physics=realistic&jet=falcon)里实测向右小幅拖动、按 S 拉起再向左反打，飞行仪表保持可见。[输入来源回归](../tests/pointer-source.test.mjs)逐步验证鼠标预测、相对指向、两者交接。[逐弹复查](../tests/shot-review.test.mjs)覆盖跨距离段、吊舱、落空、终局飞行中和观察者不改变裁判结果。
- [竞技名册](http://127.0.0.1:4179/?silent=1&hangar=aces&pilot=voyager)只列旅者。实测切到常驻，选烛尾，切到竞技再切回，仍选中烛尾。独立端口从头打开真人挑战并完整结算一次，旅者记录为 0 胜 1 负，常驻进度仍为 0 / 8，界鸥成绩未变。自动测试另测取胜、重复结算、接管及旧记录隔离。
- [代表战倒扣](http://127.0.0.1:4179/?silent=1&watch=aces&pilot=voyager&film=1&frame=1044)看白色机腹、深色翼下与浅色活动舵面。[接管练习](http://127.0.0.1:4179/?silent=1&watch=aces&pilot=voyager&drill=1)应停在 00:14，剪霞驾驶逆翎，长空在飞。实测从旅者档案进入[霓湾新城两局](http://127.0.0.1:4179/?silent=1&watch=cast&pilot=voyager)，「下一局」交换蓝红后组分为 0 比 3，「返回竞技王牌」回到原人。给玩家回放去掉 `silent=1`。
- [赛事中心](http://127.0.0.1:4179/?silent=1&hangar=match)红方换成旅者后，核对固定逐电、流光和首选长空。锦标赛点击「全选常驻」为 8 人 28 组 56 局，单点竞技选手后为 9 人 36 组 72 局。另用 `ace:voyager` 对 `ace:wick` 跑六图 12 局，11 比 1，目录复核无校正。霓湾新城表演赛两份原始文件均用两席程序重跑核对，分别在 1,362 步和 2,142 步结束。

### 五机机尾与旅者涂装

以 `8c3984a` 为对照，调整只影响画面。类型检查、897 项测试及单文件构建通过。五机的机身末端与喷口分别贴合，喷管长度独立于宽高。飞萤的机尾接缝总宽从 2.110 收至 1.826 个模型单位，减少约 13.5%。五机机长、翼展和模拟碰撞范围不变。裁判规则指纹仍为 `fb94b5f40d17caba9764236a73bee0553c5f101b895412d0d21477e2f805ba21`。

- 从[飞萤机库](http://127.0.0.1:4179/?silent=1&hangar=jets&jet=wisp&pose=rear)切换俯视、机腹和机尾。侧后方检查外圈和机身连接，正后方检查喷焰是否居中。复测包含五机同一操纵序列下的追尾加力、单侧损伤、舵面偏转和远景切换。
- 旅者用白色中腹及进气道外壳，保留检修盖、散热口和尾段热痕。对照 #21 的 `90291e2`，检查深色下翼面上的斜纹、徽章和浅色舵面上的两道黄条。满挂时外侧吊舱会遮挡部分黄条。核对时按选手名取得两版各自的涂装编号，旧提案的选手顺序不同。
- `node --test tests/proportions.test.mjs tests/surfaces.test.mjs tests/livery.test.mjs` 检查实际金属环与机身末端的投影、飞萤各截面收窄趋势、黄条跨铰链处的材质及贴图坐标。浏览器另看[代表战第 1,044 步](http://127.0.0.1:4179/?silent=1&watch=aces&pilot=voyager&film=1&frame=1044)。

以下章节是历史版本在当时构建中的验收记录。旧的对手名单、版本号和固定帧须配合对应版本使用。

## 0.35.0 横屏驾驶与转播画面

基于 `848ba55`。类型检查、全部 881 项自动测试和单文件构建通过。本机 4179 端口返回的页面与 `dist/index.html` 逐字节相同。真人操控和转播画面变更不参与裁判计算。已核对规则指纹仍为 `8a290f2f42ef5f133b6d59f713d35840bf8cdf1a43d3fd054653f5724b82dd9c`。浏览器测试使用独立端口和静音入口。发给玩家的回放去掉 `silent=1`。

### 手机和电脑操控

- **版本标识**　[大厅](http://127.0.0.1:4179/?silent=1)的品牌旁显示游戏版本和打包时的版本标识。已测 1280 × 720、844 × 390、568 × 320 和 480 × 318。横屏触控模拟下不挤占「操作指南」和「设置」。[专项测试](../tests/web-version.test.mjs)覆盖干净提交、本地改动和无 Git 构建。提交后重新打包核对短提交号。

- **开局**　[对战准备](http://127.0.0.1:4179/?silent=1&hangar=difficulty)的默认挂载在 568 × 320、740 × 310、844 × 390 与 1280 × 720 下没有水平或垂直溢出，名称与数量一起换行。点「进入对战」，将油门推到 80%，横拖至看见机侧，回正后仍为 80%、航向 022°。航向取决于抽到的开局，复测时比较操作前后即可。

- **转屏**　在浏览器启用触控模拟后刷新。竖屏 390 × 844 打开[真人对战](http://127.0.0.1:4179/?silent=1&fly=duel&seed=2&map=coast)只出现转向提示。请求全屏后系统拒绝方向锁定，游戏退出这次临时全屏，仍保留提示。横过来才开局。按住偏转的摇杆转竖，横回来停在暂停菜单，点「继续飞行」时摇杆回中。无触控的电脑窗口纵向缩窄仍可用。
- **预设与加速**　在[隼影自由飞行](http://127.0.0.1:4179/?silent=1&fly=free)的 844 × 390 画面将滑杆从 50% 推到 100%，再收至 24%。按住「加速」时看到实际油门升到 85% 的过程，预设始终是 24%。松手、转屏、继续后仍为 24%。拖动画面能看到机侧，航向保持 000°，松手后镜头回正。另查 568 × 320 和 740 × 310 小屏。
- **独立触点**　[控件测试](../tests/touch-flight.test.mjs)将同一杆量喂给两架相同状态的隼影，只有一架环视越过正后方。64 个模拟步后两份状态完全相同。另测三触点并用、取消、失去捕获、暂停清空和加速期间修改预设。[方向测试](../tests/landscape.test.mjs)模拟原生锁定成功、拒绝、无接口和重新进入页面。没有使用实体手机，系统锁定成功、刘海避让、手指触感和手机性能仍待真机验收。
- **键位**　电脑端短点射后剩 83 发，B 不装填，R 出现装填倒计时。设置的「战斗与视角」显示 R 装填、T 观察、C 环视，已无自动追敌。旧默认 B 迁移到 R，旧自定义键位不强占，新键位可再改回 B。机库的 R 环绕展示和手柄 B 发射导弹保留。

### 转播与导弹

- **标记**　用独立四人锦标赛的界鸥对孤针局核对。旧版 1280 × 720 和 2560 × 1260 窗口里，菱形中心比投影点偏低约 6.4 和 12.7 像素。修正后两轴偏差均小于 0.02 像素。第 1055 至 1070 步，青隼距目标约 335、241、148、54 米，标记逐渐淡至不可见，倒带可复现。玩家瞄准框不变。
- **导弹效果**　在[云岬群岛的同一开局](http://127.0.0.1:4179/?silent=1&watch=aces&pilot=needle&rival=echo&seed=2&map=coast&director=1&frame=854)看叠羽离架。[第 905 步](http://127.0.0.1:4179/?silent=1&watch=aces&pilot=needle&rival=echo&seed=2&map=coast&director=1&frame=905)可分辨两条尾迹，[第 1023 步](http://127.0.0.1:4179/?silent=1&watch=aces&pilot=needle&rival=echo&seed=2&map=coast&director=1&frame=1023)近看岩鹰弹体与喷口。[叠羽远景](media/v350-missile-twin.jpg) · [岩鹰近景](media/v350-missile-comet.jpg) · [六类现役挂载检查](../tests/missile-exhaust.test.mjs)。核对正面无大光球、侧后可见弹翼、双弹分别点火和熄火。接触时才爆燃，倒带时尾焰和命中位置可复现。
- **转播时间**　竖屏直达[霓湾新城第 1008 步](http://127.0.0.1:4179/?silent=1&watch=cast&frame=1008)，横过来显示烛尾 89% 对回声 88%。再转一轮仍停在第 1008 步。播放时竖起手机会冻结，横过来继续，无跳帧追赶。慢放标签跟随比分牌下沿，字幕避开换成两行的回放按钮。

## 0.35.0 九人换座复测

[九人战绩、六图对阵和复测步骤](reports/aces-v350.md) · [432 行汇总](reports/aces-v350.csv)。上一批 3,456 局加上新开局 3,456 局。新样本四条航线等量，程序违规 0 次。从上一批抽取 92 局按原程序复飞，胜负、结束步和机况全部一致。任何复核局都不重复计分。

## 0.35.0 锦标赛与导播合入复查

[第 20 号提案](https://github.com/NFElvis/aerial-arena/pull/20)和地形交战、击毁终场合并后，类型检查、862 项测试和单文件构建通过。引擎 `0.35.0`、规则 `arena-1v1-r3`，比赛指纹仍为 `8a290f2f42ef5f133b6d59f713d35840bf8cdf1a43d3fd054653f5724b82dd9c`。浏览器实测使用独立端口和静音模式，未验收中文系统语音和外放听感。

- **霓湾新城连播**　原 0.34.0 开局在新规则下两场都于第 927 步结束。比较 240 个开局，选用 `164a317a71b27154f5de2d4f50ffc089`。两场均由当前裁判实飞并复核，换座不换开局。该样本只用于导播演示，不用于推断胜率。
- **镜头与解说**　[第 1007 步](http://127.0.0.1:4179/?silent=1&watch=cast&frame=1007)按 → 到第 1008 步，烛尾 89% 对回声 88%，字幕才报机炮反超。首局第 2030 步打中动力舱。局后关键回放暂停按 K，预览和画面中诱饵、机身、建筑位置相同。进入次局后组分 0 对 3，末局第 2822 步击毁后尾段分离。颁奖按两场累计 6 对 0。中途检查暂停菜单进入「战斗音乐」再回到同一场。
- **加时**　[峡湾判例](http://127.0.0.1:4179/?silent=1&watch=ruling&director=1&frame=8999)此时机况 25% 对 24%，向前一步才出现加时 30 秒的提示，退回一步恢复常规时间。第 10477 步驰笺在加时内击毁对手。加时耗尽按机况判定另有[单元测试](../tests/commentary.test.mjs)。
- **锦标赛**　[四人默认阵容](http://127.0.0.1:4179/?silent=1&hangar=cup)实飞 6 组 12 局。10 局后暂停、重新加载、续赛，已有分数和完成局数保留。两位 12 分且同胜场、均无违规的选手按净机况分先后。单局回放收藏第 300 步，重开仍是第 300 步并保持精编。每次抽签的对阵和胜负会改变。
- **其余入口**　检查机库外景、赤砂峡谷第 4 条航线与侧视图。赛事中心默认两位王牌完成 R3 换座后，回到自由观战按 T 接管蓝方。群岛 1 号局的终场拍照仍可返回断翼同帧。下方 0.34.0 表演赛参数仅作历史记录。

## 0.35.0 终场镜头复查

游戏内相机原图　[断翼与剩余挂载](media/v350-finale-wing.jpg) · [机身断裂](media/v350-finale-tail.jpg) · [导弹爆燃](media/v350-finale-burst.jpg)

在 [玩家入口](PLAYING.md#回看最后一击)看完整片段。后台检查加 `silent=1`。终场链接使用 `watch=duel&ending=1`，其中 `shot=start` 停在开头，`contact` 停在命中，`flare` 看爆燃，`tear` 看断件，`debris` 看余波。断件停点只适用于实际有延迟结构分离的片段。

| 对局 | 要看什么 |
| --- | --- |
| [群岛 0](http://127.0.0.1:4179/?silent=1&watch=duel&ending=1&map=coast&seed=0&shot=tear) | 近距机炮。先看追击者打中，再看机身起火与尾段分离。来回拖动，未用挂载随机翼走，命中前无余火。 |
| [群岛 1](http://127.0.0.1:4179/?silent=1&watch=duel&ending=1&map=coast&seed=1&shot=burst) | 左翼断开，机身和翼片各自带火。相机图标、K、H、C 和返回原进度。 |
| [峰林 2](http://127.0.0.1:4179/?silent=1&watch=duel&ending=1&map=pillars&seed=2&shot=flare) | 导弹直击，四部分沿不同轨迹解体。看后段镜头随残骸下移和胜方飞越。 |
| [峡谷 6](http://127.0.0.1:4179/?silent=1&watch=duel&ending=1&map=canyon&seed=6&shot=flare) 和 [环礁 35](http://127.0.0.1:4179/?silent=1&watch=duel&ending=1&map=caldera&seed=35&shot=flare) | 大仰角时按实际机鼻留空，避免字幕条盖住。 |
| [峡湾 16](http://127.0.0.1:4179/?silent=1&watch=duel&ending=1&map=fjord&seed=16&jet=wisp&red_jet=volt&gun=classic&red_gun=classic&pack=DDDDMSNB&red_pack=DDDDMSNB&shot=flare) | 碎云在机外引爆，飞萤飞离爆点后起火，不能给机身添加虚构的直击。 |
| [霓湾新城 37](http://127.0.0.1:4179/?silent=1&watch=duel&ending=1&map=city&seed=37&jet=volt&red_jet=orca&gun=laser&red_gun=laser&pack=DDDDMSNB&red_pack=DDDDMSNB&shot=debris) | 同时击毁，镜头回到双机，结果为平局。无胜方镜头。 |

运行 `node --test tests/kill-fire.test.mjs tests/finale-audio-lifecycle.test.mjs tests/endPortrait.test.mjs tests/tornSkin.test.mjs` 检查时间轴、倒放、灯光、断口、余弹和音效。用 `node tools/voice-audit.mjs --serve` 检查内存混音。性能诊断可在静音链接末尾加 `&bench=1&fixed=1`，只看连续播放中的读数，暂停和拖动会影响统计。

六图默认游隼对夜枭，每图开局 0 到 79。480 场有 463 次武器击毁、16 次到时和 1 次撞地。按原先的演出分流，有 135 次滑坠、16 次折翼、46 次翻滚缺少持续火焰。另用五机混合整备 240 场，199 场由武器结束。两批中共 662 场武器终局按 16∶9、4∶3 和 0.48 宽高比采样。特写段的主要机体和残片中心没有出框，近景相机没有进入地形。几何检查不判断透明火焰是否遮住细节，仍要打开浏览器看。

## 0.35.0 地形交会与五机对照

[本版对照、开局编号和复跑命令](reports/terrain-v350.md) · [机库测试方法](../tools/envelope/README.md) · [裁判说明](COMPETITION.md)

1. 从[地图选择](http://127.0.0.1:4179/?silent=1&hangar=maps&map=canyon)逐条预览。箭头由两端指向对方。换图以后航线从第一组开始，预览不会指定正式开局。赤砂第一条约 560 米可通视，第二条约 410 米被岩柱挡住。查看峰林第三条和环礁第四条的侧视图，分别为 1,340 米和 550 米。侧视按中线采样，实际偏移可能改变结果。用键盘在卡片上确认和取消，核对实际回到原入口。窄屏沿用精简布局。
2. 在[五机实测](http://127.0.0.1:4179/?silent=1&hangar=chart)依次选逐电、飞萤、苍鲸、逆翎，核对三秒增速 139 km/h、低速掉头 6.52 秒、出弯 749 km/h 和反打 0.60 秒的高亮。切回列表时仍有基础四项，导出的图片应与表格相同。运行 `node tools/pointer-run.mjs --full` 和 `node --test tests/approaches.test.mjs`。
3. 在[霓湾新城战报](http://127.0.0.1:4179/?silent=1&watch=duel&map=city&seed=597&blue=hunter&red=ace&report=1)点「地形遮挡」。第 807 步开始回看，927 至 1001 步看不到对手，蓝方锁定进度归零。峡湾的[第 459 步](http://127.0.0.1:4179/?silent=1&watch=duel&map=fjord&seed=585&blue=hunter&red=ace&frame=459&view=pair)则看红方。接管后的片段不应继承分支前的遮挡。云层、超距和开局未发现目标都不算。运行 `node --test tests/terrain-break.test.mjs`。
4. 在[王牌名册](http://127.0.0.1:4179/?silent=1&hangar=aces&pilot=post)逐项检查代表战与破招。看[鹞子对界鸥](http://127.0.0.1:4179/?silent=1&watch=aces&pilot=yaozi&film=1&frame=1020)起播时 8% 对 64%，播放后核对两次雨燕与流光。用[剪霞的破招练习](http://127.0.0.1:4179/?silent=1&watch=aces&pilot=shear&drill=1)检查红方视角、回到起点和按 T 接管。九场都要有真实战果和可改写的原局。运行 `node --test tests/ace-regressions.test.mjs tests/ace-drills.test.mjs`。
5. 在[常规时间最后一步](http://127.0.0.1:4179/?silent=1&watch=ruling&frame=8999&view=pair)按 →，两机 25% 对 24%，第 9000 步加时。运行 `node tools/seat-review.mjs 2 order-a`，完整交换模拟席位后应通过 96 组。用同版选手包、两个席位和六张图生成裁判记录，再从目录复核。不要拿历史引擎的操作当本版成绩。
6. 复查当期终局，同时让 `tests/fixtures/recorded-ending.mjs` 在测试进程用 B1 重放历史终场镜头。存档只含场景状态和最后 39 个决策步，测试完成必须恢复 C1。当前比赛、普通代表战、网页加时均不调用旧档。
7. 旧版归因与新版对照分开看。对照普通观战的同一局号，先在[云岬群岛](http://127.0.0.1:4179/?silent=1&watch=aces&pilot=yaozi&rival=bell&seed=935&map=coast&frame=530&view=pair)确认红方长空先中，再在[天柱峰林](http://127.0.0.1:4179/?silent=1&watch=aces&pilot=yaozi&rival=bell&seed=935&map=pillars&frame=960&view=pair)确认蓝方雨燕先中。霓湾新城 597 号的第 970 步同框视角不显示红方实时标记，按 2 的全局镜头保留两机位置。

以下为历史检查点。普通链接随当前引擎重算，复现当时的时刻和数值须使用对应提交。

## 0.34.0 合入前的转播与机库检查

### 赛事解说与真人暂停复查

类型检查、网页构建和 836 项自动测试通过。加入[解说专项测试](../tests/commentary.test.mjs)和[实战录像对照](../tests/broadcast.test.mjs)。独立无窗口浏览器静音测试，不读取个人歌单。实机自由飞行暂停换曲时保持 00:00，恢复飞行后再暂停为 00:02。

- 霓湾新城双局从登场连播至颁奖，单次约 84 秒（含关键回看、战报与换局）。本次精编每局选四句正赛字幕，换边改变叙述。第一局反超前一帧无反超提示，生效步骤显示反超。回看与战报没有重复显示正赛字幕。
- [加时前 3 秒](http://127.0.0.1:4179/?silent=1&watch=ruling&director=1&at=147)自然播放到第 9000 步才宣布加时。另查第 8999 步、原速和精编、关闭和恢复字幕、手动退出导播、390 × 844 和 844 × 390 布局。当前峡湾精编正赛 16 句。旧版本更换飞行或武器后需按新赛况核对。
- Edge 可列出三个本机中文音色。用模拟发声接口核对网络音色过滤、音量、试听、暂停即停、半句不追读、跳回事件起点可重新播报、刷新默认不发声。未让系统语音实际出声，未做音质、音量平衡和具体音色朗读时长的听感验收。

### 暂停菜单换曲

类型检查、独立网页构建和 831 项自动测试通过。独立无窗口 Edge 静音检查回放中暂停、切歌、调音量、关闭连播、关曲、返回同一比赛时刻、返回大厅和霓湾新城双局转播重开选曲。核对 1440 × 900、390 × 844、844 × 390 布局。播放器测试用模拟音频核对试听回退、原曲续播和新歌从头播，未接入个人歌单或进行外放试听。

### 赛事节目 · 精编与全程

同一份裁判记录分别用[精编](http://127.0.0.1:4179/?silent=1&watch=cast)和[全程](http://127.0.0.1:4179/?silent=1&watch=cast&pace=full)复核。类型检查、独立网页构建、830 项自动测试通过。后台使用独立的无窗口 Edge，静音并隔离个人曲库。手机为横竖屏尺寸模拟，未做实体手机和外放听感验收。

1. 霓湾新城表演赛连续播完两局，检查首发、换边、追弹、来袭、交会、关键回看原局时间、局间战报与颁奖切换。全程按原速播放，精编的局后回看可以跳过。检查 390 × 844 和 844 × 390 两种小窗口。
2. [霜脊峡湾加时赛](http://127.0.0.1:4179/?silent=1&watch=ruling&director=1&at=0)从开场自然播放到机况判定。原比赛长 180 秒。按逐步倍率计算，旧导播正赛约 185.0 秒，新精编约 142.8 秒。实机单次计时约 143.8 秒到终场，含回看和转场约 155.8 秒到战报。第 51 秒与第 105 秒见战术俯瞰，再次交火前恢复跟拍。计时仅适用于该场和本机测试环境。
3. 四人淘汰赛共八局，检查无剧透准备、切换场次、末场战报与冠军归属。回看不触发二次结算，模拟与裁判版本保持 0.34.0。

### 智能导播 · 本机验收

[霓湾新城表演赛](http://127.0.0.1:4179/?silent=1&watch=cast) · [加时判例](http://127.0.0.1:4179/?silent=1&watch=ruling&director=1&at=120) · [镜头专项测试](../tests/broadcast.test.mjs)。独立 Edge 档案，静音，屏蔽个人曲库。最终类型检查、网页构建及 825 项自动测试通过。玩家链接去掉静音参数。

1. 在自然速度下完整连播表演赛两局。验证首轮出场、导弹近距追踪、双机交会、致命接触、残骸、战报、换边和收尾。首局第 1020 步的机炮反超在战报显示为 00:17，首局累计分为蓝 3 红 0。第二局蓝红交换，开场显示蓝 0 红 3。第 1 局第 1063 步附近可看追弹，第 1116 步附近可看交会。实机截图用于核对画面，关键信息另按实际操作记录验证。后续程序或模拟变化可能改变这些时刻。
2. 在锦标赛首次排赛后点「无剧透转播」，准备阶段不展示晋级和比分。测试准备阶段暂停、续赛和完整准备后自动播第一局。验证十二局循环赛列表、单组转播、下一局、手动接管镜头、收藏、再次打开和返回赛程。普通王牌代表战另测 T 接管，裁判录像只读。
3. 从独立比赛文件进入，开关智能导播、拖动进度、按 H 隐藏与恢复。检查手机横竖屏模拟尺寸和交会时的双机投影。原加时判例在 180 秒按机况结算，未进入击毁动画。实测未使用实体手机，未进行外放听感评价。

### 锦标赛 · 本机验收

[静音打开锦标赛](http://127.0.0.1:4179/?silent=1&hangar=cup) · [赛制说明](TOURNAMENT.md) · [自动测试](../tests/tournament.test.mjs)。单独的浏览器档案验收，给玩家时去掉静音参数。类型检查、网页构建和 819 项自动测试通过。

1. 四人循环赛，先只打一组，再自动继续、暂停、完赛。实测六组十二局，界鸥与剪霞各 15 分，净机况差 97 点，界鸥夺冠。核对积分榜筛选、完整赛程和每局回看。另测五人淘汰赛和首轮轮空。
2. 霓湾新城八人单败，实测七组十六局，界鸥与烛尾半决赛加赛。烛尾最终战胜回声。导出战报和独立决赛录像，在「赛果与规则」重新打开决赛。精选镜头可播放，手动收藏后刷新可复看，换届后收藏仍可恢复和移除。
3. 同时导入有效、重复、空文件，检查跳过提示和原有选手。自定义程序跑完一组后刷新，检查补充原文件后继续。测试两份启动或运行异常的程序双判负，无虚假冠军。17 份普通测试脚本选入 16 份，自动跑完 15 组 60 局含平分加赛，中途离开后可继续。
4. 实测在独立静音 Edge 里进行，尺寸包含桌面、窄屏与手机横竖屏模拟。未在实体手机和实体手柄上测试。以上比赛均为功能验收，独立抽签会产生不同结果，不能作为选手强度结论。

### 0.34.0 后续界面更新 · 机库与统一观战

本次使用独立的 Edge 浏览器档案静音验收，给玩家链接时去掉 `silent=1`。类型检查、单页构建、810 项自动测试均通过。实测覆盖拖入、错误文件与启动失败、两份导入程序交手、方向键选人、真人接管、重开、普通 AI、王牌挑战和代表战。满油门追踪对鹞子的双局试赛为 0 比 6，回放与返回赛果正常。已看桌面、手机横竖屏模拟尺寸，窄屏名单可滚动，未用实体手柄或手机。单组比分仅作流程验收。

1. [进入机库](http://127.0.0.1:4179/?silent=1)后等待战机就位。核对塔台、机棚、灯杆、地坪线与天空的衔接。向两侧拖动，检查近景与山体的相对移动。转回默认角度，塔台应在右垂尾之外。
2. [赛事中心](http://127.0.0.1:4179/?silent=1&hangar=match)两侧的「换人」均应有三档普通 AI、八名王牌、特邀鹞子、程序 A 和 B。用方向键在名单内移动，按 Esc 先退名单再退大厅。小窗口、竖屏和横屏检查右方信息、交换按钮和开赛按钮。
3. 蓝方导入 [满油门追踪](../examples/probes/full.pilot.js)，红方选鹞子。交换双方，核对战机、首选和程序跟随飞行员。换地图、打开规则再返回应保留配置。导入错误文件头时原选手仍在。将普通脚本拖到一方，确认可以单独整备，退回大厅检查座机没变。
4. 自由观战启动两份本机文件，按 T 接管，按 Esc 返回 赛事中心。测试「重新开始」、程序 A / B 配对、运行错误后回到原阵容。回到「王牌挑战」应直接开始真人对局，保留代表战和破招练习。
5. [裁判试赛](http://127.0.0.1:4179/?silent=1&hangar=referee)不允许普通 AI 入场。将不兼容的选手换成王牌，验证两局换座、核对判罚、回放、返回赛果、取消试赛。完整文件和自编代码的规则不同，参见 [watchRoster.test.mjs](../tests/watchRoster.test.mjs)。

## 0.34.0 霓湾新城与王牌战术

以下链接默认静音，用独立浏览器档案测试，给玩家时移除 `silent=1`。[战术报告](reports/tactics-v340.md) · [霓湾新城图集和性能](reports/harbour-v340.md)

1. [选择地图](http://127.0.0.1:4179/?silent=1&hangar=maps&map=city)确认第 4 项「霓湾新城」，检查预览、海图和确认后的空域名。在[会展附近](http://127.0.0.1:4179/?silent=1&tour=city&physics=realistic&jet=falcon&quality=2&clean=1&frame=740)按 H、T 转入驾驶。查看双岸轮廓、水面倒影、楼体遮挡、山坡与前方预警。回拖后车灯与水纹应按模拟时间恢复。
2. 在[王牌挑战](http://127.0.0.1:4179/?silent=1&hangar=aces&pilot=shear)核对九个入口，常驻进度上限 8。旧成绩只出现在「上期」，鹞子仍保留独立成绩。确认霓湾新城后点「开始挑战」，暂停返回，地图和对手仍在。320 × 568 竖屏、844 × 390 横屏和桌面都要能看清名册、选中机型和主要按钮。
3. [剪霞破招](http://127.0.0.1:4179/?silent=1&watch=aces&pilot=shear&drill=1)从第 720 步红方隼影暂停，播放原局默认半速。点击「破招起点」回到第 720 步，T 接管，实际速度恢复。暂停可回原局或从接手处重飞。按原起点接管红方，结算显示翻盘、平局或相差秒数，不增加挑战成绩。换座、拖动后接管不应冒出原起点比较。
4. [孤针代表战](http://127.0.0.1:4179/?silent=1&watch=aces&pilot=needle&film=1)看最后两发千米重炮。[回声的复盘](http://127.0.0.1:4179/?silent=1&watch=aces&pilot=echo&film=1&report=1)核对「咬尾命中」和回看焦点。换座和分支后，检查反咬的前一段追击必须发生在接管后。用 `node --test tests/ace-regressions.test.mjs tests/ace-drills.test.mjs tests/pursuit.test.mjs` 复核招牌动作、实际战果和败方逃脱。
5. [加时前一步](http://127.0.0.1:4179/?silent=1&watch=ruling&view=pair&frame=8999)按 →。初代礁钟 14% 对初代驰笺 4%，加时打满后为 14% 对 3%。按 T 仍留在原局，返回试赛后可查看命中与判罚。检查命令行写出的换座记录也能在浏览器复核。禁止通过删除校验或放宽碰撞误差让回放通过。
6. [固定比例 1080p 首局](http://127.0.0.1:4179/?silent=1&watch=duel&seed=11&map=city&physics=realistic&jet=falcon&quality=2&bench=1&fixed=1)同时观察飞过楼群、开火与首轮受击。重新打开前记录画面尺寸、画质、实际显卡和载入耗时，分开统计最慢帧与平均帧率。

下方旧版的示例链接会根据本机当前版本重算。核对历史数字时请使用对应提交。

## 0.33.0 导弹攻防、练习接管与比赛复核

[攻防报告](reports/defense-v330.md) · [正面接管实机图](media/v330-defense.jpg) · [双箭头与双发](media/v330-rear.jpg) · [座舱提示](media/v330-cockpit.jpg)。本节是开发验收用的静音链接，交给玩家时移除 `silent=1`。

1. [青隼同帧](http://127.0.0.1:4179/?silent=1&watch=compare&decoys=standard&frame=126)暂停切五项。目标机况应为 66%、66%、100%、66%、66%。刚进入时默认是「变向＋诱饵」。点「尾追 ⇄」切换迎头、斜向，检查换来向会重新定位到第一枚离架。点「看追弹」后再切回。按 T 进入驾驶，准星附近出现本人改键后的诱饵提示。
2. [斜向长空](http://127.0.0.1:4179/?silent=1&watch=compare&decoys=horizon&approach=cross&view=cockpit&frame=1)和[叠羽尾追](http://127.0.0.1:4179/?silent=1&watch=compare&decoys=twin&frame=82)核对前后方向、弧线收紧、第二枚计数和飞越后的消警。逆光场景可用[第 2820 帧](http://127.0.0.1:4179/?silent=1&watch=duel&map=coast&jet=falcon&blue=rookie&red=hunter&seed=35&view=chase&frame=2820)。浏览器静音检查覆盖 1440 × 900、390 × 844 和 844 × 390 窗口。小窗口检查不代表实体手机、手柄或真人反应测试。
3. [战报防御重飞](http://127.0.0.1:4179/?silent=1&watch=duel&blue=hunter&red=ace&map=coast&jet=falcon&seed=1237&report=1)点击「防御重飞」，确认定位青隼第 3530 帧，按 T 接管。暂停退回原回放，原局最后一帧仍是 3603。[孤针](http://127.0.0.1:4179/?silent=1&watch=aces&pilot=needle&film=1&frame=3120)双方各 42%，最后一帧为 3520。
4. [加时判例](http://127.0.0.1:4179/?silent=1&watch=ruling&frame=8999&view=pair)按 → 进入加时，T 无法接管。剪霞 1% 对烛尾 7%。加时后第 9241 步红胜。导出后重新导入，两端复核末段有效命中都在第 7861 步。正式系统复跑 12 局、界鸥代测 60 局均通过，陪练连接返回 `0.33.0 arena-1v1-r2 gull wick post`。
5. 在 Node.js 24.22.1 下完成类型检查、单文件网页构建、775 项自动测试和 63 项离线音频检查。用 `node tools/defense-review.mjs`、`node --test tests/inbound.test.mjs` 复验 54 个开局、三种来向、双弹、过早与晚放、提示后的模拟反应延迟、回放分支。主机音量不变。待实测真人持续追瞄时能否及时读懂方向和时机。

6. 选取[赤砂峡谷](http://127.0.0.1:4179/?silent=1&watch=duel&ending=1&physics=realistic&map=canyon&seed=21&shot=contact)定格，检查解体节奏、倒放与火光时刻。云岬 5 号的弹头在接触前 1 毫秒须贴近受损喷口，暮湾 11 号的尾翼受创后须能看见动力损伤后果。见[三段实测](reports/closing-v330.md)和[暮湾同帧对照](reports/harbour-v330.md)。
7. 在独立的临时浏览器档案里打开[特邀鹞子](http://127.0.0.1:4179/?silent=1&hangar=aces&pilot=yaozi)。核对九个入口、八人的原进度、特邀战绩，开始挑战后暂停返回，不记分。从[代表战](http://127.0.0.1:4179/?silent=1&watch=aces&pilot=yaozi&film=1&frame=1560)接管检查从第 26 秒重飞，原局末帧 2219。网页裁判试赛可直接选鹞子或导入文件，裁判原局只读。

## 0.32.5 历史验收 · 裁判试赛、原赛复核与动力读数

[详细数据与复现](reports/referee-v325.md) · [主办方说明](COMPETITION.md)。以下直达链接用于开发者后台验收，给玩家时去掉 `silent=1`。

1. [静音进入裁判试赛](http://127.0.0.1:4179/?silent=1&hangar=referee)。检查首选挂载。任意两名王牌换座，双方各飞一次蓝和红。有一方两胜时，A / B 总分应为 6 比 0 或 0 比 6。导入一个返回错误类型的测试文件，检查只有违规一席判负。主机中止和手动取消不应判负。
2. [最后一步](http://127.0.0.1:4179/?silent=1&watch=ruling&frame=8999&view=pair)按 →。00:01 切换到加时 30 秒，左上角裁判说明与速度高度分行。按空格，原赛在 153.2 秒结束。返回试赛应能看到 19 / 26 到 0 / 26 的变化，展开详情核对两次命中。保存、重新打开同一份记录。原赛不提供 T 接管，普通代表战仍保留。
3. [部分损伤](http://127.0.0.1:4179/?silent=1&watch=duel&blue=hunter&red=hunter&seed=315&map=city&jet=falcon&gun=classic&pack=MMMMSSLB&missile=standard&red_gun=classic&red_pack=MMMMSSLB&red_missile=standard&view=chase&frame=1860)暂停，右侧应有动力舱耐久 34%、可用推力 58%。[完全损坏](http://127.0.0.1:4179/?silent=1&tour=coast&route=powerLoss&physics=realistic&frame=220)应显示耐久 0%、应急推力 30%，油门仍是 100%。
4. `node --test tests/contest*.test.mjs tests/sortie.test.mjs tests/referee-files.test.mjs tests/decoy-review.test.mjs`。验证观察字段、开局、计算限额、双方犯规、主机重赛、真实原局、篡改拒绝、60 局试赛和诱饵时机。
5. 本机通过类型检查、718 项自动测试和单文件构建。已在浏览器核对网页加时逐帧、回放导出再导入、两种动力损伤、选手文件导入、违规换座、取消再开和命令行重判。打开[青隼对照](http://127.0.0.1:4179/?silent=1&watch=compare&decoys=standard&frame=75)切换五个时间，目标机况顺序应为 66%、66%、100%、100%、66%。实机手柄、移动设备及不同浏览器内核的精度边界另验。旧版规则推演见[边界与反例](#clock)。

### 从 GitHub 恢复 0.32.5 的复验

- 在空目录从远端克隆功能提交 `22b7cda`，用 Node.js 24.22.2 和 npm 11.19.1 按锁文件重装依赖。类型检查和 718 项测试通过，无跳过。构建出的 `dist/index.html` 与原机相同，大小 45,891,196 字节，SHA-256（文件校验值）为 `1c409355b74e62cc309e1a5b32561db5b187c19fa3125a955d99da6048f9b44d`。
- 该值只对应上述提交及运行环境。离线网页嵌有构建的提交编号和运行环境，因此合并后的网页即使仅有交接文档变化，整个文件的校验值也可能改变。复核比赛时使用模拟校验值 `ef60870d70415b947a4e961b45b519a9a206a03cf509066579b2ad43a4500d5d` 和选手原文件。
- 使用干净副本和两位原选手复判原机导出的加时记录，操作与结果吻合，第 9,192 步烛尾胜。未携带原机录像时，可直接用[场景清单](../HANDOFF.md#五分钟内值得核对的场景)中的公开编号跑六图换座，再核验生成的整组记录。

## 0.32.4 王牌挑战

[八人战例、比赛统计、复现命令](reports/aces-v32-4.md)。本机开发检查打开[静音名册](http://127.0.0.1:4179/?silent=1&hangar=aces&pilot=gull)。正式试玩和分享不加 `silent=1`。

- **本机验收**　Node.js 24.22.2，类型检查、694 项自动测试和单文件构建通过。主页面 `dist/index.html` 为 43,707,395 字节，SHA-256（文件校验值）为 `E91A573AD53787F2B40F0325948EF78D0BE88695686EA74EBE9835F80D6068B0`。4179 的名册和代表战入口均返回 200，内容逐字节一致。个人版不参与校验和提交。
- **正式统计**　[5,376 场主测试对位图](reports/aces-v32-4.svg)。加上大厅编号范围内的 1,344 场，6,720 场现役内战有 112 场到时、32 场末段无伤、0 场空中接触，另有两次地形出局。对夜枭 1,728 场、对同名初代 360 场，各有一次空中接触，均未以相撞出局。定稿前后出现过脚本超时，弃用中断批次，按原时限重跑，详见[复测报告](reports/aces-v32-4.md)。
- **实际试玩**　在独立端口静音操作。1,280 × 720 检查名册、机型切换、地图与整备返回。另看 390 × 844、844 × 390 和 667 × 375。320 × 568 发现机号后的人物头衔拆行，收紧间隔后复查通过。并锋代表战从第 3,000 帧开始，点「合刃」能跳回并锋。按 Tab 切到礁钟后，暂停项显示「从头挑战礁钟」。驰笺代表战在红方接管，暂停后重飞入口保留接管秒数，能回看原局再返回现场。退出后可正常进入自由飞行。战绩检查包括完整挑战计一次、练习不计和刷新保留。
- **孤针复核**　从 4179 静音入口载入赤砂峡谷代表战。第 3,120 帧是 1% 对 42%，名册显示雷鸣、三青隼、两雨燕、一长空、诱饵舱和加力舱。由名册重新播放，看到三发重炮的预告，蓝方获胜，进度停在第 3,496 帧。用导出的孤针、并锋文件与直接引用两位飞行员分别在群岛打同开局的两局，均为孤针两胜，平均 51.75 秒。程序内容和游戏内置文件逐一核对。
- **名册与外观**　用 ↑ ↓ 换人，核对界鸥、孤针都是隼影却有不同机号和翼徽。进整备或选图再返回，检查对手不变，挑战采用蓝方整备。退出名册回到常规对战时，玩家和普通对手恢复普通涂装。
- **真机与程序**　真人从头打完一局只记一次。回看、接管和重飞不能重复写入。使用独立端口验证存储，刷新后复查。程序 A 和夜枭在「赛事中心 → 自由观战」中各能独立开局。选择一场双王牌代表战，切到另一侧再接管，检查重飞和回看原局。
- **自动复测**　`node --test tests/challengers.test.mjs tests/ace-regressions.test.mjs tests/ace-review.test.mjs` 覆盖源文件身份、挂载、徽记、战绩去重、地形信息、接管时机、循环追尾和避山。对战工具需要核对同种子两侧座位，计分跟随程序。避免把程序胜率解释成武器排行。
- **实测边界**　手柄菜单导航走共用逻辑。浏览器窗口尺寸检查不能替代实体手机、手柄与不同显卡测试。统计结果与真人体验分别记录。

## 0.32.2 与 0.32.3 武器、驾驶和战报

[首轮武器对照](reports/armament-v32-2.md) · [五机交叉、难度与留出复核](reports/cup-v32-3.md)

- 0.32.2 通过 641 项测试。0.32.3 使用 Node.js 24.22.2，通过类型检查、656 项自动测试与构建。五机指向检查共 1,280 个样本。示例隼影、逐电在云岬群岛用程序文件互换座次打完两局，隼影 2 胜，无相撞或到时。只验证程序接入，不据此推断实力。
- 内置浏览器静音检查 1,280 × 720。0.32.2 试飞按 4 切换后，联动开火时流光 108 → 80，双岚 72 → 54。关闭联动再射击，流光 80 → 52 且过热 2.3 秒，双岚保持 54。首次点画面可能用于激活鼠标。0.32.3 开发版检查报告，在桌面和 390 × 844 竖屏切换明细，能滚动到总计。岩鹰命中时目标只剩 52 点，表格正确显示 52。切回曲线成功，浏览器未报告错误。
- `node tools/weapon-check.mjs` 在本机可选离线音频环境渲染 12 个用例。双岚联动混音峰值 0.4206，静音通道为零。未使用扬声器、实体手柄或实体手机，未测真人竞技或真实设备帧率。
- 本机 `dist/index.html` 为 43,646,745 字节，SHA-256 校验值为 `C67A8B4BD437C4098E4FE8A665F0523F24992442C56FEC463D532000F8E3D77F`。已比对 4179 返回的网页与本机构建相同。个人版和缓存不进仓库。
- 静音核对入口为[流光加双岚](http://127.0.0.1:4179/?silent=1&hangar=arms&gun=stream&pack=PPMMSSSS)与[赛后武器明细](http://127.0.0.1:4179/?silent=1&watch=duel&blue=hunter&red=hunter&map=pillars&seed=128&gun=stream&pack=PPMMSSSS&missile=standard&jet=raven&red_gun=heavy&red_pack=RRMSLLNB&red_missile=comet&red_jet=falcon&report=1)。给玩家的回放保留原音。

## 0.32.1 合入四项贡献及手柄提示修正

本轮使用 Node.js 24.22.2。类型检查、624 项自动测试及打包通过。标准网页 43,633,961 字节，SHA-256 校验值为 `D968D18D2F7AAA1FF0D769E04C237ECAF81BFBF89F9D9988FBFBD2891E34A667`，与独立合测目录的构建一致。两份王牌文件在云岬群岛完成两局换边，整备和计分跟随选手。

手柄方案用模拟标准设备在 Chrome 查看了键位表和起飞提示。在天柱峰林开局核对下方「同按 L3 + R3 释放诱饵」不遮挡上方「未发现对手」。单按一侧摇杆、十字键下、按住不连发及松开重按有自动测试。实体设备及完整菜单体验仍需复验。

## 0.32.1 原始提交 72e9550 的受击、音效和过载视野

类型检查、588 项自动测试和构建通过。离线混音检查 62 项通过。[本版换机与场景验收](../HANDOFF.md#五分钟内值得核对的场景)。打开[无文字回放](reports/flight-v32-1.md#关闭文字看受击)，观察两翼沉降、尾翼偏转和受损喷口的烟迹。倒回接触前，检查烟和烧痕是否消失。个人驾驶持续拉起确认边缘变暗、中央仍可瞄准，松杆后恢复。

**换机复验 · 2026-12-17**　将 0.32.1 待提交清单单独导出，在空目录用 Node.js 24.24.0、npm 11.21.3 按锁文件重新安装依赖。类型检查和 588 项自动测试全部通过。标准单文件 43,601,297 字节，与开发目录生成的文件逐字节一致。两份文件的 SHA-256 校验值均为 `7FA06C87FA79372EE4E23E9BFAFF238497625E236F451D1CD5A2512D2A58B119`，可用 `Get-FileHash dist/index.html -Algorithm SHA256` 核对。本机服务返回 200，文件长度一致。

在开发目录额外跑了 1,280 组指向输入、示例程序换边两局和 62 项离线声音检查。复算熔火环礁开局 10，蓝方逐电从 10% 对 76% 反超，终局 10% 对 0%。天柱峰林开局 10 的苍鲸对逐电已变成双方同时出局。下文旧版的比分和定位点仅适用于对应版本。

## 0.32.0 挂载重构

2026-12-17。类型检查、582 项自动测试和标准版构建通过。示例程序换边两场完成。详细数据与实机截图见下方记录。

[记录、已知限制和复现命令](reports/flight-v32.md)。打开[叠羽试战](http://127.0.0.1:4179/?hangar=arms&pack=DDDDMSNB&missile=twin)，确认点翼位不会更改首选，清空后保留当前分类，叠羽按两格增减。试战中选择追弹，先看[双发片段](http://127.0.0.1:4179/?watch=duel&blue=hunter&red=hunter&seed=346&map=caldera&jet=falcon&gun=classic&pack=DDDDMSNB&missile=twin&red_gun=classic&red_pack=MMMMSSLB&red_missile=standard&view=trail&frame=756&rate=0.5)，再在首枚之后按 T 接管。原局与接管局都应继续第二拍，结果按当时姿态独立判定。检查[碎云擦伤](http://127.0.0.1:4179/?watch=duel&blue=hunter&red=hunter&seed=328&map=fjord&jet=falcon&gun=heavy&pack=MMSSNNFB&missile=nova&red_gun=heavy&red_pack=MMMMSSLB&red_missile=standard&view=trail&frame=5039&rate=0.5)里的火星与机体能否同时看清。

命中反馈复测见[逐帧记录](reports/flight-v32.md#命中反馈复测)。打开[左翼与尾翼连中](http://127.0.0.1:4179/?silent=1&watch=duel&blue=hunter&red=hunter&seed=346&map=caldera&jet=falcon&gun=classic&pack=DDDDMSNB&missile=twin&red_gun=classic&red_pack=MMMMSSLB&red_missile=standard&view=chase&frame=981&rate=0.5)，后退到第二发命中前，确认只有左翼。再看[扫射造成重创](http://127.0.0.1:4179/?silent=1&watch=duel&blue=hunter&red=hunter&seed=310&map=coast&jet=falcon&gun=classic&pack=RRMSLLNB&missile=comet&red_gun=classic&red_pack=MMMMSSLB&red_missile=standard&view=chase&frame=922&rate=0.5)，确认连续命中不叠字。[动力舱中弹终场](http://127.0.0.1:4179/?silent=1&watch=duel&blue=hunter&red=hunter&seed=328&map=fjord&jet=falcon&gun=heavy&pack=MMSSNNFB&missile=nova&red_gun=heavy&red_pack=MMMMSSLB&red_missile=standard&ending=1&shot=burst)中确认只写中弹部位与击毁结果，画面不再报扣点。

声音测试使用 `node tools/voice-audit.mjs` 生成离线测试页。此版浏览器显示 57 项通过、准备好 93 段声音。流光还要检查短按、保持、主动松手、过热、切换吊舱、静音与回放拖动。详见[声音复测](reports/flight-v32.md#武器声音复测)。

真人样本按操控设备、预瞄设置和难度分别记录。打完库存后再检查是否收尾，仍在飞行的末枚单独备注。记录首次使用双岚能否理解按一下会打完整轮。电脑对打数据另列。

## 0.31.1 飞行员、空域与复盘

2026-12-17 实测，类型检查、打包和全部 561 项测试通过。在 Chrome 查看逆转和到时判胜，验证时间线定位、红方接管、原局回看及边界预警。

换机验证使用只含待提交文件的独立目录。Node.js 24.22.2、npm 11.19.1 按锁文件安装，类型检查、561 项测试、1,280 组指向输入和示例换边两局全部跑通。重新打包得到 43,555,404 字节，与原目录标准版逐字节一致，本机服务返回 200。没有复制个人曲库、旧版网页和本机测试缓存。

[分组评测和命令](reports/flight-v31-1.md) · [逆转战报](http://127.0.0.1:4179/?watch=duel&report=1&map=pillars&jet=orca&red_jet=volt&blue=hunter&red=hunter&seed=10) · [到时战报](http://127.0.0.1:4179/?watch=duel&report=1&map=caldera&jet=volt&red_jet=wisp&blue=hunter&red=hunter&seed=10)

1. 运行 `node --test tests/flight-v311.test.mjs tests/debrief.test.mjs tests/finish-story.test.mjs tests/duel-tempo.test.mjs`。从旧版天柱峰林两次相撞前约四秒继续，再从头跑，并验证第 209 号开局六种换边换装组合。游戏仍应发生普通的接触与相撞。
2. 复查中心高速直飞、旧边线外的可操纵空间、六图外圈、边界交还和键盘接管。正常开局位置与初始高度保持原值。
3. 查看报告的机况阶梯、均速、峰值和交汇次数。点红方最大劣势，检查同框、红方席位和事件前约三秒。返回结算后任选曲线上的时间回看。接管后确认分段结果和「回看原局」互不覆盖。
4. 旧镜头测试使用 `tests/fixtures/endings-v310.json` 中真实的 0.31.0 比赛末段快照与输入，在新模拟中重算，因此更新驾驶程序无需降低画面断言。合并代码前仍要跑当前整局，不能用固定片段代替整场。

5. 在[键位设置](http://127.0.0.1:4179/?silent=1&settings=keys)确认「飞行操控」仅保留 A / D 手动滚转，旧快捷键不占用左右方向键。「观战与回放」保留上一帧与下一帧。Chrome 实测[同框第 2897 帧](http://127.0.0.1:4179/?silent=1&watch=duel&map=pillars&jet=orca&red_jet=volt&blue=hunter&red=hunter&seed=10&frame=2897&view=pair)，按 → 到 2898，再按 ← 回到 2897。

## 0.31.0 混合挂载

[评测方法、换边对照与反例](reports/flight-v31.md) · [整备说明](PLAYING.md) · [自编程序](../BOT.md)

1. 打开[双岚整备](http://127.0.0.1:4179/?hangar=arms&pack=PPMMSSSS)。应有 2 青隼、4 雨燕和 1 组双岚。减去一格雨燕即可加入一格长空。点已有名称更改首选，点长航检查四个储备舱，清空后可只加一格。按 Esc 取消，不影响原方案。
2. 在试战先按 Tab 换机，再 T 接管。驾驶直接看[星弦与双岚](http://127.0.0.1:4179/?fly=duel&physics=realistic&map=coast&level=hunter&seed=1237&jet=falcon&gun=laser&pack=PPMMSSSS&red_gun=classic&red_pack=MMMMSSLB)。4 切换弹仓，Tab 改变选中组。确认观战不会显示驾驶状态的换组按键。
3. [熔火环礁第 2604 帧](http://127.0.0.1:4179/?watch=duel&physics=realistic&map=caldera&jet=volt&red_jet=wisp&blue=hunter&red=hunter&seed=10&pack=MMMMSSLB&frame=2604&view=pair)。蓝方 10%、红方 76%。接管蓝方保留 5 枚。Esc 后从整局开头重试，恢复 100% 和 7 枚。后台检查用静音参数，发给玩家保留声音。
4. 自动化运行 `node --test tests/payload.test.mjs tests/parking.test.mjs tests/gamepad.test.mjs tests/preview.test.mjs`，并执行类型检查、全量测试和构建。0.31.0 的 545 项通过。另需真人评估理解成本、选择空间、触控及实体手柄。

## 历史记录

**0.30.6 云量与放大网纹**　[山坡分布图、1,440 局对照与 72 局复核](reports/flight-v30-6.md)。运行 `node --test tests/atmosphere.test.mjs tests/cloud-visibility.test.mjs`。全量 530 项通过。

1. [沿水道低飞](http://127.0.0.1:4179/?tour=fjord&frame=240&view=chase) · [贴近雪峰](http://127.0.0.1:4179/?tour=fjord&route=ridge&frame=300&view=chase) · [主动穿云](http://127.0.0.1:4179/?tour=fjord&route=cloud&frame=90&view=chase)。在 Chrome 中看过水道和山峰，专门的穿云航线在第 6 秒附近进入厚云，爬升后视野恢复。检查过 2560 × 1271 与 1280 × 720 两种窗口。
2. 在[熔火环礁云底](http://127.0.0.1:4179/?tour=caldera&route=cloud&frame=122&view=chase&quality=1)检查橙色云面和机身轮廓。切换天气或画质时留意贴在画面上的规律细格。首轮比较八组放大网纹，第二轮在十二组机位或画质组合横移 11 像素再对齐，详见[侧光对照图](media/cloud-light-v306.png)和报告。
3. [同框回放](http://127.0.0.1:4179/?watch=duel&physics=realistic&map=coast&jet=falcon&red_jet=falcon&blue=hunter&red=ace&seed=33&frame=3608&view=pair)在第 3608 帧显示蓝方 6%、红方 12%、距离 501 米与金色命中提示。[云中视距不足](http://127.0.0.1:4179/?watch=duel&physics=realistic&map=coast&jet=falcon&red_jet=falcon&blue=hunter&red=ace&seed=23&frame=2680)第 2680 帧，蓝方周围仍有晴空。两个链接都已在 0.30.6 实机复查。下文旧版数字按当时构建解读。

**0.30.5 观战与配乐**　运行 `node --test tests/duel-presentation.test.mjs tests/library.test.mjs`。全量测试 526 项通过。

1. 当时的云岬同框回放（开局 23）在 3760 帧暂停。Chrome 验收看到对手距离 346 m、机况 38% 及金色命中提示。关闭「目标框」只去掉四角标记。另测「精简观战」刷新保留、取消全部后单独显示「命中反馈」。模拟绘图覆盖框、名字、距离和机况的 16 种组合及接管隔离。
2. 实测减到 0.25×、加到 4× 时两端按钮分别禁用，点倍率回 1×，进度保留 3760。实时观战在「界面」菜单里点「按 H 隐藏界面」再按 H 恢复，回放中也能点画面恢复。在终场回看切换两次，保持同一时刻。复查 1280 × 720、844 × 390 等窗口布局。
3. [音乐栏](http://127.0.0.1:4179/?settings=music)中试听后 Esc 恢复大厅原曲，设置页无重复入口。Chrome 能打开多选窗口，扩展无本机文件代选权限。另在隔离测试页将两份内置录音作为文件送入相同导入函数，刷新后两个选单仍有两首，确认移除后均清空，原选曲和播放保持。正式页面无测试入口。

**0.30.4 默认配乐**　运行 `node --test tests/library.test.mjs` 和 `npm run build`。构建时逐首校验 `assets/bgm-masters/SHA256SUMS`。Chrome 的独立测试页沿用游戏播放器，在输出前静音，观察实际播放时间和音频峰值。首次等待操作，点开音乐栏后启播，切换选图和观战设置没有暂停。大厅曲在 27.6 秒暂停，回大厅后读到 28.4 秒。观战中跳到各曲尾部，让浏览器自然触发换曲，三首都有非零信号，终场进入对局报告后继续轮播第一首。手动暂停后刷新保持暂停，「恢复默认配乐」恢复播放。未做耳机听感验收。

**0.30.3 飞行员**　[复跑命令与样例](reports/flight-v30-3.md)。分别检查三档同机交会与跟转、连续近距观察、失去视野后的搜索及接管。不要只重跑种子，相同初始条件的新驾驶可能根本没进入原来的险情。另从 `tests/fixtures/flight-v302.json` 的四个固定时刻重算。改动电脑驾驶之后重新核对终场链接，保留对镜头、机况和可重复性的断言。

**0.30.2 驾驶与襟翼**　先看[同开局对照和复跑命令](reports/flight-v30-2.md)。运行 `node --test tests/flaps.test.mjs tests/falcon-pilots.test.mjs tests/surfaces.test.mjs tests/library.test.mjs`。打开[试飞](http://127.0.0.1:4179/?silent=1&tour=coast&route=flaps&frame=120)，确认左上显示多转约 4.6°，速度差约 −47 km/h。按 T 接管，F 收回，再按放出。自由飞行长按 S 或 W 检查暗边和红边，看仪表是否清晰。使用本机授权曲目检查主界面播放、选图、整备、声音、试听与手动暂停。普通入口测试完成后暂停，静音链接不应开启声音。

**0.30.0 五机与战损**　运行 `node --test tests/flight-v30.test.mjs tests/coordination.test.mjs tests/airspace.test.mjs tests/fleet-trial.test.mjs tests/envelope.test.mjs`。参考[性能档案与近景](reports/flight-v30.md)和[评测工具](../tools/envelope/README.md)。在盲飞中检查 V、Esc、继续、同机重试和再抽，普通观战按 C 查看完整视角选单。窗口缩到 1 × 1 再恢复，仪表应继续显示。

**0.29.0 制胜回放**　[七段对照与画面](reports/flight-v29.md)。运行 `node --test tests/finish-story.test.mjs tests/duel-presentation.test.mjs tests/finale-camera.test.mjs`。复查接触前定格、同一时刻换视角、轨迹缺失、单翼脱落、轻擦出局、地形遮挡与片尾回拨。浏览器使用 `silent=1`。

**0.28.0 双机接触与终场**　[场景与结论](reports/flight-v28.md)。运行 `node --test tests/airframe-contact.test.mjs tests/finale-camera.test.mjs tests/handling-v15.test.mjs tests/realistic.test.mjs`。检查交会换边、追尾后分离、定格后回拨、翼尖擦碰机况与单机自由飞行。霜脊峡湾经典开局 1237 在第 5737 帧有一次碰撞，当前重算结果见本轮报告。

**0.27.0 终场与音乐栏**　[画面及复查步骤](reports/flight-v27.md)。运行 `node --test tests/duel-presentation.test.mjs tests/review-v27.test.mjs tests/library.test.mjs`。检查双机切近景是否连续、定格换镜头是否保留时间、回看结束能否重播。浏览器全部加 `silent=1`，测试曲目选择后恢复原值。用模拟播放器验证两个播放位置和离开主界面暂停。

**0.26.0 终场、云层和按键**　[实测截图和复查入口](reports/flight-v26.md)。运行 `node --test tests/duel-presentation.test.mjs tests/atmosphere.test.mjs tests/cloud-visibility.test.mjs tests/target-view.test.mjs tests/energy.test.mjs`。在浏览器里分别检查回看拖动、接触前后的事件顺序和 T+S+D 两种按键顺序。模拟输入无法排除实体键盘漏键。

**0.25.0 对战与斜拉**　[实测记录和静音场景](reports/flight-v25.md)。运行 `node tools/lower-turn.mjs --diagonal`、`node tools/lower-turn.mjs --stress` 和 `node --test tests/lower-turn.test.mjs tests/cloud-visibility.test.mjs tests/duel-presentation.test.mjs`。实机重点看最后 30 秒、离屏机况、最后一帧接管、回看原局和云中视野。对局过场不改写帧数、分数或原始记录。

**0.24.0 座舱与航迹**　[同帧画面对照](reports/flight-v24.md)。运行 `node --test tests/cabin.test.mjs tests/flightUI.test.mjs`。在 960 × 540 的座舱回放里平视、低头、单击回正。点「收起」后按两次 H，确认控制栏保持收起。展开后可拖进度条，收起后仍可按 T 接管。追尾视角核对第 430 帧云层上的航迹轮廓。保留座舱读数原有的透明度逻辑。

**0.23.1 下半圈转向**　[旧版对照与数据](reports/flight-v23-1.md) · [半速看横移](http://127.0.0.1:4179/?silent=1&tour=coast&route=clock&part=clockwise&rate=0.5)

1. 运行 `node --test tests/lower-turn.test.mjs`、`node tools/lower-turn.mjs` 和 `node tools/lower-turn.mjs --stress`。实测值与基线见[记录](reports/flight-v23-1.json)。分开记录直拉回弹、横扫中途的反向滚动、最后回正和地面保护。倾角从右 179° 换成左 179° 时，实际只滚了 2°。
2. 同一条航线检查第 119 帧的机头与白圈、第 430 和 790 帧的横移起点、第 462 和 822 帧的倒飞方向。分别在横移前、横移完成后和越过倒飞时按 T，观察连续性。试一次只修正几像素，试一次通过机头上方反打，再试一次跨下方后马上往回拉。
3. 复测 820 米起飞、满油门、放大视角和不同窗口。小幅指向无需翻转。接近地面时保留地面保护。窗口鼠标与前台锁定分开验收。确认 W/S、A/D、Q/E、Z 仍能接手，松键后不恢复上一次横扫。

**0.23.0 隼影**　[试飞记录与限制](reports/flight-v23.md) · [17 秒实飞](http://127.0.0.1:4179/?silent=1&tour=coast&route=handoff) · [W 松键](http://127.0.0.1:4179/?silent=1&tour=coast&route=handoff&frame=502)

1. 运行 `node --test tests/handoff.test.mjs tests/tracking.test.mjs tests/sight.test.mjs tests/realistic.test.mjs`。再用 `node tools/handoff-review.mjs` 复测固定动作，`node tools/handoff-review.mjs --stress` 复测两组随机动作。报告分别记录 4 像素内收稳、向错误方向偏转和机翼累计转动量。
2. 试飞中按 T，分别在第 289、502、508、673 帧接手。确认白圈在按住 W/S 时退场，松开后重新出现，A/D 只滚转，C 保留旧指向。W/S/Q/E 接管后要忘掉旧目标。油门保持 100%。在窗口内移到中心后首次正常左键要生效。独立前台窗口另测 L、Esc、失焦和重新锁定。
3. 天柱峰林回放取 `seed=0`、`physics=realistic`。第 0 帧看不到对手，第 1849 帧显示最后位置。按 2 看全局，Tab 换机，T 接管后只能使用当前席位的视野。960×540 和 1280×720 检查下侧机翼不再被回放栏盖住。
4. 在 1280×720、1280×800 和手机尺寸检查「赛事中心 → 编写程序」。首次打开可直接看到底部三个按钮。检查程序 A、B 与字段速查，切换前后编辑内容保持，避免覆盖已有代码。

**静音验收**　用 `node tools/voice-audit.mjs` 生成 `.cache/voice-audit.html`。这个独立测试页无需打开实际游戏，不连接扬声器或麦克风。打开后应显示「58 项检查通过」。自动化浏览器不能打开本地文件时可加 `--serve`，从 `http://127.0.0.1:4180/` 读取一次后测试服务自动退出。游戏本身仍用 4179，浏览器实测加 `silent=1`。

**0.22.5**　[边界预警与接管](reports/flight-v22-5.md)。运行 `node --test tests/boundary.test.mjs tests/airspace.test.mjs`。打开[斜向试飞](http://127.0.0.1:4179/?silent=1&tour=coast&route=boundary&physics=realistic&frame=360)，依次检查「预警」「转向提示」「越界」「回场」。按 H 隐藏与恢复，按 T 接管并转回。用[峡湾双机回放](http://127.0.0.1:4179/?watch=duel&map=fjord&physics=realistic&seed=7&frame=7573&silent=1)按 Tab 换机，按 2 切换全局，核对读数跟随当前关注的飞机。

**0.22.4**　[双语音包验收](reports/flight-v22-4.md)。运行 `node --test tests/cockpit-alerts.test.mjs tests/cockpit-voice-assets.test.mjs`。在[静音设置页](http://127.0.0.1:4179/?settings=voice&silent=1)选择优香日语，刷新并换回标准座舱。检查两套语言选择互不覆盖，恢复测试前的选择。

**0.22.3**　[三档 AI 对照](reports/flight-v22-3.md)。运行 `node --test tests/falcon-pilots.test.mjs tests/duel-tempo.test.mjs` 核对默认配置、低速、分道、变向、近期转弯记录与接管。用 `node tools/pilot-review.mjs --pairs=hr,ar,ah,rr,hh,aa` 复测 270 场。打开[静音回放](http://127.0.0.1:4179/?watch=duel&blue=ace&red=hunter&seed=2&map=fjord&physics=realistic&view=top&frame=2040&silent=1)，第 34 秒蓝方夜枭机况 68%，红方游隼 28%，确认能换到红方并接管。

**0.22.2**　[音效与配乐实测](reports/flight-v22-2.md)。用 `node --test tests/flight-audio.test.mjs tests/library.test.mjs` 检查音效轮换、引擎循环、音乐音量与播放状态。静音验收时核对 70 段短音、配乐通道误差、三项归零和恢复。打开[静音飞行设置](http://127.0.0.1:4179/?silent=1&settings=voice)展开「分项音量」，调其中一项，刷新确认保存并恢复原值。试听按钮应一直禁用。

**0.22.1**　[指向圈排查](reports/flight-v22-1.md)。运行 `node tools/cursor-check.mjs` 对照雪峰与群岛各 324 组上下拖动。用 `node --test tests/cursor-jumps.test.mjs` 检查锁鼠异常输入、重生帧、越顶指向和回放。打开[雪峰第 524 帧](http://127.0.0.1:4179/?silent=1&tour=fjord&route=ridge&frame=524)，在桌面宽屏上确认控制条没有挡住底部白圈。前台实机还需确认原始输入开启及关闭后连续快速上下拉的手感。

**0.22.0**　[满油门对照](reports/flight-v22.md)用 `node tools/full-power.mjs` 检查八档初速。运行 `node tools/duel-study.mjs` 及加 `--full` 的同一命令，比对同一批 120 场。加 `--review` 扩至 540 场。用 `node --test tests/full-power.test.mjs` 检查四次反打、追踪、急停、片尾接管和镜头。[回放片尾](http://127.0.0.1:4179/?silent=1&tour=coast&route=power&frame=1002)按 T，放手直飞 15 秒，检查无低空保护和自动回场。自动回场期间不显示手动缓转建议。[静音设置](http://127.0.0.1:4179/?silent=1&settings=voice)应说明无法试听。正常入口仍可单独选择三种语言。

**0.21.1**　运行 `node tools/handling-speeds.mjs --json`、`node tools/speeds.mjs --json`。复核[曲库、速度和操控复测](reports/flight-v21-1.md)。窗口模式从左侧按钮开局，鼠标回中后应保持 000°，再次右拉才开始转向。接管练习验证暂停菜单、同一席位重飞与原局前后对照。

**0.21.0**　先看[实测和素材审核](reports/flight-v21.md)。运行 `node tools/tracking.mjs`，复查三档速度下先横拉再下拉的表现。在[连续转向](http://127.0.0.1:4179/?tour=coast&route=bank&physics=realistic&rate=0.5)中检查机翼是否一直沿原方向滚过侧飞，左转一段还要越过倒飞。中途接管，检查白圈能否保留，按键能否打断。另测平飞直下压、慢拖、快回平才下压和低空保护。用[双机回放](http://127.0.0.1:4179/?watch=duel&map=coast&jet=falcon&red_jet=falcon&seed=1237&physics=realistic&frame=603)复查锁定、来袭、暂停停声、换机和倒回。

**0.20.0**　先看[本轮实测](reports/flight-v20.md)。运行 `node --test tests/tracking.test.mjs tests/duel-tempo.test.mjs`，再看 [17 秒试飞](http://127.0.0.1:4179/?tour=coast&route=tracking&physics=realistic)。横拉停手后检查白圈与十字的间距有没有再次扩大。斜拉检查前 0.4 秒两个方向是否都响应。连续反打要检查每次反向和实际航迹变化。另在前台独立浏览器中验证锁鼠、大幅往返、切出恢复和低空连续追踪。对局比较使用 `node tools/encounters.mjs --review`，把近距压翼、末段机况、同向转圈和末段反超分开看。

2026-12-15 更新　[0.19.0 实测](reports/flight-v19.md)记录了鼠标控制、镜头、受损反馈和大厅调整。执行 `node --test tests/falcon.test.mjs tests/steering.test.mjs`，再用 `node tools/pointer-run.mjs --full` 检查五机。手动复测先在前台窗口确认锁定，再做连续反打、横拉后下压和斜下甩鼠标。受损试飞应逐帧回退检查烟迹、偏滚与提示。驾驶中数字 2 无操作，在双机观战中可切换全局视图。

[0.18.0 实测](reports/flight-v18.md)记录了标准机、外部参考与五区损伤。用 `node --test tests/rigid-body.test.mjs tests/condition.test.mjs tests/airspace.test.mjs` 检查守恒、操控与损坏。重放本页的旧用例请明确指定 `physics=classic`，对照两套规则时仅更改 `physics`。

[模块与验证](PLAN.md) · [启动与构建](../README.md#install) · [操控约定](../HANDOFF.md#controls) · [历次报告](reports/README.md)

**适用基线**　0.15.1，提交 `077f87f`。本页区分此前审阅时的观察与未来应完成的验证。表格里的试判、目标和待测项均未在游戏中生效。每轮只挑与改动有关的用例，并补一项自己发现的反例。

## 先重现这四件事

启动本机服务再打开下表链接。链接调用本机当前构建，升级后要用旧提交或已留存的旧录像做对照。两段双机回放来自固定开局编号 1237，游隼对夜枭，双方均为隼影、默认配置。

| 入口 | 0.15.1 观察 | 新版通过的表现 |
| --- | --- | --- |
| [群岛反向试飞](http://127.0.0.1:4179/?fly=free&map=coast&jet=falcon) | 一组模拟鼠标输入中，右倾仍约 39° 时航迹已开始左转。只是重量感的可疑点，不能凭一个角度判错 | 原速看得出机体正在响应，航迹过渡可信。小幅修正仍然灵敏。慢放中指向、姿态、航迹和镜头有连续的变化过程 |
| [峰林石门与绕峰](http://127.0.0.1:4179/?tour=pillars&jet=falcon&at=11&view=chase&quality=2) | 可按 T 接管。内置浏览器曾提示未锁鼠，历史独立浏览器测试结果见[版本报告](reports/flight-v15-1.md) | 在独立 Chrome 或 Edge 里反复大幅横拖、按 Esc 退出、按 L 重锁、切窗返回。无丢失输入、粘键或镜头突跳。贴壁时仍看清出口 |
| [峡湾最后 5.8 秒](http://127.0.0.1:4179/?watch=duel&map=fjord&jet=falcon&red_jet=falcon&view=top&frame=8652) | 在 02:24.2 按 T 接管蓝方，一次未追加操作就获胜。整局数据列为「你」，重飞竟回到 00:07 | 保留整局结果，单列个人时段。默认重飞不早于本人接管点，可另选更早的练习点。原版结局仍可回看 |
| [峡谷第 70 秒](http://127.0.0.1:4179/?watch=duel&map=canyon&jet=falcon&red_jet=falcon&view=top&frame=4200) | 按 2 切镜头，俯视显示剩余 70% / 98%，追尾显示损伤 30% / 2%。含义相反 | 切镜头、换机、接管、结算、解说都用同一口径。观众能指出谁领先，哪一方是自己关注的选手 |

**反向输入的复现条件**　1280 × 720，默认灵敏度、追尾、半油门，群岛自由飞行。以每秒 60 步输入，前 9 步均匀向右共 540 像素，第 31 至 39 步均匀向左共 810 像素，其余无鼠标移动。旧版从开始反向输入到机头反向约 0.067 秒、航迹反向约 0.183 秒、机翼过水平约 0.383 秒。来自此前模拟输入，未计真实显示与外设延迟。**不用旧版时间当新版本的达标线。**

## 飞行、声音与画面怎样一起验收

1. **操控交接。** 小幅修正、大幅往返、滚转后接俯仰、倒飞、接近垂直、按 C 看向身后再松开。检查油门保持、按键重映射、仪表、指向连线和恢复后的朝向。记录按键到机体首次响应、航迹改变及稳定的时间，别用整体延迟伪造惯性。
2. **高手有取舍。** 半油门与满油门分别测持续急转、一秒后缓转、自然放松输入。比较半圈、整圈和第 8 秒余速。0.15.1 的半油门对照中，缓转让前半圈慢 0.20 秒、整圈快 0.25 秒、第 8 秒多保留约 91 公里/小时。换油门后结论可能改变，避免教玩家死记一种操作。
3. **共用过载规则。** 固定机型、状态和逐步输入，分别从真人录制、内置电脑、自编程序与回放恢复进入同一段。逐步核对实际操控余量、持续负荷和恢复。短暂松键、切驾驶方式、反复接管都不能清零。关闭全部震动和音效，再比较轨迹和结果。
4. **看懂失误。** 检查掉速下沉、动力不足、翼面受损。让第一次玩的人在失败后描述「什么时候出了问题，下次想试什么」。至少留下一个本人能反复重飞的短片段。没有真人样本时，报告写明只验证了程序和界面。
5. **视觉和帧率。** 在同一设备、分辨率、浏览器、画质、航线、视角下比较原速掠海、贴壁和双机交错。记录画面平均每秒帧数、最慢 1% 画面的耗时、最长卡顿和发生时刻。以稳定 60 帧/秒作为首轮目标，先记录测试设备并测旧版。单张截图或历史设备成绩不能代替动态试玩。

<a id="clock"></a>
## 裁判试案的边界与反例

下表为早期试案。0.32.5 裁判赛已实现这些边界，并对双方全程无损的平局给出各 0 分。普通对局保持原判定。

参考[标准一对一试案](PLAN.md#rules)。常规 150 秒，差距上限 10 个百分点，观察期 30 秒，最多一次 30 秒加时。以剩余机况为准。先完整结算到点那一步，再检查是否出局、分差和双方贡献。试算窗口为比赛时间 **大于 120 秒且不超过 150 秒**，不计暂停或观战播放速度。

| 状态或用例 | 试案预期 | 要抓的问题 |
| --- | --- | --- |
| 96% 对 18%，双方刚刚交锋 | 96% 胜 | 大分差不应强制延长 |
| 60% 对 50%，双方均有贡献 | 加时 | 恰好 10 点算接近 |
| 60% 对 49%，双方均有贡献 | 60% 胜 | 11 点已超范围 |
| 100% 对 98%，双方都无新贡献 | 平局 | 允许接近而僵持 |
| 60% 对 58%，仅单方有贡献 | 60% 胜，暂定 | 分别交换领先方和贡献方，检查拒绝回应能否成为普遍最优选择 |
| 双方机况相同，只有单方有贡献 | 平局，暂定 | 不凭解说或观众印象判胜 |
| 只有一方在 120.000 秒有记录，另一方在 150.000 秒有记录 | 只计后者 | 换到相邻模拟步、暂停与回放再判断 |
| 早先符合条件，归零时差距拉大 | 领先者胜 | 提示必须会更新，不能提前锁死加时 |
| 到点同一步一方出局或双方同时出局 | 另一方胜或平局 | 出局优先。归零后若已结算，不追算未来事件 |
| 进入加时后再次接近并交锋 | 到 180 秒按机况判，同值平 | 不重置状态、不二次延长，程序内部记忆连续 |

**用真实旧局核对设计。** [峡湾末段](http://127.0.0.1:4179/?watch=duel&map=fjord&jet=falcon&red_jet=falcon&view=top&at=127)从 60% 对 94% 追平、反超，再被反超，最终 56% 对 58%，按试案应进入加时，结果未知。[峡谷末段](http://127.0.0.1:4179/?watch=duel&map=canyon&jet=falcon&red_jet=falcon&view=top&at=117)最后一次机况变化同样距终场不到 3 秒，最终 66% 对 98%，直接判红方胜。以上为旧版记录的纸面试判。

**先找试案的弱点。** 专门复查双方只在末段交换极小分差、单方刻意拒绝回应、旧状态反复计分、精彩交会却始终没得分这几类比赛。若集中出现误判，先改贡献定义或门槛。允许玩家利用公开规则，不按风格处罚。保存资格变化的时间和结算理由，避免「裁判觉得精彩」。

## 怎样判断下一轮真的更好

- **同条件重复。** 将版本、双方程序版本、地图、机型、配置、开局编号、阵营和输入记录保存在一起。先从 6 张图 × 每图 5 个开局（0 至 4）× 交换两侧得到每组 60 场。固定双隼影默认配置，分别跑游隼对夜枭、雏燕对夜枭、示例 A 对 B、示例 B 对夜枭，再留出未参与调参的开局和新程序复核。
- **区分样本。** 此前审阅中固定配置的游隼对夜枭有 50/60 场打满时限，示例 A 对 B 只有 5/60 场。版本报告中内置组 169/240 使用另一组配置，不能混算。每批分别报首段即结束、明显失误后的剩余操作机会、领先变化、最长僵持、加时、平局与翻盘。不要把每局强行调成有逆转。
- **公平与重放。** 同规则、同输入，比较无画面、低画质、高清及回放的关键状态与结果。区分正式参赛、全局观战与接管练习。当前程序仍能读取完整对手状态，自编程序从中途重飞会重新初始化。未验证程序记忆恢复前，不能把分支宣传为严格复现。
- **实际工具。** 使用 `node tools/handling.mjs`、`node tools/turns.mjs`、`node tools/arenas.mjs` 和[程序对局命令](../README.md#验证与排错)获取现有对照。它们未覆盖全部拟议判例和观测项。涉及程序修改时运行 `npm run check`、`npm test`、`npm run build`，实机体验另验。
- **每轮收尾。** 把下列内容放进当轮简报，必要时更新[模块表](PLAN.md#roadmap)。一项证据就足以推翻旧判断时，直接改计划。

| 复盘问题 | 应留下的材料 |
| --- | --- |
| 玩家实际感到什么差别 | 相同场景前后对照，以及没达到预期的一段 |
| 证据支持什么 | 实测数据、观察、推断分开，注明环境与样本 |
| 本轮保留、撤回或重做什么 | 原因、代价、恢复旧版的入口 |
| 最重要的未知是什么 | 下一次最小验证、可能推翻判断的结果 |
