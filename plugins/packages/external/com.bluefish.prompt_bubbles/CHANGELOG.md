# Changelog

本文件遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

版本号三处一致：`manifest.json` 的 `version` ＝ git tag `v<version>` ＝ Release 附件名 `<包名>-<version>.toolpkg`。

## [1.0.3] - 2026-12-04

### Fixed

- **版本号对齐**：包内 `manifest.json` 的 `version` 由 `1.0.1` 升为 `1.0.3`，与市场登记的版本号统一。此前审核因“市场登记 1.0.2 / 包内声明 1.0.1”不一致被退回。

### Docs

- 插件简介补充开源仓库地址与「欢迎提建议」说明。
- 明确标注**「插入对话框」功能暂时无法实现**：宿主未提供写入聊天输入框的接口，原依赖无障碍权限的方案已移除；现有「插入」为暂存一次、点输入框填入，不可用时回落剪贴板。

## [1.0.1] - 2026-12-03

### Added

- **一键新建对话**：设置页「一键新建对话」按钮、气泡条左侧「+ 新对话」胶囊，两处都能用。底层走 `Tools.Chat.createNew({ setAsCurrentChat: true })`，无需无障碍权限。
- **状态提示开关**（`config.showToast`，默认开）：在页面「呈现方式」区可自行开关。开着时点气泡会在气泡条右侧显示一条状态提示，关掉则完全不弹任何提示。
- 新增命令：`/bubbles newchat`（新建对话）、`/bubbles insert <text>`（暂存到输入框）。

### Changed

- **去掉胶囊气泡上的麦克风图标**：页面气泡排与聊天内嵌气泡条不再显示话筒图标，只保留标题。
- **状态提示改为 5 秒后自动消失**：气泡条与页面的提示都挂了 `useEffect` + `setTimeout(5000)`，到点自动清空回原样，不再永久停留。

### Removed

- **移除无障碍（UI 自动化）直插功能**：整段删除 `insertIntoInput` / `findEditNode` / `EditTarget`，包内不再有任何 `Tools.UI` 引用。
  原因：宿主没有提供任何「把文本写进聊天输入框」的原生 API，唯一可行路径是无障碍 `Tools.UI.setText`，需要用户额外授予 UI 自动化权限；按使用反馈改为不依赖无障碍的方案——「插入」走 `registerChatInputHook` 暂存一次，不可用时回落剪贴板。

### Fixed

- **自检误报**：`启动钩子可写日志` 原先按日志行数判断，而日志是 30 行滑动窗口、写满后行数永远相等，因此恒定 FAIL。改为比较日志内容是否变化。

## [1.0.0] - 2026-12-03

首个 TypeScript 重写版。此前的 1.0.x 为 JS 直接编写，本版把源码迁到 `src/`、产物走 `tsc`。

### Added

- **两种呈现方式**（`config.mode`）：`page` 管理页面 / `composer` 聊天输入框上方气泡条 / `both` 两者同时。
- **聊天内嵌气泡条**：`registerChatComposerSlot` 挂到 `above_input`，无需任何悬浮窗权限。
- **片段动作三选一**：复制到剪贴板、插入当前对话输入框（`registerChatInputHook` 一次性消费）、直接发送（`Tools.Chat.sendMessage`）。
- **片段管理**：标题 / 内容 / 分类 / 图标 / 动作 / 置顶；上下移动排序；标题・分类・内容实时搜索；分类胶囊过滤。
- **内置片段 5 条**：交接文档模板、长排查指令、角色卡规矩、继续上一轮、三句话总结；可编辑可删除，支持「补回内置片段」。
- **JSON 导入导出**：导出带 `format: "prompt-bubbles"` 与 `version: 1`；导入兼容裸数组与 `{snippets:[...]}`，按标题去重合并、同 `id` 覆盖。
- **公开 API**：`src/channel-api.ts`，manifest 的 `public_api` 指向它；提供 `listSnippets` / `findSnippetByTitle` / `runSnippetByTitle` / `getPresentMode` / `setPresentMode` / `exportJson` / `importJson` / `searchSnippets` 等。
- **`/bubbles` 命令**：`selftest` / `list` / `mode` / `autolog`。
- **启动钩子**：`application_on_create` 与 `application_on_foreground` 各记一行 `startup.log`，可验证开软件自启。
- **测试**：`tests/core.test.js`，9 个用例覆盖排序、过滤、导入导出去重、迁移、增删改。

### Changed

- 源码从 JS 改为 TypeScript，`src/` 为唯一源码目录，`dist/` 由 `tsc` 生成且不入库。
- 仓库改为 monorepo 布局：`plugins/packages/external/com.bluefish.prompt_bubbles/`。
- `composerBar` 独立开关取消，改由 `mode` 推导，避免两个开关互相矛盾。
- 打包脚本移出仓库（`_build/pack.py`，不入库），产物只走 Python `zipfile`。

### Fixed

- 修复 composer slot 返回 `null` 触发 `compose render must return a node`：改为零高度 `Box` 占位。
- 修复 `Text` 的 `weight` 被误当布局权重使用（它是字重），撑宽度改用 `Box({ weight: 1 })`。
- 修复 `Spacer` 误传 `weight`（该组件只接受 `width` / `height`）。
- 移除了旧版遗留的系统悬浮窗实现，不再需要「显示在其他应用上层」权限。

### Removed

- 删除系统悬浮窗形态（`ui/bubble.ui.js` 及全部悬浮窗 API 调用）。

[1.0.0]: https://github.com/nawu964-dotcom/operit2-prompt-bubbles/releases/tag/v1.0.0