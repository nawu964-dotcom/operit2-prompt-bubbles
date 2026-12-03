# 插件库上架字段清单

逐项填好，可直接复制粘贴到 Operit 插件库发布页。
字段值全部取自包内实际文件，无占位。

| 字段 | 值 |
| --- | --- |
| **名称（中文）** | 提示词气泡 |
| **名称（英文）** | Prompt Bubbles |
| **插件 ID** | `com.bluefish.prompt_bubbles` |
| **版本** | `1.0.0` |
| **一句话简介** | 把常用提示词存成气泡，点一下就用 |
| **简介（中文，长）** | 把常用提示词存成胶囊气泡，点一下就用：气泡条直接内嵌在聊天输入框上方，或从侧边栏页面统一管理。支持复制 / 插入 / 直接发送、分类、置顶、搜索与 JSON 导入导出。 |
| **简介（英文，长）** | Save frequently used prompts as capsule bubbles and use them in one tap: inline above the chat input, or managed from a sidebar page. Copy / insert / send, with categories, pinning, search and JSON import-export. |
| **分类** | 效率工具 |
| **图标路径** | `resources/logo.svg` |
| **侧边栏图标名** | `ChatBubble`（Material PascalCase） |
| **入口位置** | 主侧边栏 `main_sidebar_plugins` + 工具箱 `toolbox`，order = 23 |
| **作者** | 蓝色大肥鱼 |
| **许可证** | MIT |
| **API 版本** | ToolPkg API `2.0.0` |
| **清单格式版本** | `schema_version: 1` |
| **安装作用域** | `device` |
| **默认启用** | `false` |
| **依赖（必须）** | 无 |
| **依赖（可选）** | `com.operit.character_cards` ≥ `0.1.0` —— 装了可与角色卡设定配合使用，不装也能完整运行 |
| **权限说明** | ① **剪贴板写入**——点「复制」动作时使用；② **文件选择器**——导入 / 导出 JSON 时使用。**不需要悬浮窗权限，不联网、不上传任何内容。** |
| **数据存储** | `<插件空间目录>/prompt_bubbles/data.json`（本地，不上传） |
| **公开 API** | `src/channel-api.ts` |
| **截图（3 张）** | `docs/screenshots/composer.png`（输入框上方气泡条）<br>`docs/screenshots/page.png`（侧边栏管理页）<br>`docs/screenshots/edit.png`（片段编辑表单） |
| **仓库地址** | https://github.com/nawu964-dotcom/operit2-prompt-bubbles |
| **Release 附件名** | `com.bluefish.prompt_bubbles-1.0.0.toolpkg` |
| **附件大小** | 42294 字节 |
| **校验文件** | `SHA256SUMS`（GNU 格式） |
| **最低宿主要求** | 支持 ToolPkg API `2.0.0` 与 `registerChatComposerSlot` 的 Operit2 |
| **关键词 / 标签** | 提示词、片段、气泡、快捷输入、prompt、snippet、template |

## 发布前自查

- [x] `manifest.json` 的 `version` 与 CHANGELOG 顶条一致（1.0.0）
- [x] 归档根有 `manifest.json`，`main` 指向 `dist/com.bluefish.prompt_bubbles/main.js`
- [x] `public_api` 指向归档内实际存在的 `src/channel-api.ts`
- [x] 图标全部为 Material PascalCase 名（`ChatBubble` / `Mic` / `Star` 等）
- [x] `tsc` 编译零报错
- [x] `node --test tests/core.test.js` 9/9 通过
- [x] 真机安装并启用，`/bubbles selftest` 5/5 通过
- [ ] GitHub 仓库推送与 Release（需凭据）
- [ ] 三张界面截图（需 UI 自动化权限）