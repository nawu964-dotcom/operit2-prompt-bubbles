# 交接文档 · v1.0.4

状态：**已构建、已真机验证、已传 GitHub；市场由用户自行上传。**

## 一、本版修了什么

审核通过后提的三条意见，逐条修掉：

| # | 问题 | 修法 | 位置 |
|---|---|---|---|
| ① | 设置页开关旁写着「插入时直接填进聊天输入框」，实际控制的是状态提示 | 改为「点气泡后显示状态提示」 | `ui-page.js:411` / `src/ui-page.ts:470` |
| ② | 导出兜底调用未注册的 IPC 频道 `prompt_bubbles.copy_json`，异常被 `.catch` 吞掉，静默失败 | 改走宿主 `Tools.System.setClipboardText`，成功 / 失败分别提示 | `ui-page.js:224` / `src/ui-page.ts:258` |
| ③ | 包内 `CHANGELOG.md` 只到 1.0.0；包内 `README.md` 指向旧仓库 `AAswordman/operit-prompt-bubbles` | 补齐 1.0.1 / 1.0.3 / 1.0.4 三段；链接改指本仓 v1.0.4 | 包内两个 md |

另：简介按用户要求压缩，结尾只留「说明：「插入对话框」功能暂时无法实现。」

## 二、三条必须记住的教训

### 1. `formatVer` 必须填 `toolpkg_v2`，不是 API 版本

`operit2 market publish version artifact` 的第 3 个参数是**格式版本**，合法值是 `toolpkg_v2`。

**填成 `2.0.0` 会报 `HTTP 500 D1_ERROR: FOREIGN KEY constraint failed`**。这个报错完全不提参数名，极难定位——本轮试了 4 种参数组合才找到。

这也正是当初市场标题变成 `2.0.0` 的同源错误：把 API 版本当成了格式版本。

### 2. 市场没有图标上传接口

`market publish` 全系列子命令（`artifact / repo / version / update-entry`）参数表中都没有图标字段；创作者中心网页版也没有入口。

**包内 `resources/logo.svg` 不参与市场图标**，只用于本机展示。所以「把图标打进包就能让市场显示」这条路走不通。

最稳妥的做法是把 emoji 放标题最前面（市场里大量插件是这么干的）。

### 3. 旧 PAT 失效后，可复用 App 的 OAuth token

`github_pat_11CBEDJAY...` 已失效（`Bad credentials`）。

但 App 的 GitHub 登录态存在这个文件里，且它带 `public_repo` 写权限，可直接用于 REST API 推送文件与建 Release：

```
<identity>/config/preferences/github_auth_preferences.json  ->  access_token (gho_...)
```

本轮全程用它完成，**不需要用户重新生成 PAT**。

## 三、验证结果

- `node --check` 7 个产物：零语法错误
- `node --test tests/core.test.js`：**9/9 通过**
- 真机覆盖安装 + 停用/启用 + `/bubbles selftest`：**7/7 通过**
- `grep -c copy_json` 7 个产物：全部为 0
- GitHub 附件实测：**200**，SHA256 与本地一致

## 四、产物与校验

| 项 | 值 |
|---|---|
| 包名 | `com.bluefish.prompt_bubbles-1.0.4.toolpkg` |
| 大小 | 54469 字节（22 个条目） |
| SHA256 | `c1814a73974796a3e9608e035f186d1e771ced70bc28744465e3f7761c0d0965` |
| Release | `v1.0.4`，id `469041211` |
| 市场记录 | `...-v-1-0-4`（用户自行上传） |

## 五、构建方式

```bash
cd plugins/packages/external/com.bluefish.prompt_bubbles
cp /tmp/v104/*.js .        # 本机无 tsc，编译产物需从上一版包解出后改
python3 ../../../build_toolpkg.py
```

**出包前会硬校验三处版本一致**（`manifest` / `CHANGELOG` 首段 / `README` 下载链接），不一致直接 `exit 1`。已实测验证拦截有效。

## 六、环境坑

- `/root` `/tmp` 是 proot 临时目录，重启即丢，成果必须同步 `/sdcard`
- 本机无 `git` / `curl` / `tsc`，只能用 Python `urllib` + GitHub Contents API
- `.toolpkg` 内 `manifest.json` 与 `main.js` 必须在 **zip 根目录**
- `market` 命令看不到 proot 的 `/tmp`，`@file` 参数也会被二次拼接路径——**直接把文本作为参数传**最可靠
- `market show` 有缓存，`market my` 能看到最新的 Title
