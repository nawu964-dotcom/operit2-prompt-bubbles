# 提示词气泡 · Prompt Bubbles

**把常用提示词存成气泡，点一下就用。**

聊天输入框上方常驻一排气泡，点一下即复制 / 插入 / 直接发送；也能从侧边栏打开管理页统一维护。
不用每次翻聊天记录找模板，也不用反复手打长指令。

> Operit2 插件 · `com.bluefish.prompt_bubbles` · MIT · **[⬇ 下载最新版](https://github.com/nawu964-dotcom/operit2-prompt-bubbles/releases/latest)**

---

## 解决什么问题

写长提示词（交接模板、排查流程、角色卡规矩）时，每次都复制粘贴很烦；
存进备忘录又要来回切 App。这个插件把常用片段变成**输入框上方的胶囊气泡**，
一眼可见、一点即用，还能按分类归拢、置顶常用项。

## 界面

| 聊天内嵌气泡条 | 管理页面 | 片段编辑 |
| --- | --- | --- |
| 管理页面 | 片段编辑 |
| ![page](docs/screenshots/page.png) | ![edit](docs/screenshots/edit.png) |

<!-- 聊天内嵌气泡条截图待补：docs/screenshots/composer.png -->

<!-- 截图说明：三张图分别对应「输入框上方那排气泡」「侧边栏管理页」「新增/编辑片段表单」 -->

## 功能

- **两种呈现方式，可自由组合**
  - **聊天内嵌**：气泡条贴在聊天输入框上方，不用开页面、不需要任何额外权限。
  - **页面**：侧边栏 / 工具箱打开管理区，顶部同样是一排可点的胶囊气泡。
  - 支持「页面 + 内嵌」同时开启，选择立即持久化，重启 App 后保持。
- **每条片段自带动作**：复制到剪贴板 / 插入输入框 / 直接发送，逐条单独配置。
- **管理能力**：标题、内容、分类、图标、置顶、手动上下排序、实时搜索过滤。
- **内置片段**：交接文档模板、长排查指令、角色卡规矩、继续上一轮、三句话总结，可编辑可删除，也能一键补回。
- **导入导出 JSON**：带 `format` / `version` 字段，可直接分享片段包；导入按标题去重合并，同 `id` 覆盖。

## 下载

从 [Releases](https://github.com/nawu964-dotcom/operit2-prompt-bubbles/releases/latest) 下载编译好的插件包：

- [com.bluefish.prompt_bubbles-1.0.1.toolpkg](https://github.com/nawu964-dotcom/operit2-prompt-bubbles/releases/download/v1.0.1/com.bluefish.prompt_bubbles-1.0.1.toolpkg)
- [SHA256SUMS](https://github.com/nawu964-dotcom/operit2-prompt-bubbles/releases/download/v1.0.1/SHA256SUMS)

## 安装

1. 下载上面的 `.toolpkg` 文件。
2. Operit → 插件管理 → 导入包 → 选择该文件。
3. 启用后侧边栏与工具箱会出现「提示词气泡」入口（没出现就重启一次 Operit）。

校验下载完整性：

```bash
sha256sum -c SHA256SUMS
```

也可以在 Operit 插件库里搜「提示词气泡」直接安装（已提交，审核中）。

## 配置

打开侧边栏「提示词气泡」，在**呈现方式**里三选一：

| 选项 | 效果 |
| --- | --- |
| 仅页面 | 只有侧边栏入口，输入框上方不显示气泡条 |
| 仅聊天内嵌 | 气泡条贴在输入框上方，不进页面也能用 |
| 页面 + 内嵌 | 两者都在（默认推荐） |

也可以用命令切换：

```
/bubbles mode page|composer|both   切换呈现方式
/bubbles list                      列出片段与当前方式
/bubbles selftest                  自检
/bubbles autolog                   查看启动日志（验证开软件自启）
```

**置顶优先**开关：开启时置顶片段排在最前；关闭后按你自己的手动顺序排。

## 数据存在哪

```
<插件空间目录>/prompt_bubbles/data.json     片段与设置
<插件空间目录>/prompt_bubbles/startup.log   启动日志（最近 30 条）
```

插件不联网、不上传任何内容。备份就是拷走 `data.json`。

## 常见问题

**Q：输入框上方没看到气泡条？**
先把「呈现方式」切到「仅聊天内嵌」或「页面 + 内嵌」，然后确认插件是启用状态。

**Q：点「插入」没反应？**
「插入」依赖宿主的输入钩子：点完之后**需要点一下输入框**、让输入内容发生变化，才会把片段填进去（保留你已打的字）。若宿主不支持输入钩子，会自动回落成复制到剪贴板，界面会提示。

**Q：点「发送」提示没有当前对话？**
「直接发送」需要一个活动对话。先在 Operit 里打开任意对话即可。

**Q：界面白屏？**
本插件所有图标只用 Material PascalCase 名、容器子节点一律走 `content` 数组——这两条是最容易导致整个渲染树丢失的原因。若你二次开发后白屏，先查这两处。

**Q：能装在其他 Operit 版本上吗？**
需要支持 ToolPkg API `2.0.0` 与 `registerChatComposerSlot` 的 Operit2。

## 开发

```bash
npm i -g typescript          # 需要 tsc
tsc -p tsconfig.json         # 产物→ dist/com.bluefish.prompt_bubbles/
tsc -p tsconfig.test.json    # 测试用产物→ dist-test/
node --test tests/core.test.js
python3 _build/pack.py . ../dist-out   # 打包（本机无 zip 命令）
```

目录结构：

```
plugins/packages/external/com.bluefish.prompt_bubbles/
├── manifest.json
├── README.md / LICENSE / CHANGELOG.md / NOTICES.md
├── tsconfig.json / tsconfig.test.json
├── resources/logo.svg
├── src/
│   ├── main.ts            入口：路由、导航、composer slot、钩子、命令
│   ├── core.ts            数据模型与纯函数（无宿主依赖）
│   ├── storage.ts         存档读写
│   ├── actions.ts         复制 / 插入 / 发送
│   ├── channel-api.ts     公开 API（manifest.public_api 指向此处）
│   ├── ui-page.ts         管理页面
│   ├── ui-composer.ts     输入框上方气泡条
│   └── host.d.ts          宿主全局类型声明（最小子集）
└── tests/core.test.js
```

## 许可证

MIT，见 [LICENSE](LICENSE)。