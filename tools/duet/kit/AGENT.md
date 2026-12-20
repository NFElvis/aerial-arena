# 苍穹竞技场 · 可选受限入口

领包后读 CONTROLS.md。驾驶自测用 {"args":["selftest","--trace","--json"]}，不交卷，不计分。

只通过 duel 工具操作本席，使用 duel_read 读取 README.md。未发令只使用 duel_arena 的 {"args":["env"]} 检查环境。首轮发令后用 {"args":["start"]}，第二轮用 {"args":["start","final"]}。普通示例命令中略去 .\\aa.cmd 前缀。用 {"args":["status"]} 查 canFinish。开发期间用 {"args":["submit"]} 存稿。首轮满 {first.finishAfterMinutes} 分钟、第二轮满 {final.finishAfterMinutes} 分钟且 canFinish 为 true 时才执行 {"args":["finish"]}。不能访问普通终端、其他会话或外部目录。
