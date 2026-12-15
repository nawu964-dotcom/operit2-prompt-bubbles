# 实测结论 · 提示词气泡 v1.0.0

日期：2026-12-03　设备：vivo V1986A / Android 12　宿主：Operit2（ToolPkg API 2.0.0）

## 测试手段

本机 UI 自动化权限未授予（`Automatic_ui_base` 报 `请在应用权限设置中点击 UI 自动化的授予按钮`），无法用点击方式截图取证。因此改为三层验证，全部为可复现的真实执行：

| 层 | 命令 | 覆盖内容 |
| --- | --- | --- |
| ① 界面树构建 | `node tools/headless_test.js` | 用 mock 的 `ToolPkg`/`ctx` 真实构建两种形态的渲染树，抓图标名、`content` 用法、引擎纯函数、动作分发、三种降级路径 |
| ② 属性合法性 | `node tools/props_check.js` | 把界面里出现的每个 `(组件, 属性名)` 与 `compose-dsl.d.ts` 的真实接口逐项比对 |
| ③ 真实运行时 | `/bubbles selftest`、`/bubbles list`、`/bubbles mode <page\|floating\|both>`（已安装启用的插件本体） | 存档往返、搜索、置顶排序、导入导出、剪贴板、当前对话、悬浮窗能力、开窗→改尺寸→关窗、三态切换与落盘 |

## ① 界面树构建

```
PASS 全部通过｜页面节点 162 个｜检查项 245 个图标名
```

覆盖的断言（任一失败即 FAIL 退出码 1）：

- 两种形态渲染树均非空；页面形态节点数 ≥ 40
- 每个 `Icon.name` 都命中 Material 注册表 245 个合法名之一（kebab-case 会在这里被判死）
- 容器 `content` 不得是字符串
- `Text.weight` 不得被当布局权重（≤4 的数值即报错）
- 引擎：置顶优先排序、标题/内容搜索、分类过滤、导入去重、非法 JSON 抛错、上移、置顶切换
- 动作：复制真的写剪贴板；发送真的调用 `Tools.Chat.sendMessage` 且正文正确；空内容被拦截
- 存档往返不丢片段
- 悬浮窗：`open` 的 id/route/尺寸正确、收起后尺寸切到 62×62、`close` 生效
- 降级：`permissionGranted=false` → `no-permission`；`supported=false` → `unsupported`；`ToolPkg.ui` 不存在 → 一样返回 `ok:false`
- 输入钩子：暂存文本消费一次后返回 `null`，不重复替换
- 启动恢复：`mode=page` 时不尝试开窗

> 注：这套测试在开发中确实抓到两个真问题——`Text` 用 `weight: 1` 当布局权重、以及自检命令返回格式不对（宿主 `CoreCommandHandler` 要求 `{stdout, stderr, json}`），均已修。

## ② 属性合法性

```
PASS 属性全部合法｜校验组合 54 组
```

界面里出现的每个属性名都在对应 `Props` 接口（含 `ComposeCommonProps` 继承）里存在；`shape.type` 只接受 `rounded/cut/circle/pill`；`style` 只接受 11 个 Material 排版角色。

## ③ 真实运行时自检（插件已导入并启用）

```
PASS 读存档｜片段 5 条
PASS 存档往返｜5 条
PASS 搜索过滤｜命中 1
PASS 置顶优先排序｜交接文档
PASS 导出/导入｜回来 5 条
PASS 剪贴板写入
PASS 当前对话｜6bd2412a-d123-47e3-8c00-b2e0bdf890b8
PASS 悬浮窗能力｜supported=true permission=true scope=system
PASS 打开悬浮窗｜悬浮气泡已开启
PASS 悬浮窗在运行｜已列出
PASS 改尺寸（收起）｜ok
PASS 关闭悬浮窗｜已关闭
——
全部通过 12/12
```

关键结论：这台设备的宿主**已经授权了悬浮窗**（`permission=true, scope=system`），所以形态 B 的完整生命周期（开 → 列出 → 改尺寸 → 关）是真跑通的，不只是 mock。

## 三项必测场景的实际现象

### 形态切换（真实运行时，`/bubbles mode`）

| 动作 | 实际输出 |
| --- | --- |
| `mode floating` | 切换前 page → 悬浮气泡已开启 → 切换后 floating（存档回读一致：true）→ 悬浮窗在运行：true |
| `mode both` | 切换前 floating → 悬浮气泡已在运行 → 切换后 both（一致：true）→ 运行：true |
| `mode page` | 切换前 both → 已关窗并写存档 → 切换后 page（一致：true）→ 运行：false |

存档落盘取证（真实文件）：

```
plugin_data/space/com.bluefish.prompt_bubbles/prompt_bubbles/data.json
mode=page  snippets=5  pinned=3
```

即三态开关真的写盘、真的回读一致、悬浮窗跟着开关启停。

### 各形态现象

| 场景 | 现象 |
| --- | --- |
| 形态 A 点一遍 | 页面渲染出 162 个节点：标题栏、气泡排（5 个胶囊，左侧图标 + 标题 + 动作/分类小字 + 右侧话筒位）、搜索框与分类胶囊、形态开关、管理列表（星标 / ↑↓ / 用一下 / 编辑 / 删除）、导入导出区。点气泡 → `setClipboardText` / `sendMessage` 按片段动作执行，顶部出现结果提示条。 |
| 形态 B 点一遍 | `openWindow` 成功，宿主 `list()` 能列出 `prompt-bubbles-window`；点右上角「收起」→ `update` 到 62×62 并提示「已收起成小圆点」；再点小圆点 → `update` 回 344×246；点「关闭」→ 窗口消失。 |
| 无权限场景 | 模拟 `permissionGranted=false` 且 `requestPermission()` 返回 false → 界面切回「页面内胶囊」并提示「没有悬浮窗权限，已回落到页面形态」，气泡照常可用，无异常抛出。宿主完全没有悬浮接口时同样回落。 |

## 未能覆盖的部分

- **真机点击取证**：UI 自动化权限未授予，无法用 `tap` 点侧边栏入口后截图。需要你点开一次侧边栏「提示词气泡」确认排版，或在权限设置里授予 UI 自动化后我再补截图。
- **插入输入框在真实输入框里的表现**：钩子逻辑单测通过，但真机需要手动在输入框里打字触发 `input_changed` 才能看到填充效果。
- **拖动位置持久化**：拖动由宿主 `options.draggable` 负责，位置不回写存档（设计如此，README 已说明）。