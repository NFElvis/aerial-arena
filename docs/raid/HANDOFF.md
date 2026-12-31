# 第二期开发交接 · 最后一课 R6「余烬」

> 当前王牌开发工作请转到 [R9 试玩与交接](R9.md)。下文保留 R6 的构建与基线数据。

**王牌战可以试玩，巨兽仍独立开发。** 本次游戏代码到 [`691bd6c`](https://github.com/NFElvis/aerial-arena/commit/691bd6cd21372fc34d1e61a606c21961aacbd7fd)。后续交接提交只更新文档。当前支持本地单机、带一至两名电脑僚机、程序编队训练、多机回放和接管。网络联机、第二期正式收卷与计分尚未交付。

| 你要做什么 | 从哪里开始 |
| --- | --- |
| 试玩、录制或继续开发余烬 | [`lead/raid-core`](https://github.com/NFElvis/aerial-arena/tree/lead/raid-core)，按下文运行 R6 |
| 做陆上「行岳」或空中「长昼」 | 读[协作者开工说明](START.md)和[任务板](WORK.md)。从 [`integration/raid-r2`](https://github.com/NFElvis/aerial-arena/tree/integration/raid-r2) 新建任务分支，分别交回 A、C。已有任务分支继续保留 |
| 复核、接入巨兽 | 主负责人按[合并清单](INTEGRATE.md)审查，单独试合。共享分区接口见 [R2](R2.md)。交稿目标仍是 `integration/raid-r2` |
| 复现首届比赛 | 保留 [`main`](https://github.com/NFElvis/aerial-arena/tree/main) 和 [原始比赛材料](../../cups/01/)，与第二期开发分开 |

## 新电脑跑起来

拿到成品文件夹可直接双击「最后一课.html」。从 GitHub 下载的是源码，先装 Git 和 Node.js 24，在准备存放项目的目录打开 Windows PowerShell，执行以下命令。已有其他分支时使用独立目录，保留正在做的工作。

```powershell
git clone --single-branch --branch lead/raid-core https://github.com/NFElvis/aerial-arena.git aerial-arena-r6
Set-Location aerial-arena-r6
git status -sb
node -v
npm.cmd ci
node tools/raid/build.mjs --r6
Start-Process -FilePath (Resolve-Path 'dist/raid-r6/index.html').Path
```

页面应显示「R6 / 最后一课」。双击生成的 `dist/raid-r6/index.html` 也能离线玩。**无参数的 `build.mjs`、`kit.mjs` 和源码 `train.mjs` 默认 R1，`intercepts.mjs` 默认 R5。** 给网页和练习包加 `--r6`，给命令行模拟加 `--rules R6`。普通游戏的 `npm run build` 有自己的入口。

- **亲自打**　选「王牌 → 双机 → 驾驶出击」。用 1、2、3 指挥僚机进攻、掩护、分进。按 P 暂停，切到观战后可按 T 接管。每局上限 150 秒。
- **快速看三幕**　「战斗录像」里有单机 7116、双机 7109、三机 7112。可换机、换镜头和拖动时间轴。录制玩家体验时用跟机主画面，保持光电小窗关闭再看第三幕。驾驶时可按 I 切换小窗。
- **试听和录制**　右上角「音轨」可切换配音、音乐和出击前镜头。用正常入口录制，按 M 切换总声音。R6 的 13 条中文配音和三段配乐随网页打包。旧版系统语音缓存可选，干净环境下旧场次可能只有字幕。

## 这一版要保住什么

1. 对手只叫「余烬」。他教过第一代飞行程序，退役后亲自迎战。用交会、失去僚机、命中和反击触发短句。旧文档或旧录像中的称呼属于历史版本。延续老教官的沉着和威胁感，减少需要观众另记的人名。
2. 三幕分别突出高速交会、近距缠斗、脱离后折返迎头截击。末幕从驾驶视角应能看见翼尖航迹、贯星锁线与弹道波痕，躲过后能抓住散热间隙还击。保留普通飞机的惯性。
3. 断层空爆在预警第一步固定爆点，3 秒后引爆，半径 35 米，中心间距至少 145 米。平飞可按住 S 拉起，或将鼠标明显移到一侧，保持转弯。绿色「航线已避开」按当前速度方向预测，折返仍会受伤。详见[空爆对照与局限](R6-空爆对照.md)。
4. 程序可从 `view.bursts` 立即读取爆点。`warning.ticks` 是距发射的步数，`bursts[].ticks` 是距引爆的步数，每秒 60 步。录像保存输入和校验值，改判定时保留旧版重算路径，改了模拟结果要考虑新规则版本。

## 选手怎么练

在源码根目录运行以下两条，生成一份可独立带走的练习包，再用示例长机、僚机从开局 7100 练十局。

```powershell
node tools/raid/kit.mjs --r6
node dist/raid-practice-r6/tools/raid/kit-launch.mjs 10 7100
```

把整个 `dist/raid-practice-r6/` 复制给选手。装好 Node.js 24 后即可离线使用。改 `选手/长机.js` 和 `选手/僚机.js`，双击「一键练习10局.cmd」或「一键练习100局.cmd」。这两个按钮默认从 2401 开始。打开「练习记录」下新生成的战报，将同目录的 `首局.raid.json` 导入 R6 对照。每批都有两份程序快照。练习成绩只供本地比较。

要在源码树直接跑一百局并保留首局录像，可使用以下命令。参数说明见[选手练习](选手练习.md)，示例中的旧规则要按本次目标选择。

```powershell
node tools/raid/train.mjs --rules R6 --team 2 --boss ace --games 100 --workers 2 --seed 9100 --pilot1 examples/raid/leader.js --pilot2 examples/raid/wing.js --out .cache/r6-practice.json --replay 9100 --save .cache/r6-9100.raid.json
```

## 改哪里

| 工作 | 主要文件 |
| --- | --- |
| 共用模拟、胜负、分区和录像校验 | [sim.ts](../../src/raid/sim.ts)、[zones.ts](../../src/raid/zones.ts)、[tape.ts](../../src/raid/tape.ts)、[types.ts](../../src/raid/types.ts) |
| 余烬机动、末幕截击和武器 | [relicTactics.ts](../../src/raid/relicTactics.ts)、[intercept.ts](../../src/raid/intercept.ts)、[relicWeapons.ts](../../src/raid/relicWeapons.ts)、[escape.ts](../../src/raid/escape.ts) |
| 驾驶、画面提示与机体 | [main.ts](../../src/raid/main.ts)、[human.ts](../../src/raid/human.ts)、[hud.ts](../../src/raid/hud.ts)、[aceModel.ts](../../src/raid/aceModel.ts) 和同目录 `aceModel01*.ts`、[lanceWake.ts](../../src/raid/lanceWake.ts) |
| 台词、音乐、混音 | [channel.ts](../../src/raid/channel.ts)、[emberScore.ts](../../src/raid/emberScore.ts)、[音频成品](../../assets/raid/ember/)。调整台词要同步录音、键名和触发条件，构建无需合成服务或私有声线 |
| 构建、批量模拟、练习包和检查 | [工具目录](../../tools/raid/)、[测试目录](../../tests/raid/)。改源码再生成 `dist/`。个人录像、缓存、凭据和声音续作材料留在本地 |

历史节点依次为 [R2 共享模拟](R2.md) `ec5ab8b`、[R3 专武](R3.md) `6f64853`、[R4 变翼与三幕](R4.md) `83ed129`、[R5 迎头决战](R5.md) `d9ceaf9`、[R6 空爆、配音与配乐](R6.md) `691bd6c`。R1 的独立入口在[历史说明](README.md)。

## 复测清单

**交接时的实测记录**　在 Windows、Node.js 24.22.2 的干净副本中，`691bd6c` 通过 118 项测试，首届上下半场各 8,640 场原档核验通过。R6 新页面无需旧配音缓存，浏览器读到 13 条配音，三幕音乐按顺序切换，三场内置录像均进入回放。独立包用示例双机跑完 7100 至 7109，生成战报、程序快照与首局录像。此处是该提交的核对结果，后续变更需要重新验证。

**先跑工程检查。** 在已审阅的仓库根目录运行。首条包含类型检查、R1 至 R6 页面和练习包、引擎一致性、协作工作台、模拟测试和首届原档。后两项可单独复查空爆。

```powershell
node tools/raid/verify.mjs
node --test tests/raid/escape.test.mjs
node tools/raid/escape.mjs .cache/escape-r6.json
```

**再看难度。** 下列命令对三种人数使用相同的 7100 至 7135 号开局。记录新结果时写清提交、难度、人数和配置。不要把测试开局当作独立评估样本。

```powershell
foreach ($size in 1,2,3) {
  node tools/raid/intercepts.mjs --rules R6 --team $size --boss ace --games 36 --workers 3 --seed 7100 --out ".cache/r6-$size.json"
}
```

| R6 内置程序，王牌难度 | 通关 | 打到时限 | 平均战斗时长 |
| --- | ---: | ---: | ---: |
| 单机 | 14 / 36 | 6 | 102.77 秒 |
| 双机 | 19 / 36 | 7 | 105.76 秒 |
| 三机 | 31 / 36 | 2 | 96.50 秒 |

这 108 局测的是内置程序。示例长机和僚机、真人驾驶都可能出现不同结果。三机通关率较高，下一轮先换一批开局，检查余烬能否拆散编队，再决定是否调整火力。单机和双机优先看玩家能否读懂预警、做出规避并找到反击机会。

**最后看浏览器。** 以下三项需另跑。使用已安装的 Chrome 和 Playwright（控制测试浏览器的工具）。如没有 Playwright，可按第一行单独安装在本地缓存中。若 Chrome 装在其他目录，调整对应路径。明确指定 R6 页面，驾驶脚本默认会找 R4。

```powershell
npm.cmd install --prefix .cache/raid-browser --no-save --no-package-lock playwright
$env:PLAYWRIGHT = (Resolve-Path '.cache/raid-browser/node_modules/playwright').Path
$env:CHROME = (Resolve-Path "$env:ProgramFiles\Google\Chrome\Application\chrome.exe").Path
$env:RAID_HTML = (Resolve-Path 'dist/raid-r6/index.html').Path
$env:RAID_SHOTS = ".cache/seat6-$(Get-Date -Format yyyyMMdd-HHmmss)"
node tests/raid/ember-browser.mjs
node tests/raid/ember-audio.mjs
node tests/raid/relic-flight.mjs 7102 7103 7120 7141
```

第一项查三幕切歌、配音加载和回放。第二项导出 55 秒混音样带，省略引擎与武器声。第三项用浏览器输入模拟驾驶。自动测试不能替代真人对手感、带引擎声时的对白清晰度以及实际录屏帧率的判断。

## 给下一位主负责人

> 请接手苍穹竞技场第二期王牌战。先检查当前工作目录、分支和未提交改动，读根目录 AGENTS.md、docs/raid/HANDOFF.md 和 docs/raid/R6.md。王牌战继续用 lead/raid-core，先复现 R6 再改。优先从驾驶视角检查空爆出口、第三幕迎头威胁、配音与武器声的平衡，再用独立开局复核三机难度。行岳和长昼由协作者独立交付，按 docs/raid/INTEGRATE.md 审核接入。保留原有回放和首届比赛材料，报告哪些已经实测，哪些仍需真人验证。
