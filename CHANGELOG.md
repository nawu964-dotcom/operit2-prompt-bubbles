# 更新日志

版本号与 `prompt_bubbles/manifest.json` 的 `version` / `version_name` 保持一致。

## 1.6.8 — 2026-12-25

详细条目见 [插件内 CHANGELOG](plugins/packages/external/com.bluefish.prompt_bubbles/CHANGELOG.md)。

### 变更

- `api_version` 从 `2.0.0` 升到最新 `2.0.1`（manifest.json / package.json），业务代码零改动。
- 新装默认呈现方式由「仅页面」改为「仅聊天内嵌」（`defaultConfig().mode` 与未知 mode 回落值均改为 `composer`）。

## 1.5.0 — 2026-12-14

详细条目见 [插件内 CHANGELOG](plugins/packages/external/com.bluefish.prompt_bubbles/CHANGELOG.md)。

### 新增

- `{{对话标题}}` 真正自动取值（之前只能手填），取不到回落弹框。
- 批量优化「停在这里」、片段克隆、气泡「刚用过」小圆点（最多 3 个，不改气泡高度）。
- 片段失效提醒行、导入前预览（确认才落盘）、编辑表单字数与估算 token。
- `/bubbles export [路径]` 与 `/bubbles import <路径>`。

### 修复

- 「刚用过」圆点不会按时消失（定时器不续期 + 已过期片段污染最早到期时刻）。
- `recentUsedIds()` 死代码，圆点现在真的受 limit 限制。
- 导入失败时残留旧预览（可能误写上一份数据）。
- 失效提醒行几乎点不中（裸 Text 加 clickable 改为 TextButton）。

### 已验证

- `tsc` 两个 tsconfig 均 0 错误；`node --test` 56/56 全过。
- 打包 24 条目，`manifest.json` 与 `main.js` 在 zip 根。
- 安装后 SHA256 与打包产物逐字节一致。

## 1.2.1 — 2026-12-04

### 变更

- **去掉「保存到侧边栏」按钮**：三个按钮横向排不下，「编辑后保存」被截断。现保留「复制到剪贴板」与「编辑后保存」。
- **按钮行改用 `FlowRow`**：宽度不够时自动换行，不会再截断最后一个按钮。
- 「丢弃」并入同一组，不再占独立一行。

### 已验证

- 产物中「保存到侧边栏」零残留；`FlowRow` 已生效。
- `tsc` 零错误；`/bubbles selftest` 7/7 通过。

## 1.2.0 — 2026-12-04

### 新增

- **AI 生成结果多种去向**：预览卡上现在有三个选择：
  - **保存到侧边栏**：直接存成一条气泡片段（分类自动标为「AI 生成」）。
  - **复制到剪贴板**：只取提示词正文。
  - **编辑后保存**：先去页面编辑表单。
- 「丢弃」单独一行，避免误点。

### 已验证

- `upsertSnippet` 实测：5 条 → 6 条，新增条目字段完整。
- `tsc` 零错误；`/bubbles selftest` 7/7 通过。

## 1.1.2 — 2026-12-04

### 修复

- **点「编辑后保存」没反应**：原来草稿用 `ToolPkg.ipc` 从气泡条传给主模块，再由页面反向拉取。实测宿主 `ipc` 是**单向通道**，主模块无法主动回答页面，页面永远拿不到草稿。
  现已改为**文件中转**：气泡条写 `ai_draft.json`，页面打开时取走并预填编辑表单，读完即清。
- 新增防护：草稿只应用一次，避免清空失败时轮询每 1.5 秒重置表单、冲掉用户编辑。
- 提示文案改为明确指引。

### 已验证

- mock 实测 `writeDraft` / `takeDraft`：写入 → 取到 → 第二次取为 `null`。
- `tsc` 零错误；`/bubbles selftest` 7/7 通过。

## 1.1.1 — 2026-12-04

### 修复

- **点「帮我写」报 `FormatException: Unknown Compose node`**：生成面板用了 `UI.Input`，而宿主 Compose DSL **根本没有 `Input` 这个组件**（只有 `TextField`）。已改为 `UI.TextField`。
- 核对了源码里全部 16 个 `UI.*` 组件，逐个对照 `compose-dsl.d.ts` 与 `compose-dsl.material3.generated.d.ts`，现均存在。

### 已验证

- `tsc` 零错误；`grep -c 'UI.Input' ui-composer.js` = 0。
- 自启已用户真机确认成功（1.1.0）。
- `/bubbles selftest` 7/7 通过。

## 1.1.0 — 2026-12-04

**新增 AI 辅助：「帮我写」与批量优化。**

### 新增

- **「帮我写」气泡**：气泡条最右侧常驻。输入一句需求，会参考当前对话最近 N 条消息生成提示词。生成结果不直接入库，而是预填到编辑表单。
- **批量优化**：页面设置区「AI 辅助」一节。逐条对比确认，不自动覆盖。
- 新增 `/bubbles aitest`：真机测一次模型调用。

### 实现约束

- 调 `Tools.Chat.call({ functionType, turns, recordTokenUsage })`，**不写入聊天记录**。
- `turns[].kind` 只能用大写 `SYSTEM` / `USER` / `ASSISTANT`。
- 宿主**不支持指定 modelId**，只能选 `functionType`。所以「用本窗口模型」是近似：先从当前对话消息读 `modelName` / `provider`，再选功能位。
- 实测发现对话模型为 `deepseek-v4.1-flash`，与功能位配置的 `deepseek-v4-flash` 不同——说明「读对话探测模型」这一步是必要的。
- `finishReason === 'tool_call'` 视为失败。

### 修复

- composer 注册失败不再静默：之前是空 `catch`，气泡条注册失败时毫无痕迹。现在写进 `startup.log`。

### 已验证

- `tsc -p tsconfig.json` 零错误（安装了 typescript 5）。
- 真机 `aitest`：探测到 `deepseek-v4.1-flash`，功能位 `TITLE_GENERATION`，**调用成功**，输出正常提示词。
- `/bubbles selftest` 7/7 通过，日志中无 `register composer error`。

## 1.0.5 — 2026-12-04

**修复「开应用自启失效」。**

### 修复

- `onAppStart` 旧实现只把配置写进 `startup.log` 就返回。钩子本身注册与触发都正常（日志里 `application_on_create` / `application_on_foreground` 均有记录），但界面上什么也没发生。现在启动时会真正做事：对比「原始存档值」与「归一化值」，发生迁移就回写磁盘（`floating` → `composer`）。
- `enabled_by_default` 由 `false` 改为 `true`，装上即默认启用，不再需要手动去插件管理里开一次。

### 重要修正

第一版自愈写法是错的：`normalizeData` 在读取时已静默修正非法值，所以判断 `data.config.mode` 永远不会命中。实测发现 `data.json` 里仍为 `floating`。改为对比原始文本里的值后才修正成功。

### 已验证

- 真机实测：注入 `mode=floating` 后重启，`data.json` 被写回 `composer`，日志记录 `mode迁移:floating->composer ... migrated`。
- 幂等性：第二次 `on_foreground` 不再触发写盘。
- `/bubbles selftest` 7/7 通过。

## 1.1.0 — 2026-12-03

**弃用系统悬浮窗。** 改用两种呈现方式，均可组合，不再需要任何悬浮权限。

### 变更

- **移除悬浮窗**：删除 `ui/bubble.ui.js`；引擎移除 `capabilities / ensurePermission / openWindow / closeWindow / resizeWindow / moveWindow / isWindowOpen / screenMetrics / boundsFor / expandedSizeFor`；主入口去掉 `bubble` 路由与 6 个悬浮 IPC。
- **呈现方式三态**（`config.mode`）：
  - `page` —— 侧边栏/工具箱打开的管理页面
  - `composer` —— 气泡条贴在聊天输入框上方（`registerChatComposerSlot` / `above_input`）
  - `both` —— 两者同时
- **旧存档无损迁移**：`floating → composer`（并自动打开 composerBar）、`both → both`、`page → page`。老用户升级后设置不会丢。
- `composerBar` 不再由独立开关控制，改由 `mode` 推导，避免两个开关互相打脸。
- `/bubbles` 子命令精简为 `selftest / list / mode <page|composer|both> / autolog / autotest`，移除 `open / close / metrics / probe / xtest / hshift`（均属悬浮窗）。
- 自启语义变化：不再是「开窗」，而是在 `application_on_create` / `application_on_foreground` 时把当前呈现方式与存档状态写入 `startup.log`，用于验证启动链路。

### 已验证（真实运行时）

`/bubbles selftest` **11/11 通过**：

```
PASS 读存档｜片段 5 条
PASS 存档往返｜5 条
PASS 搜索过滤｜命中 1
PASS 置顶优先排序｜交接文档
PASS 导出/导入｜回来 5 条
PASS 剪贴板写入
PASS 当前对话
PASS 呈现方式｜page（页面 开 / 内嵌 关）
PASS 旧 floating 迁移｜→ composer
PASS 悬浮窗已移除｜引擎不再持有任何悬浮窗接口
PASS 启动钩子可写日志｜4 → 5
```

自启钩子实测（`/bubbles autolog`）：

```
07:00:52.117Z  application_on_create      ok  mode=page snippets=5 composer=off page=on
07:00:52.146Z  application_on_foreground  ok  mode=page snippets=5 composer=off page=on
```

模式切换实测：`page → both` 存档回读一致，`页面入口=开｜聊天内嵌=开`。
聊天输入框上方的内嵌气泡条已在真机确认可见。

`node tools/headless_test.js`（155 节点）、`node tools/props_check.js`（38 组属性）均通过。

## 1.0.3 — 2026-12-03

「打开软件自启悬浮气泡」从静默失败改为可诊断、可重试、双时机触发。

### 修复

- **自启失败完全静默**：`restoreFloating` 之前任何一步不满足就 `return`，没有任何痕迹，所以「到底跑没跑」无从判断。现在每次尝试都会把 `mode / caps / alreadyOpen / open / size` 写进 `auto_start.log`（只留最近 20 条），失败原因一目了然。
- **on_create 时窗口服务未就绪**：应用刚创建时宿主的浮窗服务可能还没准备好，原来一次失败就放弃。现在最多重试 3 次（间隔 600ms），并在 `application_on_foreground` 再补一次机会。
- 拔出 `writeAutoLog` / `sleep` 工具函数，逻辑集中。

### 新增

- `/bubbles autolog`：查看当前 mode 与自启日志（能直接看出是 `skip:mode-page`、`skip:no-permission` 还是 `restored`）。
- `/bubbles autotest`：关窗后主动调一次恢复函数，验证自启链路是否可用。

### 已验证（真实运行时）

```
关闭后窗口在运行：false
restoreFloating 返回：{"ok":true,"reason":"restored"}
自启后窗口在运行：true
自启成功：true

日志：
2026-12-03T06:47:20.853Z  skip:mode-page  mode=page
2026-12-03T06:48:34.586Z  restored  mode=floating caps=true/true alreadyOpen=false open=ok size=62x62
2026-12-03T06:48:34.658Z  restored  mode=floating caps=true/true alreadyOpen=true
```

钩子确实在 `application_on_create` / `application_on_foreground` 时被调用（`mode=page` 时留下 3 条 skip 记录即证明）。

### 说明

自启**只在 `mode=floating` 或 `both` 时开窗**；一旦你有权限且选了悬浮形态，重启 App 就会自动把气泡挂回来。选 `page` 时不会弹窗，这是有意设计。

## 1.0.2 — 2026-12-03

修「悬浮窗只能上下移动」与「窗口写死尺寸不跨机型」。

### 修复

- **悬浮窗只能沿 Y 轴移动**：不再依赖宿主原生 `draggable`（部分机型的原生拖拽只响应纵轴）。现在窗口 `draggable: false`，由界面用 `Modifier.dragGestures` 自己接管拖动，`deltaX` / `deltaY` 都换算成窗口坐标后经 IPC 交给主上下文落位。
- **位置统一走像素**：新增 `boundsFor()`，用 `screenBounds`（dp × density 的像素矩形）对窗口定位，绕开各机型 density 折算差异。dp 的 `x/y` 仍会先写一遍，作为不支持 `screenBounds` 的宿主的兜底。
- **窗口尺寸按屏幕自适应**：新增 `expandedSizeFor(metrics)`，取代写死的 236×344。宽取「屏幕 66%、上限 320dp、下限 168dp」，并强制保证屏幕宽度减去窗口宽度后至少留 **40dp** 横向拖动空间 —— 这正是 v1.0.0/1.0.1 窗口过宽被宿主钳到 `x = 屏宽 - 窗宽`、看起来「钉在中间 / 只能上下滑」的根因。
- **屏幕参数换算错误**：`screenDensity` 在部分机型返回的是 density（如 `3.0`）而不是 dpi（如 `480`），原先直接除以 160，把 360dp 屏幕算成 57600dp。现在先判断量级再折算成 dpi。

### 新增

- 悬浮窗标题栏可拖动；收起态小圆点同样可拖。
- 标题栏「贴到左边 / 贴到右边」按钮，位置写回存档。
- `/bubbles` 新增子命令：`metrics`（查看屏幕参数与夹取后的坐标）、`probe`（定位契约探测）、`xtest`（update 的 x 生效时序）、`hshift`（横向移动回归验证）。

### 已验证

- `hshift` 实测：起始 `x=12` → 横移后 `x=92`，`screenBounds.left` 由 `276px` 变 `462px`（1080px 屏），**横向确实移动**；纵移同样正常。
- 本机自动尺寸解析为 `222×323`（360dp 屏），水平可拖动范围 `12 ~ 138`。
- `node tools/headless_test.js` 通过；`node tools/props_check.js` 56 组属性合法。

## 1.0.1 — 2026-12-03

- 修 `page.ui.js` 调用未定义 `askMain` 导致切换形态报错。
- 修 composer slot 返回 `null` 触发 `compose render must return a node`（改为零高度占位节点）。
- 新增聊天输入框上方内嵌气泡条（`registerChatComposerSlot` / `above_input`），可在页面开关。
- 窗口宽度由 344dp 收窄，缓解被钳到屏幕中间。

## 1.0.0 — 2026-12-03

首个可用版本。两种呈现形态（页面内胶囊 / 常驻悬浮）+ 一键切换；片段动作三选一（复制 / 插入 / 发送）；分类、置顶、搜索、手动排序；JSON 导入导出；`/bubbles selftest` 真实运行时自检。