# 插件库上架字段清单（v1.0.4）

> 本文件是给上架时直接照拄的字段表。末尾附实测得出的图标机制教训。

## 一、直接填给市场的文本

| 字段 | 值 |
| --- | --- |
| **名称（中文）** | `提示词气泡` |
| **名称（英文）** | Prompt Bubbles |
| **插件 ID** | `com.bluefish.prompt_bubbles` |
| **当前版本** | `1.0.4` |
| **一句话简介** | 把常用提示词存成气泡，点一下就用 |
| **简介（长）** | 见下方「简介原文」段，可直接复制 |
| **分类** | `life_entertainment` |
| **作者** | `nawu964-dotcom` |
| **许可证** | MIT |
| **API 版本** | ToolPkg API `2.0.0` |
| **清单格式版本** | `schema_version: 1`（市场侧 `formatVer` 必须填 `toolpkg_v2`） |
| **安装作用域** | `device` |
| **默认启用** | `false` |
| **依赖（必须）** | 无 |
| **依赖（可选）** | `com.operit.character_cards` >= `0.1.0` |
| **权限说明** | ① 剪贴板写入——点「复制」动作时使用；② 文件选择器——导入 / 导出 JSON 时使用。**不需要悬浮窗权限，不联网、不上传任何内容。** |
| **数据存储** | `<插件空间目录>/prompt_bubbles/data.json`（本地，不上传） |
| **公开 API** | `src/channel-api.ts` |

## 二、简介原文（直接复制）

```
把常用提示词存成胶囊气泡，点一下就用：气泡条直接内嵌在聊天输入框上方，或从侧边栏页面统一管理。支持复制 / 直接发送、一键新建对话，以及分类、置顶、搜索与 JSON 导入导出；状态提示可在设置里自行开关。

开源仓库（源码全部公开）：https://github.com/nawu964-dotcom/operit2-prompt-bubbles
欢迎在仓库 Issue 里提建议、报问题，或者在插件市场留言，我会看。

说明：「插入对话框」功能暂时无法实现。
```

## 三、图标机制（实测结论，重要）

### 已确认的事

**市场 CLI 没有图标上传参数。** `operit2 market publish` 全系列子命令的参数表里都没有任何图片 / 图标字段；创作者中心网页版也找不到入口。

**我们条目的「20」是由于标题被误填成 `2.0.0`。** 实证：`market show` 返回 `Market entry: 2.0.0`，而 `market my` 修正后返回 `Title: 提示词气泡`。

### 尚未确认的事（不要当成定论）

市场里确实大量插件标题带 emoji，也大量插件标题不带 emoji，所以**不能断定「图标就是标题首字符」**。例如 `个人成长编年史` 标题没有 emoji，列表里也没有出现「个」字占位。

因此存在两种可能，仍需你在 App 里实际看一眼确认：

1. 图标来自它发布时 `artifact` 阶段（`market publish artifact`）的某个我们没用过的参数；
2. 图标由市场前端根据包内 `resources/logo.svg` 或 `manifest` 的某字段解析而来。

### 实操建议

最稳妥的一招：**把想要的 emoji 放到标题最前面**（例：`💬 提示词气泡`）。市场里大量插件就是这么干的，风险最低、视觉效果最好。

包内 `resources/logo.svg` 已就位（797 字节，蓝底白色气泡），无论如何它应该保留——本机展示会用到。

## 四、按 CLI 上架的命令（如果走命令行）

```bash
# 1) 先改标题 / 简介（不改版本，不会产生新版本记录）
operit2 market publish update-entry \
  package-com-operit-prompt-bubbles-artifact-1-0-0 \
  "💬 提示词气泡" "<简介>" "<详情>" - - -

# 2) 再发版本记录
#    注意 formatVer 必须写 toolpkg_v2，写成 2.0.0 会报 FOREIGN KEY constraint failed
operit2 market publish version artifact \
  package-com-operit-prompt-bubbles-artifact-1-0-0 \
  1.0.4 toolpkg_v2 "<changelog>" \
  com-operit-prompt-bubbles - github_release_asset \
  <Release 资源 URL> \
  nawu964-dotcom operit2-prompt-bubbles v1.0.4 \
  com.bluefish.prompt_bubbles-1.0.4.toolpkg <sha256>
```

## 五、当前市场版本历史

| 版本 | 版本记录 ID | 说明 |
| --- | --- | --- |
| 1.0.3 | `...-v-1-0-3` | 修复版本号不一致被打回 |
| 1.0.4 | `...-v-1-0-4` | 修复三条审核意见，待审核 |

## 六、诚实话明

目录里没有 `docs/screenshots/` 下的三张截图，**该目录与实际不符，已从字段表中移除**。市场发布参数也不接受截图，存疑时不写优于写错的。
