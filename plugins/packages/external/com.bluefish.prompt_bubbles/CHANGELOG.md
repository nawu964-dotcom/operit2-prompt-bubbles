# Changelog

本文件遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

版本号三处一致：`manifest.json` 的 `version` ＝ git tag `v<version>` ＝ Release 附件名 `<包名>-<version>.toolpkg`。

## [1.1.2] - 2026-12-04

### Fixed

- **点「编辑后保存」没反应**：原来草稿用 `ToolPkg.ipc` 从气泡条传给主模块，再由页面反向拉取。
  实测宿主 `ipc` 是**单向通道**，主模块无法主动回答页面，所以页面永远拿不到草稿，点了像没点一样。
  现已改为**文件中转**：气泡条写 `ai_draft.json`，页面打开时取走并预填编辑表单，读完即清。
- 新增防护：草稿只应用一次，避免清空失败时轮询每 1.5 秒重置表单、冲掉用户编辑。
- 提示文案改为明确指引：存完后告知点侧边栏「提示词气泡」即可看到编辑表单。

### 已验证

- 用 mock 实测 `writeDraft` / `takeDraft`：写入成功 → 取到内容 → 第二次取返回 `null`（读完即清生效）。
- `tsc` 零错误。

## [1.1.1] - 2026-12-04

### Fixed

- **点「帮我写」报 `FormatException: Unknown Compose node`**：气泡条的生成面板用了 `UI.Input`，而宿主 Compose DSL **根本没有 `Input` 这个组件**（只有 `TextField`）。已改为 `UI.TextField`，属性名一致（`value` / `onValueChange`）。
- 同时核对了源码里用到的全部 16 个 `UI.*` 组件，逐个对照宿主 `compose-dsl.d.ts` 与 `compose-dsl.material3.generated.d.ts`，现均存在。

### 已验证

- `tsc -p tsconfig.json` 零错误；`grep -c 'UI.Input' ui-composer.js` 为 0。
- 自启已用户真机确认成功（1.1.0）。

## [1.1.0] - 2026-12-04

新增 AI 辅助功能。

### Added

- **「帮我写」气泡**：气泡条最右侧常驻一个 `✨ 帮我写`。点开输入一句需求，会参考当前对话最近 N 条消息，生成一条提示词。生成结果不会直接入库，而是预填到编辑表单，改完再保存。
- **批量优化**：页面设置区新增「✨ AI 辅助」一节。支持总开关、参考对话条数（5 / 10 / 20）、以及逐条对比确认的批量优化。
- 新增 `/bubbles aitest`：真机测一次模型调用，打印探测到的模型、功能位、上下文条数与输出。
- 新增配置 `aiEnabled`（默认 true）与 `aiContextLimit`（默认 10，范围 3–30）。

### 实现约束（已核实）

- 调用宿主 `Tools.Chat.call({ functionType, turns, recordTokenUsage })`，**不写入聊天记录**。
- `turns[].kind` 只能用大写 `SYSTEM` / `USER` / `ASSISTANT`。
- 宿主**不支持指定 modelId**，只能选 `functionType`。所以「用本窗口模型」是近似实现：先从当前对话消息里读 `modelName` / `provider`，再选一个功能位。
- `recordTokenUsage: false`，不污染用户用量统计。
- `finishReason === 'tool_call'` 视为失败，不把工具调用内容当正文。

### Fixed

- **composer 注册失败不再静默**：之前 `registerChatComposerSlot` 外面是空 `catch`，气泡条注册失败时完全无痕迹，只能看到「开软件气泡条不出现」。现在会把错误写进 `startup.log`，方便定位自启问题。

### Verified

- `/tmp/tsc` 安装 typescript 5 后 `tsc -p tsconfig.json` **零错误**（之前手写 JS 是不得已）。

## [1.0.5] - 2026-12-04

修复「开应用自启失效」。

### Fixed

- **启动钩子只写日志、不做事**：`onAppStart` 旧实现只把当前配置写进 `startup.log` 就返回，钩子本身注册正常（日志里 `application_on_create` / `application_on_foreground` 都有记录），但界面上什么也没发生——这就是自启失效的真正根因。现在启动时会真正执行：存档自愈（`mode` 非法或为旧值 `floating` 时纠正并落盘）、存档预热、把动作结果写进日志。
- **插件默认不启用**：`manifest.json` 的 `enabled_by_default` 原为 `false`，装完需要手动去插件管理里开一次，重启后如果被系统回收就不会再自动加载。已改为 `true`，装上即默认启用。

### Verified

- `node --check` 全部产物零语法错误。
- 启动自愈逻辑：`mode` 为 `floating` / 空值 / 非法值时分别纠正为 `composer` / `both`。

## [1.0.4] - 2026-12-04

修复上一版审核反馈中的三处问题，并同步文档。

### Fixed

- **导出兜底不再静默失败**：宿主不提供文件保存接口时，原实现调用未注册的 IPC 频道 `prompt_bubbles.copy_json`，异常被 `.catch` 吞掉，用户看不到任何反应。现改为直接调用宿主 `Tools.System.setClipboardText`，并分别给出成功提示与失败提示。
- **设置页开关文案与行为对齐**：该开关实际控制「状态提示」，原文案误写为「插入时直接填进聊天输入框」，已改为「点气泡后显示状态提示」。
- **包内文档与包版本对齐**：本文件的版本段补齐至最新版本；包内 `README.md` 的下载链接原先指向旧仓库 `AAswordman/operit-prompt-bubbles`，已改为本仓 `nawu964-dotcom/operit2-prompt-bubbles` 并指向最新 Release。

### Verified

- `node --check` 7 个产物文件零语法错误；`node --test tests/core.test.js` **9/9 通过**。
- 真机覆盖安装 1.0.4，`/bubbles selftest` **7/7 通过**；`/bubbles list` 片段与呈现方式正常。
- 全量扫描确认 `copy_json` 在 7 个运行时产物中零引用。

### Added

- 打包脚本新增文档一致性校验：`manifest.json` 版本必须与 `CHANGELOG.md` 首段版本、`README.md` 内的下载链接版本三者一致，不一致则拒绝出包。

## [1.0.3] - 2026-12-04

- `manifest.json` 版本号升至 1.0.3，与市场登记版本对齐（此前市场 1.0.2 / 包内 1.0.1 不一致导致审核打回）。
- 简介补充开源仓库地址、欢迎提建议、以及「插入对话框」暂不可用的原因说明。

## [1.0.1] - 2026-12-03

- 移除无障碍直插输入框（`Tools.UI.setText` 方案），不再需要 UI 自动化权限。
- 「插入」改为暂存一次、点输入框填入，不可用时回落到剪贴板。
- 新增「一键新建对话」（`Tools.Chat.createNew`）。
- 新增设置页状态提示开关；提示条改为 5 秒后自动消失。
- 气泡动作图标去掉需权限的麦克风图标。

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