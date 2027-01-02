# R15B 双机邀请测试 · 参赛说明

每队两机，单轮循环。另三支固定陪测队单列战绩。每对在六个战区各一个未知开局，红蓝互换，共 12 局。开局号不开放。每局上限 150 秒，先全歼敌队获胜，到时看双方剩余机况总和。平局各半分，胜 1，负 0。驾驶程序异常判该队本局负，双方同一决策时刻均出错时均为零。主机超时原样重试一次，仍故障由主办人核查。战术、通讯、是否使用同机型不额外计分。

同一张图双方换边采用同一份提交。可按地图预设，不按对手身份换程序。驾驶员每局每机单独初始化，用公开观察 v 控制自己的飞机。不得利用私有信息、通过载入其他脚本或测试框架逃离隔离。没有任何额外的助手或隐藏的战术任务。

## 文件

- team.json 必须有 default，可选 maps，地图键只用 coast、canyon、fjord、city、caldera、pillars。未单独指定的地图使用 default。每个地图值必须是完整方案，不能只写有变化的字段。
- 方案写成 {"entry":"cruise","kits":["falcon:classic:MMMMSSLB:standard","falcon:classic:MMMMSSLB:standard"],"pilots":["main.js","main.js"]}。两项分别为长机、僚机。每架可选不同机型、武备和程序。装配格式 机型:主炮:八位挂点[:首选导弹]。entry 使用 cruise、cover、pincer 或 trail。
- 只能在本席根目录读写，文件名以英文字母开头，之后最多 45 个英文字母、数字、下划线或短横线，扩展名 .js、.py、.json、.txt、.csv 或 .md。每个正式驾驶脚本至多 32768 个字符，完整独立定义同步函数 pilot(v)，不要导入模块。实验脚本不受驾驶长度限制，单文件写入最多 400 万字符。参赛资料只读。请把最终配置保存到 team.json，实际提交只包含它引用的程序和方案。

## 工具

工具名末尾为 list、read、write、replace、arena。不同客户端可能显示为 arena_read 或 mcp__arena__read 等。参数均为 JSON。通过 arena 的 run 或 sweep 运行本席 JS 和 Python 程序。没有宿主终端。

- list 用 {}。read 用 {"path":"main.js"}，长文件可用 offset 和 limit 按字符分段取。write 用 {"path":"test.js","text":"完整内容"}。replace 用 {"path":"main.js","old":"唯一的原文","text":"替换文本"}。
- arena 的参数为 {"args":["status"]}。以下列出 args，可随时查看剩余秒数 remaining 与是否留底 committed。程序从正式发令起有 3600 秒，工具耗时计入。禁止等待或反复空查。断线只续接本席。
- ["check"] 读取 team.json，校验装备和文件，使用六图双向各两秒短试。只为排查接口错误，不能保证完整对局没有错误。
- ["practice","all","1001","1","60"] 六图换边。参数自左到右为操作、地图代号或 all、首个练习开局编号、每图开局组数、时限秒数、对手方案文件、自身方案文件。后六项可依次省略，默认 coast、1001、1、150、auto、team.json。每项都用字符串，每组两场，count 取 1 到 10000，单局 1 到 150 秒。练习总局数不限。内置 auto 是通用陪练，与正式对手无关。多图按上面顺序依次加开局号。practice 同步等待并返回前 40 局简表。长实验优先用 start 后台运行，避免单次工具等待超时。
- ["practice","fjord","4401","3","150","old.json","team.json"] 和自己留存的 old.json 对照。先复制旧程序，再改旧方案的 pilots 路径，避免误用新版。唯一要交的仍是 team.json。
- ["trace","coast","1001","1","90"] 一次一图一组，另生成 trace-blue.json、trace-red.json。每个记录是 [模拟步, 红1, 蓝1, 蓝2, 红2, 事件列表]。机体为 [x,y,z,空速,机况,目标物理下标]，事件为 [类型,发起下标,目标下标,武器或详情,数值]。下标从 0 开始，与 pilot 内的队内编号不同。每整秒、指定事件和最后一步采样，回看数据不进入驾驶程序。
- practice 与 trace 均覆盖 practice.json，记录本队阵营、胜负分、时长、首伤、逐机伤害、武器贡献、误伤和预算。试飞时临时换阵营无需改输入文件。
- ["submit"] 复检并保存一份当前有效卷。可反复更新，失败不覆盖旧卷。["finish"] 在最后 300 秒可用，复检并提前封卷。截止后不再接受修改。请至少提前一分钟保存，不要等最后一秒。

## 并行试飞和自编实验

两席动态共享本机空闲练习线程，无固定 CPU 百分比。练习开始时冻结所用源码和配置。你可以继续改稿、检查和提交，不会污染在跑的实验。计时结束时停止实验。工具都在自己的工作区内运行。以下例子都是 arena 的 args。

- ["start","all","11000","50","150","auto","team.json"] 与 practice 参数相同，立即返回 job 任务号。此例六图各 50 个开局，换边共 600 局。可以自己选规模，不限累计局数。先根据小批耗时决定是否扩大。
- ["jobs"] 最近任务，["poll","任务号"] 查询 phase、done、total、points、results 和错误，["wait","任务号","10"] 至多等 10 秒（1～45），["cancel","任务号"] 停止后续派发。任务可并发排队，单席多开任务不会挤占另一席的份额。
- 每批结果名为 任务号.json，包含逐局数据。["export","任务号","sample.json","0","500"] 复制已完成的第 0 项起最多 500 局到 sample.json，可在运行中使用。省略末两项默认 0 和 10000。已完成任务可直接用 read 或交给脚本分析。practice 和 trace 也另存 practice.json。
- ["batch","plan.json"] 后台跑多方案。plan.json 是数组，例如 [{"name":"a","own":"team.json","vs":"auto","map":"all","seed":1001,"count":2,"seconds":90},{"name":"b","own":"v2.json","vs":"auto","map":"all","seed":1001,"count":2,"seconds":90}]。除 name 外字段默认值分别为 team.json、auto、all、1001、1、150。多个方案同图同号即可配对，结果 plan 字段是方案名。每项 count 至多 10000，每批最多 120000 局，仍受一小时时钟约束。
- ["run","test.py","x"] 或 ["run","test.js","x"] 启动一次独立实验，限时 30 秒。脚本得到工作文件副本，成功时回写新增或改变的合法文本文件，回写前检测同名冲突。任务号.json 文件默认跳过，若要读取它，请在 run 或 sweep 脚本名后显式传入该文件名。也可先 export 为普通文件。程序代码上限 2 MiB，单次文件输入、输出各 64 MiB、最多 8192 个文件。大批分析建议分段。只用相对单层路径，不能联网或调用系统。
- Python 3.12 支持 open、json、math、statistics、random、print、sys.argv[1:] 等常用功能，不提供第三方包。例如 import json,sys 后用 rows=json.load(open(sys.argv[1]))，然后 print(sum(r["score"] for r in rows),len(rows))。
- 实验 JavaScript 使用 QuickJS。全局有 read(name)、write(name,text)、list()、args、print 和 console.log，不能使用 require、Node API 或异步。示例 const rows=JSON.parse(read(args[0])); print(rows.length); write("out.txt",String(rows.length))。
- ["sweep","tune.py"] 或 ["sweep","tune.js"] 可自动循环。脚本每轮最长 300 秒，运行在与当前工作区分开的快照中。若脚本写出 next.json，后台自动执行该数组计划，生成 previous.json（逐局结果），删除 next.json 再执行同一脚本。第一轮请自行处理 previous.json 不存在的情况。循环内文件保留。某一轮不再生成 next.json 即完成，此时回写脚本改动（除 next.json 和 previous.json）。用 poll 看轮次、输出摘要、保存和冲突列表。不要自动覆盖交卷，重要版本及时用 submit 留底。

## 供观众看的开发记录

- ["note","一句可公开的阶段记录"] 由主办端添加时间和当前版本标识，文字上限 400 字。建议全程 4–8 条。陈述结果、改动、依据和不确定性即可，避免长篇独白、私密思维和任何账号信息。各席互不可见。
- 另写 notes.md，建议按「一句话介绍」「两机与六图实装」「最有效的一项改动及实测」「被推翻的判断或失败方案」「局限和最担心的对手类型」组织。实测请写开局、地图、对手、局数和胜平负，标清猜测。不要编造失败或省略输掉的测试。该文件只作解说依据，不影响判罚。
- 重要变更前后请分别 submit。主办端会保存成功卷和笔记的独立副本，失败也会有记录。结束之前再更新一次 notes.md。公开言论与工具动作可能用于制作视频，不提交敏感信息。
