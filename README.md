# 苍穹竞技场 · Aerial Arena

原创的浏览器 3D 飞行对战游戏。可以用键鼠驾驶、试用标准手柄、观看电脑对决，也可以编写 JavaScript 飞行程序，在回放中接管战机。

**0.35.1 · 五机内埋炮门、个人涂装与模型邀请赛** · 8 名常驻王牌 + 1 名竞技王牌 · 5 架战机 · 6 张地图 · 3 档常规对手 · 单文件离线运行

**[多人文件赛 05 · 办赛手册](tools/duet/README.md)**　Windows 主办人安装 Node.js 24.22.2，双击 [创建文件赛.cmd](创建文件赛.cmd)，输入 2 至 16 的人数。可同机分批或跨电脑传文件。两轮独立开发 60 / 30 分钟，中场只收本人回放，可与其余选手的封存首版互练。收齐每轮后双击「一键办赛.cmd」。全员两两换边，终版积分决定冠军。使用 0.35.1 冻结内核。

**[赛事中心](http://127.0.0.1:4179/?hangar=match) · [战机涂装](http://127.0.0.1:4179/?hangar=paint)**　比赛内核已固定在 `v0.35.1`。真人与本机程序都可选配色或导入自己的整机图和翼徽。[导入说明](docs/PLAYING.md#给自己和程序选涂装) · [五机涂装](docs/media/v351-patterns.webp) · [炮门与试射](docs/media/v351-stance.webp)

**[模型邀请赛](docs/INVITATION.md)**　[启动邀请赛.cmd](启动邀请赛.cmd) 开本机四席赛务台，等选手领包才开钟。想先看效果可双击 [观看邀请赛排练.cmd](观看邀请赛排练.cmd)。每席只发自己的启动包，独立物理试验、陪练、交卷检查、全量首轮录像和首版互练均可用。[演练数据](docs/reports/invite-v351.md) · [统一发令文字](docs/INVITATION.md#prompt)

**[主武器特写](http://127.0.0.1:4179/?hangar=jets&jet=falcon&pose=weapon&gun=stream)**　五机都有独立的内埋炮位。切换主武器后点「慢放试射」，看转膛、炮门和发射瞬间。预览不会改变出战配置。[操作说明](docs/PLAYING.md#在机库看主武器) · [翼根与挂架前后对比](docs/media/v351-wing-root.webp) · [霓湾新城](http://127.0.0.1:4179/?hangar=maps&map=city)

[新电脑启动](#install) · [开发交接](HANDOFF.md) · [下一位开发者从这里开始](HANDOFF.md#可直接交给新电脑上的-gpt)

**核对版本**　在大厅左上角的 AERIAL ARENA 旁查看版本号和短提交号。含未提交改动的网页会标「本地」，没有 Git 信息时显示「构建」编号。这里显示当前打开的文件。拉取代码后运行 `npm.cmd run build` 并刷新页面，双击旧的离线文件仍会打开原来的版本。

下面的试玩链接需要先启动本机服务。普通回放按当前版本和开局编号重新演算。裁判记录按当场操作和原模拟版本复核。

**[挑战旅者](http://127.0.0.1:4179/?hangar=aces&pilot=voyager)**　打开「王牌挑战 → 竞技王牌」，找到白色的 77 号逐电。先看她在[赤砂峡谷翻身压顶](http://127.0.0.1:4179/?watch=aces&pilot=voyager&film=1)，再从[第 14 秒接管剪霞](http://127.0.0.1:4179/?watch=aces&pilot=voyager&drill=1)。也可以看[旅者对烛尾的霓湾新城换边赛](http://127.0.0.1:4179/?watch=cast&pilot=voyager)。竞技战绩单独保存，常驻通关仍是八人。[评测与复现](docs/reports/voyager-pr21.md)

**回看最后一击**　[群岛断翼](http://127.0.0.1:4179/?watch=duel&ending=1&map=coast&seed=23&shot=start) · [峰林空中解体](http://127.0.0.1:4179/?watch=duel&ending=1&map=pillars&seed=0&shot=start)。按空格开始，按 K 保存无界面的画面。详见[终场回放与拍照](docs/PLAYING.md#回看最后一击)。

**本轮推荐**　[看五机实测](http://127.0.0.1:4179/?hangar=chart) · [预览峡谷航线](http://127.0.0.1:4179/?hangar=maps&map=canyon) · [驾驶隼影自由飞越霓湾新城](http://127.0.0.1:4179/?fly=free&map=city&physics=realistic&jet=falcon) · [沿港观光](http://127.0.0.1:4179/?tour=city&physics=realistic&jet=falcon&clean=1) · [剪霞的低空双折](http://127.0.0.1:4179/?watch=aces&pilot=shear&film=1) · [挑战烛尾](http://127.0.0.1:4179/?hangar=aces&pilot=wick) · [本版实测](docs/reports/falcon-v351.md) · [霓湾新城实机照片和地形来源](docs/reports/harbour-v340.md)

**试试隼影。** [界鸥中距反杀](http://127.0.0.1:4179/?watch=aces&pilot=gull&film=1)从第 18 秒开始。看完再试[接管烛尾破招](http://127.0.0.1:4179/?watch=aces&pilot=gull&drill=1)。在他收平机翼前换一层高度，别让两机长期同向飞。想对照高速脱离，另看[驰笺的折返](http://127.0.0.1:4179/?watch=aces&pilot=post&film=1)。

**同一对手，换个战场。** 蓝方回声对红方礁钟，双方程序、武器和开局编号 935 都相同。先看[云岬群岛的第一轮导弹](http://127.0.0.1:4179/?watch=aces&pilot=echo&rival=bell&seed=935&map=coast&frame=630&view=pair)，再看[天柱峰林绕峰接敌](http://127.0.0.1:4179/?watch=aces&pilot=echo&rival=bell&seed=935&map=pillars&frame=660&view=pair)。按空格播放，留意双方第一次互相看见时相距多远。

**先飞一次防御。** 进入「开始对战 → 防御试飞」，或打开[青隼迎头](http://127.0.0.1:4179/?watch=compare&decoys=standard&approach=head&frame=1)。看准星外侧的弧线，先变向，弧线收紧变红再按 G 放诱饵。双箭头表示来弹在镜头后方。暂停后可在同一时刻比较五种操作。按 T 接管，或点「看追弹」从另一端重看。赛后有来弹命中时可选「防御重飞」。

**[霓湾新城双局赛事节目](http://127.0.0.1:4179/?watch=cast)**　烛尾与回声换边交锋。默认精编，包含关键回看、机况走势和颁奖。也可选 [全程原速](http://127.0.0.1:4179/?watch=cast&pace=full) 或 [看霜脊峡湾的战术俯瞰](http://127.0.0.1:4179/?watch=ruling&director=1&at=45)。抽签后可选「无剧透转播」。[导播控制](docs/TOURNAMENT.md#看一场智能转播)

**[开办锦标赛](http://127.0.0.1:4179/?hangar=cup)**　从 赛事中心进入，2 至 16 人可选循环积分赛或单败淘汰赛。支持多份程序一起导入、换边、晋级图、断点续赛、精彩回看和收藏。[办赛和保存录像](docs/TOURNAMENT.md)

[开一组换座试赛](http://127.0.0.1:4179/?hangar=referee) · [霜脊峡湾加时](http://127.0.0.1:4179/?watch=ruling&at=122&view=pair) · [单局规则](docs/COMPETITION.md) · [正式选手包](docs/INVITATION.md) · [导弹攻防实测](docs/reports/defense-v330.md)

从[赛事中心](http://127.0.0.1:4179/?hangar=match)进入。点击蓝方或红方的「换人」选普通 AI、常驻王牌、竞技王牌或程序 A / B，也能把 `.js` 或 `.pilot.js` 直接拖到对应一侧。自由观战可接管。切换到「裁判试赛」保留地图和名单，用同一开局交换红蓝座次。三档普通 AI 仅支持自由观战。常规时间 150 秒，机况差不超过 10 点且最后 30 秒双方均有武器命中造成损失，才会加时一次。点「核对判罚」查看依据，保存的 `.sortie.json` 可离线回看。另可用 [Windows 试赛入口](tools/试赛.cmd) 对一份提交进行五对手六图测试。

[青隼同帧对照](http://127.0.0.1:4179/?watch=compare&decoys=standard&frame=126) · [叠羽两拍](http://127.0.0.1:4179/?watch=compare&decoys=twin&frame=82) · [碎云近炸对照](http://127.0.0.1:4179/?watch=compare&decoys=nova&frame=172) · [防御重飞战报](http://127.0.0.1:4179/?watch=duel&blue=hunter&red=ace&map=coast&jet=falcon&seed=1237&report=1)

[霓湾新城 · 锁定进度归零的战报](http://127.0.0.1:4179/?watch=duel&map=city&seed=597&blue=hunter&red=ace&report=1) · [霜脊峡湾 · 雪脊遮挡前两秒](http://127.0.0.1:4179/?watch=duel&map=fjord&seed=585&blue=hunter&red=ace&frame=459&view=pair) · [隼影跟瞄与五机实测](docs/reports/falcon-v351.md)

**王牌挑战与真人练习**

**[破招练习 · 飞萤对剪霞](http://127.0.0.1:4179/?watch=aces&pilot=shear&drill=1)**　进入霓湾新城第 7 秒，按 T 接管原本会被击落的红方。可以先按空格看原局，再点「破招起点」重来。想练重炮脱离或近距交会，分别试试[孤针](http://127.0.0.1:4179/?watch=aces&pilot=needle&drill=1)和[烛尾](http://127.0.0.1:4179/?watch=aces&pilot=wick&drill=1)。两组王牌都支持破招练习，练习不计胜负。

[打开王牌挑战](http://127.0.0.1:4179/?hangar=aces) · [玩法与操控](docs/PLAYING.md) · [0.35.1 八人换座与机型对照](docs/reports/falcon-v351.md) · [0.32.4 八人战例与对比](docs/reports/aces-v32-4.md) · [0.32.4 王牌对位胜率图](docs/reports/aces-v32-4.svg) · [让自编程序参赛](BOT.md)

在主菜单点「王牌挑战」。想看高速穿插就找驰笺，想试试能不能抢赢第一圈就选烛尾。每个人都有专机、挂载、涂装、应对提示和一场可接管的代表战。按 Esc 可用自己的整备从头挑战正在观察的王牌，按 T 直接接管当前战机进行练习。名册统计本浏览器内从头打完的真人挑战。

[孤针 · 一公里外连续三炮](http://127.0.0.1:4179/?watch=aces&pilot=needle&film=1) · [并锋 · 双岚与机炮合击](http://127.0.0.1:4179/?watch=aces&pilot=forge&film=1) · [驰笺 · 借速度脱离后折返](http://127.0.0.1:4179/?watch=aces&pilot=post&film=1)

「王牌挑战」用于亲自驾驶、观看代表战和破招。自由配对请回大厅进入「赛事中心」。两个界面都能导出完整的王牌程序。想在命令行看一次重炮对吊舱，用 `node tools/duel.mjs ace:needle ace:forge 2 --map=coast`，两位会在同一开局交换位置。

[斜向来袭 · 长空座舱](http://127.0.0.1:4179/?watch=compare&decoys=horizon&approach=cross&view=cockpit&frame=1) · [叠羽交叉来袭](http://127.0.0.1:4179/?watch=compare&decoys=twin&approach=cross&frame=60) · [逐电自由飞行](http://127.0.0.1:4179/?fly=free&map=coast&jet=volt&pack=MMSLFFBB) · [夜枭和游隼的跨机对决](http://127.0.0.1:4179/?watch=duel&map=fjord&jet=volt&red_jet=wisp&blue=ace&red=hunter&pack=MMSLFFBB&red_pack=PPMMSSSS&seed=42&view=pair&frame=720) · [0.32.1 测试](docs/reports/flight-v32-1.md)

报告中的蓝色实线与红色虚线是两架飞机的真实机况。悬停看当时的比分，单击跳转，点关键时刻会从事发前三秒开始。观战按 Tab 换机，按 T 接管。想重飞蓝方逐电的翻盘，从战报里点「蓝方最大劣势」再按 T。接管后只统计自己参与的那一段，原局仍可回看。

空域半径 8.2 公里，高度上限 4,400 米，出生点不变。逐电在有余量的直线段恢复速度，飞萤偏好短弯，重载时留更多滚转时间。程序可以用 `pointer` 发送自己计算的鼠标指向，见[接口文档](BOT.md)。

### 手柄与飞行员挑战

[观战初代界鸥对夜枭](http://127.0.0.1:4179/?watch=aces&pilot=falcon&seed=7193&map=coast&frame=870&view=pair) · [初代五人的试玩入口](docs/reports/aces.md) · [十三名程序飞行员](docs/reports/pilots-13.md) · [飞行员文件与比赛预算](BOT.md)

在回放中按 Tab 切到红方夜枭，再按 T 接管挑战界鸥。接管时，剩下的内置王牌会恢复自己的历史决策。网页自编程序仍会重新加载。标准手柄可操作大厅和战机整备。驾驶前在设置里选择手柄模式，同时按下左右摇杆释放诱饵。

### 0.32.2 至 0.32.3 武器与试赛

[整备与射击](docs/PLAYING.md) · [换装对照与参数](docs/reports/armament-v32-2.md) · [五机试赛](docs/reports/cup-v32-3.md) · [程序接口](BOT.md)

猎隼适合中距离跟瞄，流光近身爆发，雷鸣蓄满打交叉，星弦贴近后连续聚焦。双岚默认和主炮一起开火，按 4 切换联动。赛后在「对局报告 → 武器明细」逐项对照两方的实际收益。内置飞行员在高处会继续跟瞄、错层避碰，游隼与夜枭根据交会条件决定选组和开火。

[看逆翎最后一发逆转](http://127.0.0.1:4179/?watch=duel&blue=hunter&red=hunter&map=pillars&seed=128&gun=stream&pack=PPMMSSSS&missile=standard&jet=raven&red_gun=heavy&red_pack=RRMSLLNB&red_missile=comet&red_jet=falcon&at=49&view=chase) · [对照这一局的武器明细](http://127.0.0.1:4179/?watch=duel&blue=hunter&red=hunter&map=pillars&seed=128&gun=stream&pack=PPMMSSSS&missile=standard&jet=raven&red_gun=heavy&red_pack=RRMSLLNB&red_missile=comet&red_jet=falcon&report=1) · [更多战例](docs/reports/cup-v32-3.md)

### 0.32.1 受击与黑视

[武器数值和逐件点评](docs/reports/armament-v32.md) · [受击实测和四段静音回放](docs/reports/flight-v32-1.md)。战果保留一行。机翼、尾翼、机身与动力舱有独立的受击声、火星和姿态反馈。个人驾驶时可在设置里开关「过载视野」。

### 0.32.0 新挂载与追弹

[整备叠羽](http://127.0.0.1:4179/?hangar=arms&pack=DDDDMSNB&missile=twin) · [隼影单挑](http://127.0.0.1:4179/?fly=duel&jet=falcon&gun=classic&pack=DDDDMSNB&missile=twin&red_jet=falcon&red_gun=classic&red_pack=MMMMSSLB&red_missile=standard&map=caldera&level=hunter&seed=346) · [看一次错拍双发](http://127.0.0.1:4179/?watch=duel&blue=hunter&red=hunter&seed=346&map=caldera&jet=falcon&gun=classic&pack=DDDDMSNB&missile=twin&red_gun=classic&red_pack=MMMMSSLB&red_missile=standard&view=trail&frame=756&rate=0.5) · [看岩鹰离架后](http://127.0.0.1:4179/?watch=duel&blue=hunter&red=hunter&seed=310&map=coast&jet=falcon&gun=classic&pack=RRMSLLNB&missile=comet&red_gun=classic&red_pack=MMMMSSLB&red_missile=standard&view=trail&frame=640&rate=0.5) · [看碎云擦伤](http://127.0.0.1:4179/?watch=duel&blue=hunter&red=hunter&seed=328&map=fjord&jet=falcon&gun=heavy&pack=MMSSNNFB&missile=nova&red_gun=heavy&red_pack=MMMMSSLB&red_missile=standard&view=trail&frame=5039&rate=0.5)

机库按机头朝向玩家时的左右顺序排列翼位。点翼位，在模型上看对应挂载。点列表中的已装弹种设为首选。「试战」优先回看本方第一次离架。观战和回放可从视角菜单选「追弹」，按 T 接管后回到驾驶镜头。详见[选择与取舍](docs/PLAYING.md#选择地图和整备)和[测试记录](docs/reports/flight-v32.md)。

### 混合挂载

[直接整备双岚](http://127.0.0.1:4179/?hangar=arms&pack=PPMMSSSS) · [隼影试战](http://127.0.0.1:4179/?fly=duel&physics=realistic&map=coast&level=hunter&seed=1237&jet=falcon&gun=laser&pack=PPMMSSSS&red_gun=classic&red_pack=MMMMSSLB) · [逐电从 10% 开始逆转](http://127.0.0.1:4179/?watch=duel&physics=realistic&map=caldera&jet=volt&red_jet=wisp&blue=hunter&red=hunter&seed=10&pack=MMMMSSLB&frame=2604&view=pair) · [整备规则与验证](docs/reports/flight-v31.md)

进入「战机整备 → 挂载」，点选预设后用 − 和 ＋ 调整。炮战方案把 4 格雨燕、2 格青隼和 1 组双岚放在同一架战机上。可以留空，也能把位置换成诱饵或加力储备。五架飞机都使用八格，主武器单独选择。确认整备才保存，试飞和试战只使用草稿。

驾驶时按 Tab 换组，4 开关双岚与主武器的联动。观战时 Tab 换飞机，T 接管。自编 Bot（自动驾驶程序）使用[同一套整备](BOT.md)。0.31 的配置可以继续使用，飞行键位、程序源码与本地曲库各自保留。

### 峡湾低飞与观战

[沿水道低飞](http://127.0.0.1:4179/?tour=fjord&frame=240&view=chase) · [贴近雪峰](http://127.0.0.1:4179/?tour=fjord&route=ridge&frame=300&view=chase) · [主动穿云](http://127.0.0.1:4179/?tour=fjord&route=cloud&frame=90&view=chase) · [六图云量实测](docs/reports/flight-v30-6.md)

霜脊峡湾的厚云移到外侧山脊，主水道和两侧雪坡留出低飞空间。云岬群岛和熔火环礁也减少了常用航线上的厚云。近处云团的颗粒与明暗也已调整，见[同机位对照图，左旧右新](docs/media/cloud-light-v306.png)。以上试飞在指定时刻暂停，点「播放」继续，按 T 自己飞。

打开[双机同框回放](http://127.0.0.1:4179/?watch=duel&physics=realistic&map=caldera&jet=volt&red_jet=wisp&blue=hunter&red=hunter&seed=10&pack=MMMMSSLB&frame=2604&view=pair)，画面停在蓝方逐电剩 10%、红方飞萤剩 76% 的时刻，点「播放」后沿用游戏声音设置。观战点「界面」可以单独关闭目标框，保留名称、距离和机况。按 H 临时隐藏，按 − 和 ＋ 逐档调速，点倍率回到 1×。

[进入大厅](http://127.0.0.1:4179/) · [选择飞行员](http://127.0.0.1:4179/?hangar=match) · [驾驶风格与对局实测](docs/reports/flight-v30-3.md)

以下试飞资料分版本记录。网页会使用当前版本重新计算，对局和帧号可能变化。

雏燕平缓转弯，游隼贴弯跟飞，夜枭喜欢利用高度差反打。换机后对战和观战说明也会变化。打开上面的回放时，蓝方只剩 6% 机况，按空格继续看，按 T 直接接管。

[襟翼入弯对照](http://127.0.0.1:4179/?tour=coast&route=flaps&frame=120) · [隼影与逐电](http://127.0.0.1:4179/?watch=duel&physics=realistic&map=coast&jet=falcon&red_jet=volt&blue=hunter&red=hunter&seed=5&frame=1704&view=pair) · [电脑对局与试飞实测](docs/reports/flight-v30-2.md)

按 F 收放机动襟翼。短时间转向更紧，放久了会持续消耗速度。在试飞里按空格播放，按 T 接管。默认全屏改到 N。设置 → 镜头 → 过载视野可关闭正负过载的边缘效果。

[五机盲飞](http://127.0.0.1:4179/?silent=1&blind=1) · [本轮机动实测](docs/reports/terrain-v350.md) · [0.30 五机试飞报告](docs/reports/flight-v30.md) · [性能图表生成方法](tools/envelope/README.md) · [机背战损对照](docs/reports/flight-v30.md#wear)

[随行定格](http://127.0.0.1:4179/?watch=duel&map=city&physics=realistic&seed=0&ending=1&shot=ride) · [单翼脱落](http://127.0.0.1:4179/?watch=duel&map=fjord&physics=realistic&jet=wisp&red_jet=falcon&blue=hunter&red=hunter&seed=2&ending=1&shot=burst) · [从出局方回看](http://127.0.0.1:4179/?watch=duel&map=city&physics=realistic&seed=3&ending=1&endView=reverse) · [雪山逆转](http://127.0.0.1:4179/?watch=duel&map=fjord&physics=realistic&jet=wisp&red_jet=falcon&blue=ace&red=ace&seed=0&ending=1&shot=hero) · [终场实测](docs/reports/flight-v29.md)

点「回看终场」，按 C 选「胜方」「出局方」或「观察」。有完整轨迹时还能选「随行」。在同一时刻换视角，能看清谁在追、何时接触和最后发生了什么。轻擦出局可以保留整机滑坠。

[组合键检查](http://127.0.0.1:4179/?silent=1&settings=keys) · [终场接触前定格](http://127.0.0.1:4179/?watch=duel&physics=realistic&map=coast&seed=1&ending=1&shot=approach) · [地图和云底](http://127.0.0.1:4179/?silent=1&hangar=maps&map=caldera) · [0.27 实测](docs/reports/flight-v27.md)

[双机正撞](http://127.0.0.1:4179/?watch=duel&bump=head&ending=1) · [擦翼定格](http://127.0.0.1:4179/?watch=duel&bump=wing&frame=181&view=observe) · [机体解体](http://127.0.0.1:4179/?watch=duel&physics=realistic&map=canyon&seed=9&ending=1&shot=burst) · [碰撞实测](docs/reports/flight-v28.md)

点[大厅右上角的歌名](http://127.0.0.1:4179/?settings=music)，分别选大厅和战斗音乐，也能导入本地音频。到[操控设置](http://127.0.0.1:4179/?silent=1&settings=control)对照四种模式。在[双机回放](http://127.0.0.1:4179/?watch=duel&map=coast&physics=realistic&seed=1&frame=646&view=observe)里按 C 打开视角选单，选「观察」后拖动环视、滚轮缩放、单击回正。结算中的「回看终场」可以定格、自由转动镜头和重播。

驾驶时用 V 循环切镜头，按住 T 观察，观战与回放里的 T 仍用于接管。多键容易冲突时在飞行设置中开启「点按保持目标视角」。拟真局按间距和云量判断视野，近处保留对手标记。在结算里点「回看终场」，可暂停并拖动慢放进度。

[满油门斜拉试飞](http://127.0.0.1:4179/?tour=coast&route=diagonal&rate=0.5) · [厚云遮挡](http://127.0.0.1:4179/?watch=duel&physics=realistic&map=coast&seed=23&frame=2680) · [终场慢放](http://127.0.0.1:4179/?watch=duel&physics=realistic&map=coast&seed=1&ending=1) · [机况对比](http://127.0.0.1:4179/?watch=duel&physics=classic&map=fjord&seed=1237&ending=1) · [实测图和版本对照](docs/reports/flight-v25.md)

敌机框和画外箭头旁显示距离、剩余机况百分比和短条。最后 30 秒在航向尺下倒数，最后 10 秒转红。结束时可跳过过场，赛后点「回看终场」重看。胜负规则和原回放接管流程保持不变。

[03 号机库](http://127.0.0.1:4179/?silent=1) · [隼影座舱回放](http://127.0.0.1:4179/?tour=coast&route=boundary&physics=realistic&frame=360&view=cockpit) · [苍鲸脚蹬联动](http://127.0.0.1:4179/?tour=coast&route=pedals&jet=orca&view=cockpit&look=pedals&frame=122) · [同帧对照图与实测](docs/reports/flight-v24.md)

座舱回放里拖动鼠标环视，单击回正。平视时回放栏在右上方，低头查看面板时移到底部。点「收起」只隐藏操作栏，按 H 隐藏整套界面。浅蓝航迹标记加了深色细边，便于在亮云中辨认。

### 隼影下半圈转向

启动游戏后，可以[半速看五点转七点](http://127.0.0.1:4179/?tour=coast&route=clock&part=clockwise&rate=0.5)，或从[第 430 帧接管](http://127.0.0.1:4179/?tour=coast&route=clock&frame=430)。白圈从机头右下方扫到左下方时，留意机翼能否顺着右滚经过倒飞。反向动作从[七点转五点](http://127.0.0.1:4179/?tour=coast&route=clock&part=counter)开始。

[18 秒完整试飞](http://127.0.0.1:4179/?tour=coast&route=clock) · [本轮同帧对照和实测](docs/reports/flight-v23-1.md) · [17 秒键鼠交接](http://127.0.0.1:4179/?tour=coast&route=handoff) · [从 W 松键处接管](http://127.0.0.1:4179/?tour=coast&route=handoff&frame=502) · [隼影自由飞行](http://127.0.0.1:4179/?silent=1&fly=free&jet=falcon)

键鼠交接试飞中看白色指向圈、机头十字和青色航迹标记。先向右横拉再下压，接着从倒飞反向拉回。键盘下压时白圈退场，松键后从当下机头重新指向。观战和回放按 T 接管，驾驶时按住 T 观察对手，按 V 循环切换镜头。

[手机横屏驾驶](docs/PLAYING.md#手机横屏驾驶)使用左摇杆和右侧油门滑杆。按住「加速」临时推满，松开恢复预设。拖动画面环视，松开镜头回正。

短按 Q / E 时，留意白色机头十字和青色航迹圈的先后变化。Shift 临时推满再加力，松开回到滚轮档位。R 装填主武器，按住 T 看对手，按住 C 自由环视。观察时仍需自行转向。相距超过 8 公里、被地形挡住或在拟真局因云量和距离失去目标时，目标视角退出。小地图用琥珀色虚线圈保留最后位置 4 秒。自编程序先看 [`view.visible`](BOT.md#visibility)。手柄在飞行设置里选用，实体设备体验待验证。

[隼影边界试飞，按 T 接管](http://127.0.0.1:4179/?tour=coast&route=boundary&physics=realistic&frame=360) · [俯视看越界](http://127.0.0.1:4179/?tour=coast&route=boundary&physics=realistic&view=top&frame=765) · [边界实测](docs/reports/flight-v22-5.md)

靠近场地外沿，会看到沿真实边界延伸的金色虚线。按当前速度和航向直飞，预计 10 秒内越界就显示距离和时间，剩 4 秒时转为橙红色。小地图上浅红色一侧为界外，青色箭头指向场内。

同一开局试飞　[低 · 雏燕](http://127.0.0.1:4179/?fly=duel&level=rookie&map=coast&physics=realistic&seed=1237) · [中 · 游隼](http://127.0.0.1:4179/?fly=duel&level=hunter&map=coast&physics=realistic&seed=1237) · [高 · 夜枭](http://127.0.0.1:4179/?fly=duel&level=ace&map=coast&physics=realistic&seed=1237)

0.22.3 的历史对照只覆盖默认隼影。0.31.0 已覆盖五机和混合整备。见[当时的三档实测](docs/reports/flight-v22-3.md)。

[分项音量](http://127.0.0.1:4179/?settings=voice) · [飞行音效与静音实测](docs/reports/flight-v22-2.md)

配乐不随告警、受损或失速自动变小。展开「飞行设置 → 分项音量」，可独立调节引擎与风声、动作与碰撞、座舱告警。引擎加入[喷气机实录](assets/flight-audio/README.md)，高速收油时风声仍跟着空速变化。

[雪峰前快速上下拉鼠标，按 T 接管](http://127.0.0.1:4179/?tour=fjord&route=ridge&frame=0) · [白圈排查和三语统一](docs/reports/flight-v22-1.md)

[满油门试飞](http://127.0.0.1:4179/?tour=coast&route=power) · [1000 公里/小时接管](http://127.0.0.1:4179/?tour=coast&route=power&frame=0) · [实测与独立试玩](docs/reports/flight-v22.md)

**换电脑继续开发**　[接手清单与当前进展](HANDOFF.md) · [首次启动](#install) · [给新会话的交接语](HANDOFF.md#可直接交给新电脑上的-gpt)

[直接驾驶隼影](http://127.0.0.1:4179/?fly=free&map=coast&jet=falcon&physics=realistic) · [连续转向和倒飞](http://127.0.0.1:4179/?tour=coast&route=bank&physics=realistic&rate=0.5) · [17 秒鼠标试飞](http://127.0.0.1:4179/?tour=coast&route=tracking&physics=realistic) · [带左翼损伤接管](http://127.0.0.1:4179/?tour=coast&route=leftWing&physics=realistic&frame=325) · [连续转向与素材审核](docs/reports/flight-v21.md)

[座舱告警设置](http://127.0.0.1:4179/?settings=voice)中可选择「标准座舱」（中文、英语、俄语）或「优香 2.0」（中文、英语、日语）。两包各 24 条，分别记忆语言，都有仅提示音选项。打开设置和切换语音包时不会自动试听。自动语音只在驾驶时启用。详见[语音包验收](docs/reports/flight-v22-4.md)。

[静音试玩](http://127.0.0.1:4179/?silent=1) · [大厅音乐栏](http://127.0.0.1:4179/?settings=music) · [红方接管练习入口](http://127.0.0.1:4179/?watch=duel&map=coast&physics=realistic&seed=1237&frame=646) · [隼影速度实测与独立试玩](docs/reports/flight-v21-1.md)

游戏内置[四首 CC0 录音](assets/bgm-masters/README.md)，普通离线版也能播放。大厅默认循环《梦之原野》，飞行、观战、回放默认轮播三首战斗曲。选图、整备、切换菜单都不打断大厅曲。对局结束时战斗音乐延续至结算，回到大厅后原曲从离开的位置继续。浏览器若拦截首次播放，点击页面或按键即可。

点右上角歌名，分别设置大厅和战斗曲目、音量及连播。战斗选单第一项可以关闭战斗音乐。试听结束或收起面板后，大厅音乐从原位置继续。「恢复默认配乐」恢复内置单曲和战斗连播，保留总开关和音量。

点「导入本地音频」可多选文件。导入只更新两个选单，保留当前选曲。展开「已导入」查看容量和文件列表，确认后移除浏览器副本。连播仅在当前歌单内进行，内置曲目、本机精选和手动导入互相独立。普通离线文件和源码不含个人曲库。

在项目根目录执行 `node tools/import-playlist.mjs "歌单路径.m3u8"` 可为已有使用权的本机音频生成清单。可追加一个包含编号、曲名和出处的 Markdown 表格路径作为第二个参数。支持相对路径的 MP3、M4A 和 FLAC，需带 `#EXTINF` 时长和标题。重启游戏服务后生效。录音保留在原目录，`music/selection.json` 保存本机索引。可在 `music/titles.json` 里按录音的 `key` 配置 `title`（双语曲名）与 `album`（出处），重新登记清单后生效。两份文件均只留在本机。本机配置了精选后，构建完执行 `node tools/personal-copy.mjs` 可单独生成仅在本机使用的 `dist/personal.html`。

大厅点「开始对战」选择难度，正常开局统一使用同一套飞行规则。自由飞行适合练习。「战机整备」可以换机和挂载，「选择地图」可以换空域。想看两架飞机交手或编写自己的飞行程序，请进「赛事中心」。对战中按 J 回看最近十秒，观战和回放按 T 接管。

[完整玩法与按键](docs/PLAYING.md) · [Bot 自动驾驶程序接口](BOT.md) · [实机照片与测试报告](docs/reports/README.md)

**制作规划**　[六页图文版](docs/editions/PLAN-2026-12-14.pdf) · [设计讨论纪要](docs/DECISIONS.md) · [下一轮计划](docs/PLAN.md) · [实测与验收清单](docs/PLAYTESTS.md) · [开发交接](HANDOFF.md)

![隼影在天柱峰林的河谷中转弯，0.16.1 游戏实机画面](docs/media/pillars-v161.jpg)

<a id="install"></a>
## 在新电脑上启动

准备好 Git、[Node.js 24](https://nodejs.org/)（运行项目工具的环境，安装包带有 npm 包管理器），以及开启图形加速、支持 WebGL 2 的桌面浏览器。原开发环境使用 Windows、Node.js 24.22.2 和 npm 11.19.1。

### Windows 快速启动

1. 用 GitHub Desktop 克隆[公开仓库](https://github.com/NFElvis/aerial-arena)，或在 PowerShell 执行下面的克隆命令。克隆后先核对版本，未发布的本地修改不会随主分支下载。已有项目先按 [HANDOFF.md](HANDOFF.md) 核对本机改动、分支和 `package.json` 的版本。
2. 进入 `aerial-arena`，双击本地的 [启动苍穹竞技场.cmd](启动苍穹竞技场.cmd)。全新克隆时脚本会联网安装依赖并打包，然后在默认浏览器打开[游戏大厅](http://127.0.0.1:4179/)。
3. 看到大厅后，可点「自由飞行」或直接进入[隼影练习](http://127.0.0.1:4179/?fly=free&jet=falcon)。再次双击脚本会检查并复用已有服务。

### 使用命令行开发

从存放项目的父目录开始。已经克隆过的项目先在仓库根目录检查 `git status -sb`，确认分支与本地改动，按[交接说明](HANDOFF.md#接手后的前五分钟)同步。已有副本无需重复克隆。

```sh
git clone https://github.com/NFElvis/aerial-arena.git
cd aerial-arena
npm ci
npm run dev
```

`npm ci` 按 [package-lock.json](package-lock.json) 安装固定版本的依赖。`npm run dev` 构建一次并启动本机服务。看到 `AERIAL ARENA http://127.0.0.1:4179/` 后，在浏览器打开该地址。PowerShell 如果阻止执行 `npm.ps1`，将命令中的 `npm` 换成 `npm.cmd`。

- **修改源码后**，在另一个终端执行 `npm run build`，然后刷新游戏页面。服务每次都读取最新文件，当前没有自动构建或热更新。
- **停止前台服务**，在运行 `npm run dev` 或 `npm start` 的终端按 Ctrl+C。Windows 双击启动器使用后台服务，关闭浏览器后仍会保留。
- **离线游玩**，构建后双击 `dist/index.html`，也可以只把这个文件复制到其他电脑。根目录 [index.html](index.html) 是构建模板。仓库不提交生成的 `dist/`。
- **公开试玩预览**，执行 `npm run build:site` 和 `npm run preview:site`，打开 [4189](http://127.0.0.1:4189/)。`dist-public/` 需与其中的静态音频一起使用。[两种版本的差异与署名](docs/PUBLIC-SITE.md)。
- 浏览器保存的自编程序和偏好只在原浏览器及对应地址生效。如需带走自编程序，请按[交接说明](HANDOFF.md#新电脑先看这里)在「赛事中心 → 编写程序」里分别复制程序 A、B。普通上局回放只保存在本次页面内存中。裁判试赛可以另存 `.sortie.json`，换机时请一并保留对应离线网页和比赛记录。

## 快速体验

下面的链接由本机服务提供。每个链接只配置当前场景。

| 场景 | 可以检查什么 |
| --- | --- |
| [自由飞行](http://127.0.0.1:4179/?fly=free&map=coast&jet=falcon) | 鼠标指向、油门保持、机身俯仰、环视 |
| [斜下拉半速回放](http://127.0.0.1:4179/?tour=coast&route=tracking&part=diagonal&rate=0.5&physics=realistic) | 比较机头十字、指向白圈与实际航迹，按 T 接管 |
| [熔火环礁开局 10](http://127.0.0.1:4179/?watch=duel&physics=realistic&map=caldera&jet=volt&red_jet=wisp&blue=hunter&red=hunter&seed=10&pack=MMMMSSLB&frame=2604&view=pair) | 双方都是游隼，按 T 从劣势接管逐电 |
| [天柱峰林对局](http://127.0.0.1:4179/?fly=duel&map=pillars&jet=falcon&red_jet=volt) | 弯谷、山体遮挡、地形小地图 |
| [电脑对决](http://127.0.0.1:4179/?watch=duel&map=pillars&jet=falcon&red_jet=volt&physics=realistic) | 按 2 看双机全局、Tab 换观察对象、T 接管 |
| [机库近景](http://127.0.0.1:4179/?hangar=jets&jet=falcon&pose=detail) | 拖动旋转，滚轮缩放，查看座舱和蒙皮 |
| [高速伴飞慢放](http://127.0.0.1:4179/?tour=coast&route=speed&jet=volt&view=escort&quality=2&rate=0.25) | 机翼凝结、加力和镜头运动 |

默认 **W 俯冲、S 拉起、按住 A/D 滚转、Q/E 偏航**，滚轮调节并保持油门。驾驶时左右方向键默认空出，回放时仍可用它们逐帧查看。驾驶时按住 C 环视，按 L 或点右上角按钮锁定鼠标，Esc 释放并暂停。详见[操作速查](docs/PLAYING.md#操作速查)。

## 项目架构

游戏运行在浏览器中。Node.js 用来安装依赖、检查类型、构建、测试和提供本机网页。当前没有联网对战服务器、数据库或需要配置的密钥。

```text
输入或飞行程序 → Action（本步操作）
                      ↓
                 core.step → Match（对局状态） → 帧记录与回放
                      ↓                            ↓
                   interpolate（平滑相邻帧，供显示）
                      ↓
             View 画三维场景 · Hud 画仪表 · Sound 合成声音
```

| 入口 | 负责的内容 |
| --- | --- |
| [裁判](src/contest.ts) · [规则](src/contestRules.ts) · [观察](src/contestView.ts) · [指令](src/programAction.ts) | 入场、比赛时钟、分席执行、合法输入与判罚 |
| [赛程](src/contestSeries.ts) · [记录](src/sortie.ts) · [试赛界面](src/contestPanel.ts) | 换座、补赛与计分、记录导入导出和只读复现 |
| [赛事解说](docs/TOURNAMENT.md#赛事解说) · [选句](src/commentary.ts) · [本机语音](src/announcer.ts) | 按实际战术事件和播放时间安排字幕，观众可主动开启本机中文语音 |
| [节目编排](src/airEdit.ts) · [转播机位](src/airCamera.ts) · [辅助图形](src/airGraphics.ts) | 空白段提速、长焦和反拍、局后回看、航迹与机况走势 |
| [导播脚本](src/broadcast.ts) · [转播画面](src/broadcastDesk.ts) · [连播](src/cupCast.ts) | 交战取景、字幕与局间战报，按实际座次连续播放 |
| [锦标赛](src/tournament.ts) · [赛程执行](src/cupRunner.ts) · [存档](src/cupArchive.ts) · [精选](src/cupMoments.ts) | 赛制与排名、逐局提交、录像与收藏 |
| [观战选人](src/watchLobby.ts) · [程序与整备](src/watchRoster.ts) | 同一名单配置自由观战或裁判试赛，导入程序只留在本页 |
| [机库](src/parking.ts) · [停机坪](src/bay.ts) · [机场外景](src/airfield.ts) | 展示战机、地坪反射和门外立体场景 |
| [模型邀请赛](tools/invite.mjs) · [工具目录](tools/invite/) · [回归测试](tests/invite.test.mjs) | 0.35.1 冻结、按席计时、同源试飞、中场互练、匿名回放和独立复核 |
| [批量裁判](tools/referee.mjs) · [独立试赛](tools/qualify.mjs) · [陪练服务](tools/coach-server.mjs) | 无画面演算、赛后复核以及历史试跑选手包 |
| [名册与整备](src/challengers.ts) · [常驻模板](examples/challenge/flight.template.js) · [旅者](examples/challengers/voyager.pilot.js) · [命令行读取](tools/builtin-pilot.mjs) | 八名常驻共用驾驶模板，竞技王牌读取完整参赛程序。常驻换边评测见[赛程工具](tools/challenge-review.mjs) |
| [src/aceBay.ts](src/aceBay.ts) · [src/aceMatch.ts](src/aceMatch.ts) · [src/aceReplay.ts](src/aceReplay.ts) · [src/acePaint.ts](src/acePaint.ts) | 名册、个人战绩、双程序回放、接管和机身标识 |
| [src/main.ts](src/main.ts) · [index.html](index.html) · [样式](src/style.css) | 大厅、设置、开局、地址参数、对局时钟、暂停和接管 |
| [src/core.ts](src/core.ts) · [五机驾驶](src/fleetPilot.ts) · [驾驶风格与机型标定](src/pilotProfile.ts) · [机动襟翼](src/flaps.ts) · [机型](src/fleet.ts) · [配置](src/catalog.ts) | 每秒 60 步的固定模拟、内置飞行员、状态与结束条件 |
| [src/aero.ts](src/aero.ts) · [src/flight.ts](src/flight.ts) · [src/separation.ts](src/separation.ts) | 拟真飞行的气动力、过载与辅助操控，经典转向、速度预警和双机接触后的分离 |
| [刚体运动](src/rigidBody.ts) · [机体参数](src/airdata.ts) · [部件损伤](src/damage.ts) | 三轴运动、操纵力矩、部件耐久与性能变化 |
| [试飞对照页](src/flightLab.ts) · [记录](docs/reports/flight-v18.json) · [试飞脚本](tools/flight-compare.mjs) | 0.18.0 存档。当前操控测试使用 [handoff-review.mjs](tools/handoff-review.mjs) 和 [pointer-run.mjs](tools/pointer-run.mjs)，构建和游玩无需外部仓库 |
| [横屏限制](src/landscape.ts) · [触控](src/touchFlight.ts) | 手机横屏入口、转屏暂停与恢复、摇杆、保持油门、独立环视和战斗按钮 |
| [导弹尾焰](src/missileExhaust.ts) · [追弹镜头](src/trailView.ts) | 喷口、点火和熄火、双弹跟拍与撞击收镜 |
| [输入](src/controls.ts) · [鼠标指向](src/steering.ts) · [按键](src/bindings.ts) · [锁鼠](src/mouseLock.ts) | 将操作转换成飞行输入，处理控制权切换、油门恢复和自由观察 |
| [手柄](src/gamepad.ts) · [目标视角](src/targetView.ts) | 选择标准设备、等待回中、处理临时油门和长按 Y。目标镜头与模型读取同一帧，失去视线后回到原视角 |
| [整备规则](src/payload.ts) · [库存](src/stores.ts) · [开火与离架](src/armament.ts) · [挂载界面](src/packEditor.ts) · [评测](tools/pack-review.mjs) | 可用卡片、八格校验、数量与首选、耗尽和重飞、换边对照 |
| [视野](src/sight.ts) · [程序协议](BOT.md#visibility) | 可见状态、最后位置、由可见运动估算的转弯与回放快照 |
| [对局显示](src/duelHud.ts) · [终场过场](src/duelEnd.ts) | 机况标签、最后 30 秒、终场镜头取帧与到时比较 |
| [空中碰撞](src/separation.ts) · [终场镜头](src/finaleCamera.ts) · [解体演出](src/wreckage.ts) | 双机接触与部件损伤、镜头避障和可回拨的模型残片 |
| [赛后复盘](src/debrief.ts) · [战报样式](src/debrief.css) | 机况曲线、关键时刻、逐帧定位、接管后的分段统计 |
| [终场导播](src/finishStory.ts) · [出局姿态](src/aftermath.ts) | 追击、反向观察、随行、胜方飞越与最后一帧之后的画面 |
| [视角表](src/replayTools.ts) · [选择菜单](src/reviewMenu.ts) · [拖动观察](src/reviewLook.ts) | 观战、整局回放与终场的选单、视角恢复与缩放 |
| [地形](src/terrain.ts) · [地图](src/regions.ts) · [峰林](src/pillars.ts) · [碰撞](src/projectiles.ts) | 共用的地形高度、场景障碍和接触判定 |
| [机身](src/hulls.ts) · [喷口](src/nozzles.ts) · [涂装](src/finish.ts) · [舵面](src/surfaces.ts) | 后机身沿喷口轮廓收束，近远景和尾焰共用喷管尺寸。[五机机尾与旅者涂装复查](docs/PLAYTESTS.md#五机机尾与旅者涂装) |
| [内埋主武器](src/primary.ts) · [炮位](src/gunMount.ts) · [火光与曳光](src/gunFlash.ts) · [挂架](src/pylons.ts) | 五机按实际机肩曲面装配，[预览](src/gunPreview.ts)用独立试射样本。首段光迹衔接模型与记录，命中始终由原始模拟决定 |
| [空域显示名](src/venues.ts) · [选图](src/arenaPicker.ts) | 各入口按地图编号读显示名，不改裁判的整备与地形目录 |
| [视图](src/view.ts) · [世界](src/world.ts) · [战机](src/jet.ts) · [环境光](src/radiance.ts) | Three.js（三维渲染库）绘制环境和机体，按当前视点更新光照 |
| [镜头](src/chase.ts) · [俯视](src/overhead.ts) · [仪表](src/hud.ts) · [提示](src/warning.ts) | 视角与二维信息层 |
| [边界预报](src/boundary.ts) · [飞行标线](src/boundaryFence.ts) · [俯视标注](src/mapHud.ts) | 估算沿当前航迹越界的距离和时间，在飞行画面与地图上标出同一条圆弧 |
| [音效](src/sound.ts) · [分项音量](src/mixer.ts) · [短音](src/impactAudio.ts) · [后台准备](src/effectWorker.ts) · [曲库播放](src/localPlayback.ts) | 飞行与回放中的声场、独立配乐和声音设置 |
| [主界面音乐栏](src/hangarMusic.ts) · [战斗配乐与本地导入](src/librarySettings.ts) | [内置歌单](src/featuredMusic.ts)与个人曲库分组，分别记住主界面和战斗曲目与音量 |
| [公开资源](tools/public-site-assets.mjs) · [配乐构建](tools/soundtrack.mjs) · [本机告警](src/localCockpitVoices.ts) | 分开提供单文件与静态站点，公开版仅内置中英文告警 |
| [涂装](src/livery.ts) · [场景动态](src/landscapeMotion.ts) · [引擎声](src/engineAudio.ts) | 机型标志、地图中的运动细节和飞行音效 |
| [试飞](src/tour.ts) · [预演](src/exhibition.ts) · [插值](src/interpolate.ts) | 可复现航线、指定时刻的对局和流畅回放 |
| [程序入口](src/runtime.ts) · [后台线程](src/worker.ts) · [脚本环境](src/brain.ts) | 在独立线程中用 QuickJS（嵌入式脚本解释器）运行 `pilot(view)`，每秒决策 10 次 |
| [tools/build.mjs](tools/build.mjs) · [版本显示](tools/web-version.mjs) · [tools/serve.mjs](tools/serve.mjs) | 用 esbuild 打包代码，用 sharp 压缩图片。把页面、脚本、示例和图片合并进 `dist/index.html`，服务仅监听本机 |

[assets/](assets/) 只放构建输入和美术说明。[examples/](examples/) 收录网页示例、初代王牌、现役程序模板与其他测试选手。[tests/](tests/) 放自动化测试和统计脚本。[tools/](tools/) 放打包、启动及批量验证工具。[docs/](docs/) 放玩家指南、实机素材和历史报告。

## 验证与排错

在项目根目录运行。用 `node tools/tracking.mjs` 查看横拉回弹、斜拉轨迹和连续反打。用 `node tools/pointer-run.mjs --full` 复查五机的 1,280 组鼠标输入。用 `node tools/encounters.mjs --review` 跑 540 场双隼影，附加 `--json` 输出逐局记录。旧的 `--standard` 和 `--standard --holdout` 仍分别跑 120、60 场。用 `node tools/flight-lab.mjs --axes` 复查滚转和右转下压。旧版 `node tools/turns.mjs` 仍测经典规则。

```sh
npm run check
npm test
npm run build
npm run duel -- examples/pilot.js examples/rival.js 2 --map=pillars --physics=realistic
```

最后一行在命令行跑两局并交换双方位置，输出胜负与时长。`node tools/valley.mjs` 可复现[群岛和峰林的 60 场对比](docs/reports/flight-v14.md)。

| 现象 | 处理 |
| --- | --- |
| 浏览器提示 `ERR_CONNECTION_REFUSED`（连接被拒绝） | 先双击启动器或运行 `npm run dev`，等到终端显示服务地址。 |
| 提示找不到 `dist/index.html` 或返回 503 | 先在根目录运行 `npm ci` 和 `npm run build`。`npm start` 只负责提供已构建的文件。 |
| 4179 端口被占用 | 若已有游戏服务，刷新页面即可。需要并行验证时，在 PowerShell 设置 `$env:PORT = "4180"` 后运行 `npm run dev`，再打开 [4180 端口](http://127.0.0.1:4180/)。 |
| 启动器报告端口返回了其他内容 | 用另一个端口启动当前副本。启动器会核对响应是否和本地构建一致。 |
| 画面黑屏或鼠标无法锁定 | 用独立的 Chrome 或 Edge，打开图形加速。让游戏处于前台，按 L 或点右上角的锁定按钮。也可将鼠标移到画面中心，先在窗口内操控。 |

继续开发时，请读 [HANDOFF.md](HANDOFF.md)。里面列出了当前已完成的阶段、需要保留的操控行为、未解决问题和适合修改各模块时使用的测试。
