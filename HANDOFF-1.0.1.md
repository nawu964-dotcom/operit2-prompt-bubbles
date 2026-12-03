# 提示词气泡 · 1.0.1 交接文档

> 写给下一次接手的人（或 AI）。读完这份就能直接续做。

## 一、当前状态

| 项 | 值 |
| --- | --- |
| 插件 ID | `com.bluefish.prompt_bubbles` |
| 版本 | `1.0.1`（manifest / git tag / 附件名 三处一致） |
| 仓库 | https://github.com/nawu964-dotcom/operit2-prompt-bubbles |
| 作者 | `nawu964-dotcom` |
| Release | `v1.0.1` id=`467771050`；`v1.0.0` 保留未动 |
| 附件 | `com.bluefish.prompt_bubbles-1.0.1.toolpkg` 53220 字节
| SHA256 | `8128159eedaaeee57050a6daf0ae4e52dd0a8a5ca43b5f88b36c7e575b40b5e8` |
| 市场条目 | `package-com-operit-prompt-bubbles-artifact-1-0-0`，**state: pending** |
| 市场版本记录 | `...-v-1-0-2`（❗ 不是 1.0.1，原因见第四节） |

自检：`/bubbles selftest` → **7/7 全过**。

## 二、1.0.1 改了什么

### 新增
- **一键新建对话**：页面按钮 + 气泡条左侧「+ 新对话」胶囊。
  底层 `Tools.Chat.createNew({ setAsCurrentChat: true })`，**不需要无障碍权限**。
- **状态提示开关** `config.showToast`（默认 true）。关掉后点气泡不弹任何提示。
- 命令：`/bubbles newchat`、`/bubbles insert <text>`。

### 变更
- 胶囊气泡**去掉麦克风图标**（页面 + 气泡条两处）。
- 状态提示改为 **5 秒自动消失**：`ctx.useEffect` + `setTimeout(5000)`，带 `clearTimeout` 清理。

### 移除
- **无障碍直插功能整段删除**：`insertIntoInput` / `findEditNode` / `EditTarget` 全删，
  包内已无任何 `Tools.UI` 引用。

### 修复
- 自检 `启动钩子可写日志` 误报。原因：日志是 **30 行滑动窗口**，写满后行数恒定，
  原判定 `after > before` 永远为假。改为比较内容是否变化。

## 三、关键技术结论（踩过的坑）

### 1. 宿主没有「写输入框」的原生 API
查遍 `toolpkg.d.ts` / `chat.d.ts` / `ui.d.ts`：
- `Tools.Chat` 只有 `listAll` / `sendMessage` / `createNew`，**没有 setDraft / prefill**。
- 唯一能写输入框的是无障碍 `Tools.UI.setText`，**需要用户授予 UI 自动化权限**。
- 因此按用户要求放弃，改为「暂存一次 / 回落剪贴板」。

### 2. .toolpkg 打包结构：manifest.json 必须在**根目录**
这是本轮最大的坑。两种结构对比：

- ❌ 错误：所有文件放在 `plugins/packages/external/<包名>/` 下
  → 导入报 `Cannot read marketplace provenance from main entry`。
- ✅ 正确：`manifest.json`、`main.js`、各 `.js` 全部在 zip **根目录**，
  `src/`、`docs/` 作为子目录。

`manifest.main` 也要相应从 `dist/<包名>/main.js` 改为 `main.js`。

### 3. manifest 字段只加有先例的
- `author` 是字符串数组，合法：`"author": ["nawu964-dotcom"]`。
- `homepage` / `repository` / `license` **在本机所有真实插件里都不存在**，
  schema 也查不到，加进去有加载失败风险 → 已删。仓库地址写在 README 里。

### 4. TypeScript 工程细节
- `tsc 7` 已移除 `moduleResolution: node10`，必须用 `node16`。
- 测试产物要单独 `tsconfig.test.json`（`outDir: dist-test`），
  不能直接 `tsc src/*.ts`（报 TS5112：有 tsconfig 时不允许命令行指定文件）。
- **`node --test tests/` 会把目录当文件跑而报 fail**，必须 `node --test tests/*.test.js`
  或直接 `node tests/core.test.js`。
- `setTimeout` / `clearTimeout` 需要在 `declare global {}` 块内声明才生效
  （host.d.ts 是模块，块外的 `declare function` 不全局可见）。
- 未使用变量会触发 `noUnusedLocals` 报错，可用 `void options;` 消解。

### 5. 本机环境的硬约束
- `/root`、`/tmp` 是 **proot 临时目录，重启即丢**。成果必须同步到 `/sdcard`。
- `/sdcard` 是 FUSE，**写不进 `.git` 内部对象**（Operation not permitted）。
  拷贝仓库用 `tar --exclude=.git`；要 git 操作就先 clone 到 `/root`。
- 插件导入必须用 **绝对路径**指向
  `/data/user/0/app.operit/files/runtime/identities/<id>/extensions/device/plugins/data/...`，
  用相对路径会报 `Relative file paths require a current file directory`。
- token 通过 `git clone https://x-access-token:$GH@github.com/...` 注入，
  输出用 `sed 's/github_pat_[^@]*/***@/'` 过滤，不写进任何文件。

## 四、遗留问题

### ❗ 市场版本号是 v-1-0-2，不是 1.0.1
1.0.1 在之前「重命名仓库」那轮被 `market publish version artifact` 占用过。
现在再发 1.0.1 会报 `version_conflict: Version 1.0.1 must be greater than existing version 1.0.1`。
只能发 1.0.2。内容指向同一份 v1.0.1 资产，功能一致。

### ❗ 市场条目仍 pending
`market search 提示词气泡` 返回 0 条。`market my` 显示 `state: pending`、`reasons: []`。
**CLI 没有任何下架 / 删除 / 催审命令**，只能等平台审核或去网页端处理。

### ❗ market show 查不到自己的条目
`market show <自己条目的 id>` 报 `market entry not found`，
所以无法从命令行读回市场里保存的简介原文核对。

## 五、复现构建

```bash
# 1. 仓库克隆到可写区
cd /root && git clone https://x-access-token:$GH@github.com/nawu964-dotcom/operit2-prompt-bubbles.git pb
cd pb/plugins/packages/external/com.bluefish.prompt_bubbles

# 2. 编译 + 测试
tsc -p tsconfig.json          # 必须零报错
tsc -p tsconfig.test.json
node tests/core.test.js       # 应 9/9

# 3. 打包（脚本见仓库 build_toolpkg.py，注意根目录结构）
# 4. 安装验证
operit2 package import <绝对路径>/xxx.toolpkg
operit2 package disable com.bluefish.prompt_bubbles
operit2 package enable  com.bluefish.prompt_bubbles
operit2 plugin exec bubbles selftest     # 应 7/7
```

## 六、上架命令（照抄可用）

```bash
# 首次上架
operit2 market publish artifact package "提示词气泡" @desc.md @detail.md \
  life_entertainment true 1.0.1 toolpkg_v2 - \
  com-operit-prompt-bubbles com.bluefish.prompt_bubbles github_release_asset \
  <assetUrl> nawu964-dotcom operit2-prompt-bubbles v1.0.1 \
  <assetName> <sha256> 2.0.0

# 追加新版本（版本号必须递增）
operit2 market publish version artifact <entryId> 1.0.2 toolpkg_v2 @changelog.md \
  com-operit-prompt-bubbles com.bluefish.prompt_bubbles github_release_asset \
  <assetUrl> nawu964-dotcom operit2-prompt-bubbles v1.0.1 \
  <assetName> <sha256> 2.0.0

# 只改标题 / 简介（不需要发新版本）
operit2 market publish update-entry <entryId> "提示词气泡" @desc.md - - -
```

注意：`@文件` 必须是**绝对路径**，相对路径会报错。

## 七、文件位置

| 内容 | 路径 |
| --- | --- |
| 最新安装包 | `/sdcard/Download/BlueFishApps/com.bluefish.prompt_bubbles-1.0.1.toolpkg` |
| SHA256 | `/sdcard/Download/BlueFishApps/SHA256SUMS` |
| 仓库工作副本 | `/sdcard/Download/BlueFishApps/prompt_bubbles-repo/`（无 .git） |
| 已安装包 | `/operitapp/data/extensions/device/packages/` |
| 插件存档 | `/operitapp/data/plugin_data/space/com.bluefish.prompt_bubbles/prompt_bubbles/` |
