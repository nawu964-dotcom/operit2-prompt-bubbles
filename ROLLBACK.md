# 回滚说明（v1.4.0 → v1.4.2）

备份时间标签：`20261208-0639`

## 三处备份（完整路径）

| # | 内容 | 备份路径 |
| --- | --- | --- |
| 1 | 源码仓库 | `/sdcard/Download/BlueFishApps/prompt_bubbles-repo.bak-1.4.2-20261208-0639` |
| 2 | 安装缓存 | `/sdcard/operit2/identities/identity-1796361732975-02abbcd1/cache/toolpkg/com.bluefish.prompt_bubbles-d72507db.bak-1.4.2-20261208-0639` |
| 3 | 插件数据 | `/sdcard/operit2/identities/identity-1796361732975-02abbcd1/plugin_data/space/com.bluefish.prompt_bubbles/prompt_bubbles/data.json.bak-1.4.2-20261208-0639` |

## 数据格式兼容

1.4.2 **没有改动任何数据结构**，`data.json` 字段与 1.4.0 完全一致。
正常回退不需要还原 `data.json`——旧包能直接读新存档。

## 回滚步骤

### 一、只回退外观 / 逻辑（保留现有数据）

```bash
# 1) 还原源码
rm -rf /sdcard/Download/BlueFishApps/prompt_bubbles-repo
cp -r /sdcard/Download/BlueFishApps/prompt_bubbles-repo.bak-1.4.2-20261208-0639 \
      /sdcard/Download/BlueFishApps/prompt_bubbles-repo

# 2) 重装旧包（用 1.4.0 的交付包覆盖安装）
#    /sdcard/Download/BlueFishApps/com.bluefish.prompt_bubbles-1.4.0.toolpkg
```

或者直接用 `plugin import` 装回 `com.bluefish.prompt_bubbles-1.4.0.toolpkg`。

### 二、连数据一起回退（谨慎）

```bash
D=/sdcard/operit2/identities/identity-1796361732975-02abbcd1/plugin_data/space/com.bluefish.prompt_bubbles/prompt_bubbles
cp "$D/data.json.bak-1.4.2-20261208-0639" "$D/data.json"
```

注意：这样做会丢掉 1.4.2 期间新增 / 修改的片段。

### 三、连安装缓存一起回退（怀疑包损坏时）

```bash
C=/sdcard/operit2/identities/identity-1796361732975-02abbcd1/cache/toolpkg
rm -rf $C/com.bluefish.prompt_bubbles-d72507db
cp -r $C/com.bluefish.prompt_bubbles-d72507db.bak-1.4.2-20261208-0639 \
      $C/com.bluefish.prompt_bubbles-d72507db
```

## 1.4.2 改了什么（回滚前先确认要放弃哪些）

1. 编辑改为整页视图（点「编辑」后表单立刻在眼前）
2. 提示条改为不参与布局的浮层（不再推动页面内容）
3. 各区块加稳定 key（搜索 / 切分类 / 保存时滚动位置不丢）
4. 草稿轮询在编辑期间跳过、消费后立刻停表
5. 编辑视图的未保存改动二次确认

只回退第 2、3 项的话，其余改动可以保留——它们互相独立。
