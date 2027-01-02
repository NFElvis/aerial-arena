# Opus 5.6 · WSL 单席参赛材料

2027-01-02，基线 8a7aa94。用户更正为 WSL 中的 Claude Code，由选手自己操作，只需选手包和提示词。去掉 Windows 启动与账户管理，仅交付本地 Node 单文件工具和中文提示。无需主项目，原练习引擎与初始程序保持一致，允许选手自编脚本。主办私有开局、已交程序及赛果不进入材料。单席由朋友在另一台电脑自行发令，不在此处调用模型或改变正式赛档。

交付目录 `D:/AI-Projects/Codex work/苍穹竞技场-R15B-Opus5.6-WSL选手包` 只有 arena.mjs 和发给Claude的提示词.txt。将两份文件放进 WSL 的空目录，由朋友使用本机已登录的 Claude Code 选择 Opus 5.6，粘贴提示词。首次 start 释放六图资料、主程序和规则，启动 3600 秒时钟。重复 start 不重置。交回 Opus56-return.zip。该文件含 sealed.json、team.json、引用的 JS、最后提交时的 notes.md（若有）、实验快照、比赛工具记录与手记。仅记录包内命令，无法独立验证外部客户端、其他终端操作或用时。与正式赛档分开，收到后先检查再在本机原裁判隔离环境另做对照，勿直接运行对方代码。

重建仅在开发机运行 npm ci、node tools/raid/kit.mjs --r15b、npm install --prefix .cache/zip --ignore-scripts --no-audit --no-fund fflate@0.8.2、node tools/opus/build.mjs <新目录>。发出前用 node tests/opus/portable.mjs <新目录> 验收副本。实测在 Windows Node 24.22.2 独立临时目录通过六图双向、轨迹、批量计划、交卷、错误保底、超时拒收与回传解包。此电脑无可用 WSL 发行版，没有在朋友的 WSL 或 Claude Code 实测，未调用 Opus。
