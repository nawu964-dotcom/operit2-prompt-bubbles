# 提示词气泡 · Prompt Bubbles

**把常用提示词存成气泡，点一下就用。**

聊天输入框上方常驻一排气泡，点一下即复制 / 插入 / 直接发送；也能从侧边栏打开管理页统一维护。
不用每次翻聊天记录找模板，也不用反复手打长指令。

> Operit2 插件 · `com.bluefish.prompt_bubbles` · ToolPkg API 2.0.0 · MIT

---

## 下载

- **最新版 [v1.4.0](https://github.com/nawu964-dotcom/operit2-prompt-bubbles/releases/download/v1.4.0/com.bluefish.prompt_bubbles-1.4.0.toolpkg)** — `com.bluefish.prompt_bubbles-1.4.0.toolpkg`（142964 字节）
- 全部版本：[Releases](https://github.com/nawu964-dotcom/operit2-prompt-bubbles/releases)

v1.3.0 包 SHA256：

```
77d1f02b500065c2218d8ef8f83765dc460c0c978964fc353d0ac095bfad1bb3
```

也可以在 Operit 插件市场搜索「提示词气泡」安装。

## 解决什么问题

写长提示词（交接模板、排查流程、角色卡规矩）时，每次都复制粘贴很烦；
存进备忘录又要来回切 App。这个插件把常用片段变成**输入框上方的胶囊气泡**，
一眼可见、一点即用，还能按分类归拢、置顶常用项。

## 功能

- **两种呈现方式，可自由组合**
  - **聊天内嵌**：气泡条贴在聊天输入框上方，不用开页面、不需要任何额外权限。
  - **页面**：侧边栏 / 工具箱打开管理区，顶部同样是一排可点的胶囊气泡。
  - 支持「页面 + 内嵌」同时开启，选择立即持久化，重启 App 后保持。
- **每条片段自带动作**：复制到剪贴板 / 插入输入框 / 直接发送，逐条单独配置。
- **长按气泡出二级菜单**（v1.3.0）：复制 / 插入 / 发送 / 编辑 / 加入组合，不必进页面改动作。
- **组合插入**（v1.3.0）：勾选 2–3 条拼成一次插入，适合「角色卡规矩 + 继续上一轮」这类组合。
- **变量占位符**（v1.3.0）：内容里写 `{{日期}}` `{{时间}}` `{{对话标题}}` 等，点气泡时弹小输入框填值；无占位符时行为不变。
- **最近使用排序**（v1.3.0）：记录每条的点用次数与时间，气泡条可按「最近使用」排，与置顶优先叠加。
- **管理页改完气泡条自动刷新**（v1.3.0）：存档带递增修订号，不用重启 Operit。
- **AI 辅助**：「帮我写」可根据你的一句话、参考当前对话生成提示词；也能批量优化已有片段。
- **分类、置顶、手动排序、实时搜索、JSON 导入导出**。

## v1.4.0 更新内容

### 新增

1. **片段版本历史**：每条片段保留最近 5 个历史版本，编辑保存且内容真的变了才推入一条。管理页每条片段加「历史」按钮，点「恢复此版本」把内容填回编辑表单，**由你确认后保存，不自动覆盖**。
2. **占位符记住上次填的值**：点带占位符的气泡时自动预填上次填过的值，只需改动的部分。同一个占位符名在不同片段里各自独立记忆。编辑表单加「清空占位符记忆」按钮。
3. **单条「帮我改」（定向改写）**：管理页每条片段加「帮我改」按钮，可写改写要求（缩短到 100 字 / 换成更直接的语气 / 加上输出格式要求），可选带上当前对话最近 N 条作参考。生成结果先进预览，点「采用」才入库，**永不自动覆盖原内容**。
4. **片段链（分步工作流）**：把几条片段串成链，点一下只执行第一步，界面显示「第 N/M 步」与「下一步」按钮。链里某条片段被删除时自动跳过并标红提示。
5. **使用统计与清理建议**：纯本地计算，不发任何请求。分三组列出：从未用过（建议删）、超过 30 天没用（建议归档）、高频使用（建议置顶）。删除走二次确认。
6. **快照备份轮转**：每次保存前额外留一份 `data.json.1` ~ `data.json.5`，满 5 份丢最旧。管理页可查看与恢复。**轮转失败不阻塞正常保存**。
7. **搜索增强**：从只搜标题扩展为标题 + 正文 + 拼音首字母。正文命中时显示命中处前后各 20 字的上下文；输入 `jjd` 能匹配「交接文档」。
8. **分类着色**：每个分类按名称哈希固定分配一个颜色。气泡左侧加一个 8dp 小色点，**不改气泡高度与尺寸**。设置页可关。
9. **导出 Markdown 清单**：按分类分组，人能直接读的版本。导出前先弹预览，确认后才写文件。
10. **`/bubbles send <标题>`**：按标题精确匹配片段并执行发送。找不到标题时明确报错并列出全部标题。

### 说明

- 旧 `data.json` 直接可用，新增字段全部有缺省值。
- 自检扩充到 26 项，单元测试 45 项。

## v1.3.1 更新内容

### 修复

1. **AI 生成内容被截断在半句**：1.3.0 只把 `finishReason === 'tool_call'` 当失败，`length` 被当成功放过去。现改为读 `finishReason` 并做断句检测（正文末尾没有收尾标点即判截断）。
2. **三个回落功能位指向同一模型，回落等于没回落**：现把 `CHAT` 加进候选，跨 provider 才有真正回落。
3. **提示词一上来要求四段长文，小模型写不完**：改成先出骨架——标题一行 + 角色/任务/约束/输出各一句。
4. **预览卡只显示前 300 字**：改成全文可滚，一眼看出是模型截的还是界面截的。
5. **状态提示被气泡条整个盖住**：`notice` 和气泡条同处一个 `UI.Box`（层叠容器），后画的把提示盖住了。现改为不参与布局的浮层（`align` + `offset` + `zIndex`），落在气泡条上方空隙里；`offset` 只做视觉平移不改测量尺寸，所以出现和消失都不会让输入框上下跳。
6. **模型无视「不要用 Markdown」**：提示词明确禁止 + `splitTitle` 强制剥离 `##` 与 `**`。

### 新增

7. **截断时自动续写一次**：把已输出内容作为 `ASSISTANT` 轮喂回，让模型接着写，拼接时去掉重复片段。只续一次，防烧额度。
8. **预览卡如实提示**：被截断时显示「⚠ 输出可能被模型截断（实际功能位 XXX）」，续写过会标注。
9. **设置页新增「生成长度」三档**：短 120 字 / 标准 300 字 / 详细 600 字。
10. **全部失败时逐条列出每个功能位的失败原因**，不再只报最后一个——否则用户只看到「连接失败」不知道是哪个 provider 挂了。
11. **自检扩充到 18 项**。

### 说明

- 输出长度最终由「功能位」绑定的模型决定：宿主 `Chat.call` 的 `CallOptions` 只有 `functionType` / `turns` / `recordTokenUsage` / `enableThinking`，**没有 `maxTokens`**，插件无法设置 token 上限。

## v1.3.0 更新内容

### 修复

1. `/bubbles insert` 命令原本只有说明没有实现，执行会报未知命令，现已补上
2. 「插入」原来不限时、不校验对话，切对话后点输入框会把上一条的文本填进来；现加 60 秒有效期与对话校验，超时或换对话自动作废并提示
3. 「发送」失败原本没有任何提示，现等待真实回执，失败会提示原因
4. 批量优化原本没有停止按钮、计数不准，已补停止按钮并按真实完成条数显示
5. 置顶优先时上下移跨组会静默无效，现明确提示只在同组内生效
6. 管理页改完气泡条原本要重启 Operit 才刷新，现存档带递增修订号，改动后自动刷新
7. 导入提示原本只有一个总数，现分别给出新增 / 覆盖 / 跳过条数
8. 图标选择器原本只显示图标，现显示中文名（如「复制」「星标」），不用再猜图形
9. 修复 AI 调用拿不到对话列表、标题清洗残留星号

### 新增

10. 长按气泡弹出二级菜单：复制 / 插入 / 发送 / 编辑 / 加入组合，不必进页面改动作
11. 组合插入：勾选 2–3 条拼成一次插入
12. 变量占位符：内容里写 `{{日期}}` `{{时间}}` `{{对话标题}}` 等，点气泡时弹输入框填值；这几个自动取值，其余留空由你填
13. 最近使用排序：记录每条的点用次数与时间，气泡条可按「最近使用」排，与置顶优先叠加
14. 气泡条显示条数可调：5 / 8 / 12 三档，可在设置页直接改
15. AI 调用更可靠：按多个功能位依次回落，并如实显示实际调用的功能位
16. 自检项扩充到 13 项

### 说明

- 气泡栏尺寸保持 1.2.1 原样，未采纳 48dp 强制放大；48dp 只施加在面板里的真按钮上。
- 需要支持 ToolPkg API `2.0.0` 与 `registerChatComposerSlot` 的 Operit2。

## 界面

| 聊天内嵌气泡条 | 管理页面 | 片段编辑 |
| --- | --- | --- |
| ![composer](plugins/packages/external/com.bluefish.prompt_bubbles/docs/screenshots/composer.png) | ![page](plugins/packages/external/com.bluefish.prompt_bubbles/docs/screenshots/page.png) | ![edit](plugins/packages/external/com.bluefish.prompt_bubbles/docs/screenshots/edit.png) |

## 命令

```
/bubbles selftest                  自检
/bubbles list                      列出全部片段与当前方式
/bubbles mode <page|composer|both> 切换呈现方式
/bubbles newchat                   新建对话
/bubbles insert <文本>             把文本暂存，下一次点输入框时填入
/bubbles aitest                    实测 AI 调用：实际功能位 + 已尝试列表
/bubbles autolog                   查看启动日志
```

## 数据存在哪

```
<插件空间目录>/prompt_bubbles/data.json     片段与设置
<插件空间目录>/prompt_bubbles/startup.log   启动日志（最近 30 条）
```

备份就是拷走 `data.json`。插件不收集、不上传任何数据。

## 联网说明

**开启 AI 辅助时（默认开启，可在设置里关掉）会联网，内容会离开本机：**

- 「帮我写」与「批量优化」通过 Operit 的模型功能位发起请求，由 Operit 计费。
- 请求内容 = 你选定的当前对话最近 N 条消息（设置里可选 5 / 10 / 20）+ 你的需求或待优化片段正文。
- 实际使用的模型由 Operit 指派，界面会如实显示实际调用的功能位。

**插件自身不收集、不上传任何其他数据**：无统计、无埋点、无崩溃上报。
关掉 AI 辅助后不再产生任何网络请求。

## 结构

```
plugins/
└── packages/
    ├── external/                        第三方可发布插件（本仓库的插件在这里）
    │   └── com.bluefish.prompt_bubbles/ 提示词气泡
    │       ├── manifest.json
    │       ├── main.js              入口
    │       ├── core.js              数据模型与纯函数
    │       ├── storage.js           存档读写
    │       ├── actions.js           复制 / 插入 / 发送
    │       ├── channel-api.js       公开 API
    │       ├── ui-page.js           管理页面
    │       ├── ui-composer.js       输入框上方气泡条
    │       └── src/                 TypeScript 源码
    └── internal/                        预留（仅占位，未使用）
```

## 构建与测试

```bash
cd plugins/packages/external/com.bluefish.prompt_bubbles

npm i -g typescript        # 若尚未安装
tsc -p tsconfig.json       # 产物 → ../../../../dist/com.bluefish.prompt_bubbles/
tsc -p tsconfig.test.json  # 测试用产物 → dist-test/
node --test tests/core.test.js

# 打包（本机无 zip 命令，走 Python zipfile；脚本不入库）
python3 build_toolpkg.py   # 产物 → artifacts/，出包前会校验文档版本一致
```

`.toolpkg` 内 `manifest.json` 与 `main.js` 必须在 **zip 根目录**，否则导入会报
`Cannot read marketplace provenance from main entry`。

## 版本号规则

三处必须完全一致：

| 位置 | 形式 |
| --- | --- |
| `manifest.json` → `version` | `1.4.0` |
| git tag | `v1.4.0` |
| Release 附件名 | `com.bluefish.prompt_bubbles-1.4.0.toolpkg` |

自查：

```bash
grep -m1 '"version"' plugins/packages/external/com.bluefish.prompt_bubbles/manifest.json
git tag --list | sort -V | tail -1
ls artifacts/*.toolpkg
```

## 插件列表

| 插件 | ID | 版本 | 说明 |
| --- | --- | --- | --- |
| [提示词气泡](plugins/packages/external/com.bluefish.prompt_bubbles/README.md) | `com.bluefish.prompt_bubbles` | 1.4.0 | 常用提示词存成气泡，内嵌聊天输入框上方，点一下即用 |

## 反馈

欢迎在 [Issue](https://github.com/nawu964-dotcom/operit2-prompt-bubbles/issues) 里提建议、报问题，
或者在插件市场留言，我会看。

## 许可证

各插件自带 `LICENSE`。本仓库默认 MIT。
