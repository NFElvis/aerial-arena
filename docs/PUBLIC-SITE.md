# 公开试玩版构建（v0.35.0）

本分支基于已部署的 `b11a303`，保留 2026-12-19 的公开试玩改动。它不是当前主线的替代品，也不需要修改主线。分支仅归档构建所需的源码和素材，不提交 `dist/`。

```sh
npm ci
npm run check
node --test tests/local-cockpit-voices.test.mjs
npm run build -- --public-sites
python3 -m http.server 4179 --bind 127.0.0.1 --directory dist
```

打开 http://127.0.0.1:4179/。请用干净的 `dist/` 构建，发布时仅上传 `dist/index.html` 和 `dist/media/bgm/`；不要添加旧的 `about.html`，也不要只发 HTML。三首新曲及原有四首均是同源静态 MP3/FLAC/WAV，保留原文件。不要用双击 HTML 或普通离线启动器测试这个构建；它不等同于默认的单文件离线版。大厅的短提交号会随构建修订而变。

- **配乐**：大厅《天际线》，战斗《终点》《幻象》。原档来源见 [配乐素材署名](../assets/bgm-masters/README.md)。播放时仅调整音量。
- **告警**：内置八种、每种中英双语，由项目用 [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) 和 [Kokoro-82M-v1.1-zh](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh) 制作。发布输入和 SHA-256 清单见 `assets/public-site/`。
- **导入**：声音设置可选择已合法取得的 `cockpit-voice` 文件夹。文件仅保存在当前浏览器，不上传。第三方语音原档不随此次变更分发，不进入公开构建。
- **界面**：标题不再含「03 号机库」，不附网页版说明页，配乐、声音、维港地形署名保留在对应设置中。
