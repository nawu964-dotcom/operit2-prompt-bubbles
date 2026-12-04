# operit2-prompt-bubbles

Operit2 插件 monorepo：把常用提示词存成气泡，点一下就用。

## 下载

- [com.bluefish.prompt_bubbles-1.2.0.toolpkg](https://github.com/nawu964-dotcom/operit2-prompt-bubbles/releases/download/v1.2.0/com.bluefish.prompt_bubbles-1.2.0.toolpkg) — 最新版
- [SHA256SUMS](https://github.com/nawu964-dotcom/operit2-prompt-bubbles/releases/download/v1.2.0/SHA256SUMS)
- 全部版本：[Releases](https://github.com/nawu964-dotcom/operit2-prompt-bubbles/releases)

## 结构

```
plugins/
└── packages/
    ├── external/                        第三方可发布插件（本仓库的插件在这里）
    │   └── com.bluefish.prompt_bubbles/ 提示词气泡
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

`dist/`、`dist-test/`、`node_modules/`、`*.toolpkg` 均已在 `.gitignore` 中排除。

## 版本号规则

三处必须完全一致：

| 位置 | 形式 |
| --- | --- |
| `manifest.json` → `version` | `1.0.0` |
| git tag | `v1.0.0` |
| Release 附件名 | `com.bluefish.prompt_bubbles-1.0.0.toolpkg` |

自查：

```bash
grep -m1 '"version"' plugins/packages/external/com.bluefish.prompt_bubbles/manifest.json
git tag --list | sort -V | tail -1
ls *.toolpkg
```

## 插件列表

| 插件 | ID | 版本 | 说明 |
| --- | --- | --- | --- |
| [提示词气泡](plugins/packages/external/com.bluefish.prompt_bubbles/README.md) | `com.bluefish.prompt_bubbles` | 1.0.0 | 常用提示词存成气泡，内嵌聊天输入框上方，点一下即用 |

## 许可证

各插件自带 `LICENSE`。本仓库默认 MIT。
