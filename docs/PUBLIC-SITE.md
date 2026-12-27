# 苍穹竞技场 · 公开试玩构建

本页适用于 0.35.5。两种页面共用飞行、裁判代码和[内置歌单](../src/featuredMusic.ts)，输出位置、音频加载方式和座舱告警不同。执行构建或本机预览都不会发布网站。

**分享前请分清文件。** 仓库根目录的 `index.html` 只提供页面模板。下面两种成品都把游戏逻辑和内置王牌程序交给浏览器执行，拿到网页的人可以读取这些内容。办文件赛时，只给每位选手分发对应的席位压缩包，限制参赛工具只能访问本席的 `Work`，详见[办赛手册](../tools/duet/README.md)。个人版 `dist/personal.html`、比赛工作区和 `versions/` 目录只留在本机。

## 在本机预览

安装 Node.js 24。在仓库根目录首次打开时用 `npm ci` 安装锁定依赖。Windows 若遇到脚本执行限制，用 `npm.cmd` 代替 `npm`。

| 想要的版本 | 构建 | 本机启动 | 输出文件 |
| --- | --- | --- | --- |
| 双击运行、平时开发 | `npm run build` | `npm start` 后打开 [4179](http://127.0.0.1:4179/) | `dist/index.html`，七首配乐嵌入单文件 |
| 公开试玩预览 | `npm run build:site` | `npm run preview:site` 后打开 [4189](http://127.0.0.1:4189/) | `dist-public/index.html` 和 `dist-public/media/bgm/`，七首按需加载 |

两个服务都只监听本机。停止服务可在对应窗口按 Ctrl + C。改代码后重新构建并刷新，两个目录可以并存。原分支的 `npm run build -- --public-sites` 仍可用，现写入 `dist-public/`。公开版需要和音频文件一起通过同站点的 HTTP 或 HTTPS 地址加载，支持部署到子目录。发布时只取这里列出的文件，保留相对位置、文件名大小写及页面里的署名。首页不需要额外的说明页。

<a id="cup01"></a>
## 是否带第一届苍穹杯挑战

| 构建命令 | 挑战模式 | 输出 |
| --- | --- | --- |
| `npm run build` 或 `npm run dev` | 默认包含 | `dist/index.html` |
| `npm run build -- --no-cup` | 关闭 | `dist/index.html` |
| `npm run build:site` | 关闭 | `dist-public/` |
| `npm run build:site -- --with-cup` | 开启 | `dist-public/` |

挑战只使用 [第一届公开档案](../cups/01/) 中的 20 份交卷、两轮成绩和相关图像资源。[构建脚本](../tools/sky-cup-assets.mjs)会校验程序、机型、涂装和立绘，随成品保留来源与许可。使用新模拟内核时默认跳过不兼容的旧赛，显式要求加载不兼容的版本会报告错误。

网页试玩包继续使用原有的独立音频清单。开启挑战后按 `npm run preview:site` 的正常流程启动，打开[网页试玩版的名册](http://127.0.0.1:4189/?hangar=sky)。这些命令只生成或预览文件。

## 试听与素材

- 两版首次打开或点「恢复默认配乐」后，大厅从《天际线》开始轮播两首，战斗从《终点》开始轮播五首。升级保留用户已选的播放开关、音量和曲目。浏览器阻止自动播放时，在页面上操作一次。测试用的 `silent=1` 入口不会自动出声。
- 大厅音乐栏中可展开「配乐署名」。[七份录音的来源与授权](../assets/bgm-masters/README.md)和[校验值](../assets/bgm-masters/SHA256SUMS)随代码保存。发视频时记得为使用的曲目按原发布页要求署名。使用 Scott Buckley 的曲目时，把作者、具体曲名、原始发布页与 [CC BY 4.0 许可](https://creativecommons.org/licenses/by/4.0/)写在视频简介中。
- 公开版只内置中、英两组，各 8 条告警。[公开素材目录](../assets/public-site/)中有录音和校验表。语音由原分支用 Kokoro 系列模型预先制作。机库外是现有的三维机场，分支归档的旧背景图不嵌入页面。
- 「设置 → 声音 → 导入本机告警」识别已获授权的语音目录。语言子目录支持 `zh`、`en`、`ru`、`yuuka/zh`、`yuuka/en`、`yuuka/ja`。每组有 `pull-up.mp3`、`over-g.mp3`、`locked.mp3`、`incoming.mp3`、`altitude.mp3`、`angle.mp3`、`traffic.mp3` 和 `engine.mp3`。每条 512 到 24,576 字节，0.05 到 6 秒，最多双声道。导入前先检查所有组，成功后只存当前浏览器。也可在原处移除本机告警。浏览器需要支持选择文件夹及本地数据库。
- 个人精选目录、手动导入以及第三方告警不会随公开构建输出。本地开发服务的个人歌单接口不会出现在公开预览服务。不要把自己的 `music/`、私有录像、旧网页或整个工作目录当成站点上传。
- 霓湾新城沿用原始地形资料，选图卡和「声音 → 分项音量」保留署名。原始数据和项目改动见[地形记录](reports/harbour-v340.md)。

## 复核

在根目录执行 `node --test tests/public-build.test.mjs tests/local-cockpit-voices.test.mjs tests/library.test.mjs`。检查单文件内嵌的录音和公开版七个静态文件与原档逐一相符，公开预览支持分段读取。核对两个页面的默认曲与连播顺序。公开版不应请求 `/flight-music/`，也不能打包个人清单。选择地图时只在城市图显示地形来源。交接整届比赛时另存网页与提交编号。正式对局复核仍按[裁判文档](COMPETITION.md)进行。
