## 这次在 WSL 中独立开发

在放置 arena.mjs 的专用空目录执行命令。只需 Node.js 22 或 24，推荐 24，无需 npm install。命令相对于 arena.mjs 所在目录解析。所有名字区分大小写，驾驶程序和配置使用同一目录中的普通文件。保留默认接口，驾驶脚本本身须为同步、独立的 JavaScript，开发工具另行编写。

```sh
node arena.mjs start
node arena.mjs status
node arena.mjs check
node arena.mjs practice all 1001 1 150
node arena.mjs trace city 1010 1 90
node arena.mjs note "这里写一条可公开的实测记录"
node arena.mjs submit
node arena.mjs pack
```

- start 释放资料并开始一小时，重复运行不会重置。若对话中断，继续用原文件夹和原时钟。打开文件、编辑、试飞和等待都计时。
- check 用当前 team.json 检查装配、接口与六图换边各两秒，不算交卷。submit 会先做同一检查，通过后保存完整版本。最后有效卷按提交时间选取，失败不会覆盖。截止后只能导出。按当前时间预算提前交卷。
- practice 后依次是地图或 all、首个开局号、每图开局数、每局上限秒数、对手方案、本队方案。默认 all 1001 1 150 auto team.json。每个开局双方互换红蓝。all 依地图列表顺序逐图递增编号。trace 参数相同，但限单图单开局，含轨迹。轨迹各行是模拟步、红1、蓝1、蓝2、红2和事件。各机字段是 x、y、z、空速、机况、目标下标。
- auto 是内置陪练。要和旧版比，先另存旧版 JS 和配置，旧配置 pilots 必须引用那份旧程序。例如 node arena.mjs practice all 3101 3 150 old.json team.json。
- 多套方案可写成 JSON 数组，例如 [{"name":"one","own":"team.json","vs":"auto","map":"all","seed":1001,"count":1,"seconds":150}]，执行 node arena.mjs batch plan.json。程序按启动时的源码快照运行，控制台显示摘要和记录路径。结果含本队视角的 score、side、seed、逐机伤害和武器贡献。使用不同开局重复验证。单批至多 12 万局，累计不限。自动并行，环境变量 ARENA_WORKERS 可自行设置线程数。长实验可在终端后台运行，不要等到截止才提交。
- 请保留 notes.md。pack 会打包最后有效卷、该版说明、试飞记录、阶段手记与版本，生成 Opus56-return.zip。它不会自动提交未保存的修改。只需交回这个文件。记录和比赛资料中不要写入账户信息、密钥或私人思维过程。
