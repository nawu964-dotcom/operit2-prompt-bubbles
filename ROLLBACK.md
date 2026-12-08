# 回滚说明（v1.4.0 → v1.4.1）

备份时间标签：`20261207-1643`

## 四份备份完整路径

| # | 内容 | 完整路径 |
| --- | --- | --- |
| 1 | 源码仓库整目录 | `/sdcard/Download/BlueFishApps/prompt_bubbles-repo.bak-1.4.1-20261207-1643` |
| 2 | 安装缓存目录 | `/sdcard/operit2/identities/identity-1796361732975-02abbcd1/cache/toolpkg/com.bluefish.prompt_bubbles-d72507db.bak-1.4.1-20261207-1643` |
| 3 | 用户数据 | `/sdcard/operit2/identities/identity-1796361732975-02abbcd1/plugin_data/space/com.bluefish.prompt_bubbles/prompt_bubbles/data.json.bak-1.4.1` |
| 4 | 本文件 | `/sdcard/Download/BlueFishApps/prompt_bubbles-repo/ROLLBACK.md` |

v1.4.0 的成品安装包也在：`/sdcard/Download/BlueFishApps/com.bluefish.prompt_bubbles-1.4.0.toolpkg`

## 回滚步骤

### 第一步：还原源码

```bash
cd /sdcard/Download/BlueFishApps
rm -rf prompt_bubbles-repo
mv prompt_bubbles-repo.bak-1.4.1-20261207-1643 prompt_bubbles-repo
```

### 第二步：还原安装缓存

```bash
C=/sdcard/operit2/identities/identity-1796361732975-02abbcd1/cache/toolpkg/com.bluefish.prompt_bubbles-d72507db
rm -rf "$C"
mv "$C.bak-1.4.1-20261207-1643" "$C"
```

然后**重启 Operit**。

### 第三步：还原数据

```bash
D=/sdcard/operit2/identities/identity-1796361732975-02abbcd1/plugin_data/space/com.bluefish.prompt_bubbles/prompt_bubbles
cp "$D/data.json.bak-1.4.1" "$D/data.json"
```

### 第四步（可选）：重装 1.4.0 安装包

若安装缓存还原后仍异常，直接重装旧包：

```
插件管理 → 导入包 → 选 /sdcard/Download/BlueFishApps/com.bluefish.prompt_bubbles-1.4.0.toolpkg
```

## 回滚后确认

敲 `/bubbles selftest`，确认 **26/26 全 PASS**（这是 v1.4.0 的基线自检数）。

## 备注

- 1.2.1 与 1.3.1 的旧数据备份仍在同目录，未被覆盖：`data.json.bak-1.2.1`、`data.json.bak-1.3.1`。
- 1.4.0 的快照轮转文件 `data.json.1` ~ `data.json.4` 保留，可作为额外兜底。
- 若只是数据被写坏、代码没问题，只做「第三步」即可。
- 若只是安装包坏了、源码没问题，只做「第四步」重装 1.4.0 即可。
