# 回滚说明（v1.4.2 → v1.5.0）

备份时间标签：`20261214-0205`

## 一、备份位置（完整路径）

| # | 内容 | 备份路径 | 大小 |
| --- | --- | --- | --- |
| 1 | 真源码仓库（整目录） | `/sdcard/Download/BlueFishApps/prompt_bubbles-repo.bak-1.5.0-20261214-0205` | 2.2M |
| 2 | 安装缓存（整目录） | `/sdcard/operit2/identities/identity-1796361732975-02abbcd1/cache/toolpkg/com.bluefish.prompt_bubbles-d72507db.bak-1.5.0-20261214-0205` | 514K |
| 3 | 存档主文件 | `/sdcard/operit2/identities/identity-1796361732975-02abbcd1/plugin_data/space/com.bluefish.prompt_bubbles/prompt_bubbles/data.json.bak-1.5.0-20261214-0205` | 7130 字节 |
| 4 | 其余数据文件 | 同目录下 `ai_draft.json` / `startup.log` / `auto_start.log` / `data.json.1` ~ `data.json.5`，各带 `.bak-1.5.0-20261214-0205` 后缀 | — |

备份后已用 `diff -rq` 逐项比对，源码与缓存均报「完全一致」。

**旧备份一律保留，不删**：`prompt_bubbles-repo.bak-1.2.1` / `.bak-1.3.0` / `.bak-1.3.1` / `.bak-1.4.1` / `.bak-1.4.2-20261208-0639` / `.bak-before-delbtn`，缓存侧 `.bak-1.2.1` / `.bak-1.3.1` / `.bak-1.4.1` / `.bak-1.4.2`，数据侧 `data.json.bak-1.2.1` / `.bak-1.3.1` / `.bak-1.4.1` / `.bak-1.4.2-20261208-0639`。

## 二、回滚步骤

### 档位 A：只回退源码（推荐，改坏了但数据没问题）

1. 删除当前源码目录，把备份目录改回原名：
   ```bash
   R=/sdcard/Download/BlueFishApps/prompt_bubbles-repo
   rm -rf "$R"
   cp -a "$R.bak-1.5.0-20261214-0205" "$R"
   ```
2. 重新编译并把产物拷回插件源码根（打包脚本收集的是根下的 `*.js`，不是 `dist/` 里的）：
   ```bash
   P="$R/plugins/packages/external/com.bluefish.prompt_bubbles"
   /tmp/tsc/node_modules/.bin/tsc -p "$P/tsconfig.json"
   cp /sdcard/Download/BlueFishApps/prompt_bubbles-repo/dist/com.bluefish.prompt_bubbles/*.js "$P/"
   ```
3. 重新打包并安装（版本号仍是 1.4.2，与备份一致，无需改文档）：
   ```bash
   cd "$R" && python3 build_toolpkg.py
   # 然后：plugin import /virtual/android/sdcard/Download/BlueFishApps/artifacts/com.bluefish.prompt_bubbles-1.4.2.toolpkg
   ```

### 档位 B：连安装缓存一起回退（装过坏包、缓存被污染）

在档位 A 之后追加：

```bash
C=/sdcard/operit2/identities/identity-1796361732975-02abbcd1/cache/toolpkg/com.bluefish.prompt_bubbles-d72507db
rm -rf "$C"
cp -a "$C.bak-1.5.0-20261214-0205" "$C"
```

### 档位 C：连用户数据一起回退（存档被写坏）

在档位 B 之后追加。**注意：会丢掉备份时刻之后的所有片段改动**。

```bash
D=/sdcard/operit2/identities/identity-1796361732975-02abbcd1/plugin_data/space/com.bluefish.prompt_bubbles/prompt_bubbles
for f in data.json ai_draft.json startup.log auto_start.log data.json.1 data.json.2 data.json.3 data.json.4 data.json.5; do
  cp -a "$D/$f.bak-1.5.0-20261214-0205" "$D/$f"
done
```

## 三、回滚后验证

依次执行，三条都要通过才算回滚成功：

1. `plugin exec bubbles selftest` —— 26 项必须全 PASS。
2. `plugin exec bubbles list` —— 能列出片段，条数与回滚前一致。
3. 打开管理页，气泡条胶囊高度与 1.4.2 一致、原有能力全部照旧。

## 四、边界提醒

- **不许改 Operit 内部 `records/package-*.json`**：改它会导致扩展注册失败、软件打不开。
- **不许执行 `market install` / `market publish`**：`market install` 会把本机插件覆盖成市场旧版本。
- 备份是「快照」不是「增量」：回滚就是整目录替换，不要试图只挑文件覆盖，容易留下半新半旧的混合状态。
- 只回退第 2 项（缓存）而不回退源码没有意义：下次安装会按源码重新生成缓存。
