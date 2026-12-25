# Changelog

本文件遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

版本号三处一致：`manifest.json` 的 `version` ＝ git tag `v<version>` ＝ Release 附件名 `<包名>-<version>.toolpkg`。

## [1.6.8] - 2026-12-25

### Changed
- `api_version` 升到最新 `2.0.1`（manifest.json / package.json），代码未做任何其他改动，只按新 API 版本重新声明。
- 首次安装的默认呈现方式由「仅页面」改为「仅聊天内嵌」（`defaultConfig().mode` 与未知 mode 回落值都改为 `composer`）。已有存档里用户自己选过的 mode 保持不变。

## [1.6.7] - 2026-12-16

### Changed
- 仅升版本号，代码与 1.6.6 / 1.6.5 完全一致（无功能、无行为变更）。用于重新走一次市场发布流程。

## [1.6.6] - 2026-12-16

### Changed
- 仅升版本号，代码与 1.6.5 完全一致（无功能、无行为变更）。用于重新走一次市场发布流程。

## [1.6.5] - 2026-12-16

### Removed
- **整段删除「插入」功能**。宿主没有把文本写进聊天输入框的 API，`ChatInputHook` 只能在 `input_changed` / `submit_requested` 时返回 `Replace`，用户点完永远是「没反应」，所以不再保留半成品。

具体删掉的东西：

- `core.ts`：`SnippetAction` 收窄为 `'copy' | 'send'`；`ACTIONS` 去掉 insert 项；Markdown 导出的动作中文表去掉 insert。
- `actions.ts`：删除 `IPC_PENDING` 常量与整个 `insert` 分支（含 v1.6.4 的双通道兜底）。
- `main.ts`：删除 `pendingText` / `pendingAt` / `pendingChatId` / `PENDING_TTL_MS` 状态、`safeIpc` 助手、`onChatInput` 钩子、`registerChatInputHook` 注册、`/bubbles insert` 子命令，以及 selftest 里那条 insert 自检。
- `ui-composer.ts` / `ui-page.ts`：长按菜单去掉「插入」按钮；「组合插入」改为「组合复制」，直接走复制动作，不再依赖对话 id。
- `manifest.json` / `README.md`：简介与文档去掉「插入」，说明改成「已移除」。

### Migration
- 旧存档里 `action: 'insert'` 的片段在 `normalizeSnippet` 时自动回落成 `copy`，不丢内容、不需要手动改。

## [1.6.4] - 2026-12-16

### Changed
- **旧存档的 7 天统计不再空白**：新增 `backfillUsage`，启动时若 `usage` 为空，则把每条片段的 `usedCount` 按其 `lastUsedAt` 一次性摊平进按日表。这是「已知信息的最优还原」，不是伪造逐日分布；回填后 `usage` 非空，不会覆盖后续真实数据，重复启动也只做一次。
- **「插入」改成双通道**：宿主没有写聊天输入框的 API，原来只靠暂存 + 等 `input_changed`，用户点完没有任何即时反馈。现在暂存的同时也写剪贴板，提示语改为「已就绪：按发送键或输入任意字符会自动填入（也已复制）」，暂存没触发时长按粘贴即可。

### Docs
- README「点插入没反应」问答改写为双通道说明；manifest 简介与英文简介同步去掉「插入对话框无法实现」的旧说法。

## [1.6.3] - 2026-12-16

### Fixed
- **合并模式导入会重置其他设置**：导入只含部分 `config` 字段的文件时，`composerLimit`、`aiContextLimit`、`sortMode` 等会被回落成默认值。改为按字段增量合并，缺的字段保留原值。
- **连续两次「保留两份」产生同名重复**：现在依次生成「（导入版）」「（导入版2）」…，标题不再重复。
- **回收站不进导出**：导出新增「回收站」勾选，删除的片段可以随备份一起搬走。
- **`/bubbles diff` 比较规则说明**：命令实现在 `main.ts`，只比较片段的标题与正文；链与设置的差异未纳入（文案已同步修正，不再声称支持）。
- **命令行 `/bubbles export` 丢历史版本与占位符记忆**：补齐 `includeHistory` / `includeHolderValues` / `includeTrash`。
- **7 天统计只按最近一次使用计数**：新增按日使用事件表 `usage`，每次点击真实累加；旧存档无该字段时回落到原逻辑。
- `removeSnippet` 补文档说明（v1.6.0 起语义为移入回收站），避免被当成硬删除。

## [1.6.2] - 2026-12-16

### Fixed
- **导入不还原片段链与设置**：导出的备份带 `chains` / `config`，导入却只写片段，等于备份不完整。现在两种都会还原（合并模式下链按 id 覆盖，其余保留）。
- **只勾「链 + 设置」的导出文件无法导入**：片段为空时原先直接抛「没有可导入的片段」，现在只要带链或设置就允许导入与预览。
- **快速连续操作丢更新**：连点两次同一片段 `usedCount` 只加 1；快速连删两条只有一条进回收站。改为按增量合并使用计数、按 id 差分合并回收站。
- **「另存为新片段」实际只写草稿**：气泡条长按菜单里的这一项改为直接新建片段并落盘，不再要求去页面手动保存。
- `/bubbles export` 补齐 `includeChains` / `includeConfig` 显式选项。

## [1.6.1] - 2026-12-15

### Fixed
- **1.6.0 打包时未把编译后的 js 拷回插件目录，实际运行的是 1.5.0 逻辑**，导致回收站、导出勾选、导入三策略、占位符提示、7 天统计全部不生效。本版已重新编译并同步产物。
- 「跳过」导入遇到同 id 片段时会把原片段内容覆盖，现改为真正跳过。
- `{{对话标题}}` 被误报为未定义占位符，已加入内置白名单。
- 回收站条目 `deletedAt` 为 0（旧数据）时会被 30 天策略立即清除，现保留。
- 导出选项里「链」与「设置」不再合并成一个开关，可分别勾选。
- 回收站新增「清理超过 30 天」入口；超过 50 条时优先淘汰最旧的。
- `package.json` / `PUBLISH.md` 版本与仓库地址同步到当前版本。

## [1.6.0] - 2026-12-15

### Added
- 回收站、导出勾选、未定义占位符提示、最近 7 天文字统计及三种导入冲突策略。
- 长按菜单支持「另存为新片段」；新增 `/bubbles diff <路径A> <路径B>`。

### Fixed
- 修复快速连点使用计数丢失、快照被使用操作挤占及重复内容产生重复快照。
- 连续网络失败后停止自动模型尝试；增强插入钩子的提交阶段处理与启动诊断。

## [1.4.2] - 2026-12-08

### Fixed

1. **点「编辑」后表单不在眼前**：原来整页是一个滚动容器，编辑表单插在页面中部、编辑按钮却在底部列表里，
   点下去视口不动，表单落在屏幕上方看不见。
   现在 `editing` 非空时整页切成「编辑视图」——顶部是返回 / 标题 / 保存 / 取消，下面直接是表单，
   滚动容器从顶部开始，打开即在视口内。编辑期间列表不渲染，滚动位置不会被重排打断。
   「AI 草稿填入」与「历史版本填入」两条入口走同一套编辑视图。
   采用 A 档（不依赖宿主滚动 API），依据：`ScrollArea` 只暴露 `axis / trackVisibility / thumbVisibility / content`，
   宿主没有 `ScrollState` / `scrollTo`，无法做「打开后滚到某处」。

2. **设置页频繁刷新跳动**：
   - 提示条原本是参与布局的卡片，出现 / 消失都会改变整列高度把下方内容推走。
     现在改成不参与布局的浮层（`align('bottomStart') + offset + zIndex`，与气泡条同一套做法），
     出现与消失都不改变页面内容高度。
   - 各分区卡片与列表项都补了稳定 `key`，页面根、滚动容器、内容列也挂 `key`，
     搜索、切分类、保存、开关设置时宿主复用同一节点，滚动位置不再跳回顶部。
   - `draft-poll` 的 1.5 秒轮询：进入编辑视图后直接停表，草稿消费成功后立刻 `clearInterval`，
     不再每 1.5 秒空转读文件、重置表单。

### Added

3. **编辑视图的未保存改动保护**：点返回 / 取消时若表单与进入时不一致，先出「丢弃并返回 / 继续编辑」二次确认，
   避免误触丢内容。保存与删除成功不弹确认。

### Changed

4. **内置片段的默认动作统一为「复制」**：`交接文档` `长排查指令` `角色卡规矩` `继续上一轮` `三句话总结` 五条内置片段，
   原先有三条写死成「发送」「插入」，新装用户第一次点会直接把内容发进对话或插进输入框。
   现在全部默认「复制」，要改动作在编辑页逐条改。新建片段与旧存档的非法动作值也都回落到「复制」。

### Notes

- 数据格式未变，`data.json` 字段与 1.4.0 完全一致，可直接回退。
- 气泡条（`ui-composer.ts`）逻辑未改动，胶囊高度保持原尺寸。
- 已知限制：编辑视图是整页替换，编辑期间看不到气泡预览与管理列表，保存或返回后回到列表视图。

## [1.4.0] - 2026-12-07

### Added

1. **片段版本历史**：每条片段保留最近 5 个历史版本。编辑保存且内容真的变了才推入一条，超过 5 条丢弃最旧的。
   管理页每条片段加「历史」按钮，列出保存时间与字数，点「恢复此版本」把内容填回编辑表单，**由你确认后保存，不自动覆盖**。
   `Snippet` 新增 `history: { content, savedAt }[]`，旧存档补空数组；导入导出 JSON 时随片段一起走。

2. **占位符记住上次填的值**：`Snippet` 新增 `holderValues`，点带占位符的气泡时自动预填上次填过的值，只需改动的部分。
   同一个占位符名在不同片段里各自独立记忆。编辑表单加「清空占位符记忆」按钮。旧存档补空对象。

3. **单条「帮我改」（定向改写）**：管理页每条片段加「帮我改」按钮，可写改写要求（缩短到 100 字 / 换成更直接的语气 / 加上输出格式要求），
   可选带上当前对话最近 N 条作参考。生成结果先进预览，点「采用」才入库，**永不自动覆盖原内容**。
   走 `callModelAuto`，失败时如实显示已试过的功能位。「帮我写」与「批量优化」行为不变。

4. **片段链（分步工作流）**：新增 `SnippetChain`，独立存储在 `data.json` 的 `chains` 字段，与 `snippets` 平级。
   管理页新增「片段链」区：新建链、勾选步骤、改名、删除。点「开始」只执行第一步，界面显示「第 N/M 步」与「下一步」按钮。
   链里某条片段被删除时自动跳过并在链管理区标红提示。链的执行状态存在组件状态里，不落盘，重启回到未开始。

5. **使用统计与清理建议**：管理页新增「统计」区，纯本地计算，不发任何请求。
   分三组列出：从未用过（建议删）、超过 30 天没用（建议归档）、高频使用（建议置顶）。
   删除走二次确认（再点一次「确认删除」），置顶一键生效。显示总片段数、分类数、累计点击次数。

6. **快照备份轮转**：每次保存前额外留一份 `data.json.1` ~ `data.json.5`，满 5 份丢最旧。
   管理页加「查看可用快照」与「恢复最新快照」，恢复走二次确认。**轮转失败不阻塞正常保存**。

7. **搜索增强**：从只搜标题扩展为标题 + 正文 + 拼音首字母。
   正文命中时显示命中处前后各 20 字的上下文片段；输入 `jjd` 能匹配「交接文档」。
   搜索框 placeholder 改为「搜标题 / 正文 / 拼音首字母」。保留原有 `filterSnippets`，另加 `searchSnippets`。

8. **分类着色**：每个分类按名称哈希固定分配一个颜色。气泡条与页面气泡左侧加一个 8dp 小色点，
   **不改气泡高度与尺寸**。设置页加「显示分类色点」开关，默认开。

9. **导出 Markdown 清单**：按分类分组，每条写「## 标题」「动作 / 分类 / 置顶」「```正文```」。
   导出前先弹预览，确认后才写文件；失败时提示真实原因，不静默。

10. **`/bubbles send <标题>`**：按标题精确匹配片段并执行发送。
    若该片段原本动作不是 send，仍按 send 执行并提示。找不到标题时明确报错并列出全部标题。usage 与 args.options 已同步。

11. **自检扩充到 26 项**：新增历史上限、内容未变不推历史、搜索三路命中、链跳过已删片段、快照轮转上限、分类色点、Markdown 导出、旧存档补三字段。

### Changed

- **manifest 简介精简**：从 1.3.1 的 253 字压到 316 字版本（合并了新增功能后反而更短），只写用户能感知的功能，不写版本演进与实现细节。
- **删除二次确认**：删除链、删除片段、恢复快照统一改为「再点一次确认」，不再一点就删。

### 已验证

- `tsc -p tsconfig.json` 零错误；8 个编译产物 `node --check` 全过。
- `node --test tests/core.test.js` **45 项全过**（新增 15 项：历史推入与淘汰、内容未变不推、restoreHistory、占位符记忆三件套、holderPrefill 排除内置、链跳过已删、搜索三路命中、contentExcerpt、快照轮转、分类色点、usageReport、exportMarkdown、findSnippetByTitle、normalizeChains）。
- `/bubbles selftest` 真机跑通，26 项全 PASS。
- 组件与图标仍逐个对照宿主 SDK 白名单（未新增任何图标名）。
- 分类色点用 `Modifier.size(8,8).background(...)`，不参与胶囊高度测量，气泡条尺寸保持 1.2.1 原样。

### 数据兼容

- 旧 `data.json` 直接可用：`history` 补 `[]`、`holderValues` 补 `{}`、`chains` 补 `[]`、`showCategoryDot` 补 `true`。
- 顶层结构保持 `{ version, snippets, config, rev }`，新增 `chains` 字段。
- 旧 JSON 导入导出格式不变。

## [1.3.1] - 2026-12-06

### Fixed

1. **AI 生成内容被截断在半句**（最严重）：1.3.0 只判 `finishReason === 'tool_call'` 为失败，`length` 被当成功放过去，用户看到的就是半截正文。
   现改为读 `finishReason`，并额外做「断句检测」——正文末尾没有收尾标点就判为疑似截断。实测四种需求全部断在「1.」这条中间，不是随机现象，是硬上限。
2. **三个回落功能位指向同一个模型，回落等于没回落**：实测本机 `TITLE_GENERATION` / `SUMMARY` / `TRANSLATION` 全部绑 `deepseek-v4-flash`（同一 provider），回落到谁都一样被掐。
   现把 `CHAT` 加进候选并排第一（本机绑的是另一家的 `trae-cn/deepseek-v4.1-flash`），才有真正回落的意义。
3. **提示词一上来就要求四段式，小模型写不完**：`SYSTEM_WRITE` 改成「先出骨架」——标题一行 + 角色/任务/约束/输出各一句，每句一行，再按档位补字数。原来要求「正文要明确：角色、任务、约束、输出格式」这种长段落，flash 在有限 token 内必然写到一半被掐。
4. **预览卡只显示前 300 字，看不出是模型截的还是界面截的**：改成 `ScrollArea` 全文可滚，并在卡片底部显示「共 N 字」。
5. **状态提示被气泡条整个盖住**（截图中「已存入草稿…」只露半截）：`notice` 和气泡条同处一个 `UI.Box`，而 Box 是层叠容器（SDK 注释：`Child nodes drawn in stacking order`），气泡条画在后面把提示盖住了。
   现改为**不参与布局的浮层**：`align('bottomStart') + offset(0, -44) + zIndex(20)`，落在气泡条上方空隙里；`offset` 只做视觉平移、不改测量尺寸，所以它出现和消失都不会让输入框上下跳。同时加不透明胶囊底 + 白字，`maxLines: 1`，文案缩短到一行能放下。

### Added

6. **截断时自动续写一次**：把已输出内容作为 `ASSISTANT` 轮喂回模型，让它接着写；拼接口会去掉重复的重叠片段。只续一次，避免无限循环烧额度。
7. **预览卡如实提示截断与续写**：被截断时显示「⚠ 输出可能被模型截断（实际功能位 XXX）」，续写过会标「（已自动续写一次）」。
8. **设置页新增「生成长度」三档**：短（120 字）/ 标准（300 字）/ 详细（600 字），存 `config.aiLength`，旧存档缺省补 `normal`。
   界面上同时写明：输出长度最终由功能位绑定的模型决定，插件无法设 token 上限（宿主 `CallOptions` 只有 `functionType` / `turns` / `recordTokenUsage` / `enableThinking`，没有 `maxTokens`）。
9. **自检扩充到 18 项**：新增「回落首位是 CHAT」「截断检测」「提示词骨架四段」「三档措辞不同」「旧存档补 aiLength」。

### 已验证

- `tsc -p tsconfig.json` 零错误；8 个编译产物 `node --check` 全过。
- `node --test tests/core.test.js` **28 项全过**（新增 6 项：CHAT 优先级、`looksTruncated` 六种边界、三档提示词骨架、旧存档补 `aiLength`、非法值回落、默认配置）。
- 宿主 API 事实核实：`CallOptions` 无 `maxTokens` / `temperature`，所以「调低限制」这条路本身不存在；能动的只有提示词措辞与功能位选择。
- 修饰符白名单核实：`offset` / `zIndex` / `align` / `matchParentSize` 均在 `ComposeModifierName` 内。

### 兼容

- 旧 `data.json` 直接可用，新增字段全部有缺省值。
- 旧 JSON 导入导出格式不变。

## [1.3.0] - 2026-12-06

### Fixed

1. **`/bubbles insert` 是空头支票**：usage 里写了这条命令，但主模块根本没有对应分支，执行只会「未知命令」。现已补上 `insert` 分支，与界面「插入」走同一条暂存链路。
2. **「插入」会串对话**：原来暂存内容不限时、不校验对话，切到别的对话后点输入框，会把上一条对话的文本填进去。现加 60 秒有效期与对话校验，超时或换对话自动作废并提示。
3. **「发送」失败没有提示**：`runAction` 原来不等待真实回执就当成功，发送失败界面毫无反馈。现改为等待回执，失败返回 `ok:false` 并在界面提示原因。
4. **批量优化没有停止按钮、数字不准**：已补「停止」按钮，计数按真实完成条数显示。
5. **置顶优先时上下移行为不一致**：原来跨组移动会静默无效。现 `moveSnippet` 返回 `{data, moved}`，跨组时拒绝并给出提示；置顶优先开启时上下移只在同组内生效。
6. **管理页改完气泡条不刷新**：原来要重启 Operit 才看到变化。现存档带递增修订号 `rev`（取磁盘与内存较大值再 +1，避免并发回退），气泡条轮询比对后自动刷新。
7. **`splitTitle` 残留星号**：`「**标题：** xxx」` 这种写法，清洗后结尾 `**` 会残留进界面。已修正正则并在清洗时二次剥离。
8. **导入提示只给一个数**：现在分别给出新增 / 覆盖 / 跳过条数。
9. **图标选择器只显示图标**：改为 `{icon, label}`，选择器里显示中文名（如「复制」「星标」），不用再猜图形。
10. **IPC 拿不到对话列表**：`Tools.Chat.listAll()` 返回 Promise，同步取值会拿到 `[object Promise]`。相关处理器已改为 async。

### Added

11. **长按气泡出二级菜单**：复制 / 插入 / 发送 / 编辑 / 加入组合，不必进页面改动作。实现用 `Modifier.defaultMinSize(48,48).tapGestures({onLongPress})` + `Surface.onClick` 走单击，按钮触控目标按 48dp 改造。
12. **组合插入**：勾选 2–3 条拼成一次插入。
13. **变量占位符**：内容里写 `{{日期}}` `{{时间}}` `{{对话标题}}` 等，点气泡时弹输入框填值；`{{日期}}` `{{时间}}` `{{对话标题}}` 自动取值，其余留空由你填。无占位符时行为不变。
14. **最近使用排序**：每条片段记录 `usedCount` / `lastUsedAt`（旧存档补 0），气泡条可按「最近使用」排，与置顶优先叠加。
15. **气泡条显示条数可调**：新增 `composerLimit`，5 / 8 / 12 三档，可在设置页直接改；超出部分在气泡条上横向滑动查看。

### Fixed（追加，2026-12-06 复测后）

- **气泡栏被撑高、多了「⋯」按键**：1.3.0 首版给三个胶囊加了 `defaultMinSize(48,48)` 并把内边距从 `10/6` 放大到 `12/8`，导致整条气泡栏变高、下方留大块空白；另新增了一个常驻「⋯」按钮。已按 1.2.1 逐项回退：三个胶囊去掉 `defaultMinSize`、padding 恢复 `10/12/6/6` 与 `10/6/6/6`，`morePill` 整段删除（不留替代按钮），设置页与 README 指向「⋯」的文案改为「横向滑动查看」。长按菜单保留（`tapGestures.onLongPress`），面板里的真 `Button` 仍保留 48dp 触控目标。
16. **`/bubbles aitest` 更可靠**：新增 `callModelAuto`，按 `TITLE_GENERATION → SUMMARY → TRANSLATION` 依次回落，并带回实际尝试过的功能位列表。
17. **`/bubbles selftest` 扩充**：新增 6 项自检。

### Changed

18. **删除 `RunOptions`**：`runAction(snippet, chatId?, text?)` 签名简化。
19. **文档同步**：manifest 升至 `1.3.0`，README / NOTICES 同步更新。

### 已验证

- `tsc -p tsconfig.json` 零错误；8 个编译产物 `node --check` 全过。
- `node --test tests/core.test.js` 22 项全过（含占位符提取去重 / 自动值 / 替换 / 留空保留、组合插入拼接、`splitTitle` 三种格式、导入导出往返、`importPayload` 的 added/updated/skipped 边界、置顶排序、跨组移动拒绝、使用次数与时间、最近使用同组排序、旧存档补字段、条数档位、图标选项校验）。
- 源码用到的 17 个 `UI.*` 组件与 25 个图标名已逐个对照宿主 SDK 白名单。
- 改动前后与已发布 1.2.1 包逐字节 `cmp` 核实过基线；三处备份已完成，回滚步骤见仓库根 `ROLLBACK.md`。

## [1.2.1] - 2026-12-04

### Changed

- **去掉「保存到侧边栏」按钮**：三个按钮横向排不下，「编辑后保存」被截断显示不全。现保留「复制到剪贴板」与「编辑后保存」。
- **按钮行改用 `FlowRow`**（原为 `Row`）：宽度不够时自动换行，不会再把最后一个按钮截断。
- 「丢弃」并入同一组 FlowRow，不再占独立一行。

### 已验证

- `FlowRowProps` 确认支持 `runSpacing` / `spacing` / `fillMaxWidth`。
- `tsc` 零错误（同步清理了未使用的 import）。

## [1.2.0] - 2026-12-04

### Added

- **AI 生成结果多种去向**：生成后的预览卡上现在有三个选择：
  - **保存到侧边栏**：直接存成一条气泡片段（分类自动标为「AI 生成」），不用再进页面。
  - **复制到剪贴板**：只取提示词正文，方便粘到别处。
  - **编辑后保存**：仍然先去页面编辑表单，改完再入库。
- 「丢弃」单独一行，避免误点。

### 已验证

- `upsertSnippet` 实测：5 条 → 6 条，新增条目字段完整（id / title / content / category / icon / action）。
- `tsc` 零错误。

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