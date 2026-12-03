# NOTICES

本插件不含任何第三方运行时代码。以下逐条声明依赖与素材来源。

## 第三方代码（vendor）

**无。**

`src/vendor/` 目录不存在，也没有拷贝任何外部实现。
`src/host.d.ts` 中的宿主类型声明是依据 Operit 随包提供的
`PackageBuilder/types/index.d.ts`（Operit 项目自带，随 IDE skill 分发）
归纳出的**最小子集声明**，不包含任何第三方源码，仅描述宿主已提供的接口形状。

## 依赖（运行时）

本插件**不引入任何 npm 运行时依赖**。TypeScript 只在开发期用于编译：

| 依赖 | 版本 | 用途 | 许可证 |
| --- | --- | --- | --- |
| typescript | 5.x（开发期） | 编译 `src/` → `dist/` | Apache-2.0 |

编译产物 `dist/` 不含 TypeScript 运行时，仅为普通 CommonJS 文件。

## 依赖（宿主能力）

| 能力 | 是否必须 | 说明 |
| --- | --- | --- |
| ToolPkg API 2.0.0 | 必须 | 插件加载与 UI 渲染 |
| `registerChatComposerSlot` | 可选 | 缺失时聊天内嵌气泡条不显示，页面形态照常可用 |
| `registerChatInputHook` | 可选 | 缺失时「插入」动作回落为复制到剪贴板 |

`manifest.json` 的 `optional_requires` 声明了对 `com.operit.character_cards`（≥0.1.0）的可选依赖：
装了能让片段与角色卡设定配合使用，不装也能完整运行。

## 图片与图标素材

| 素材 | 来源 | 许可证 |
| --- | --- | --- |
| `resources/logo.svg` | 本项目原创绘制（手写 SVG） | MIT（同本项目） |
| 界面内所有图标 | Operit 宿主内置的 Material Icons 名称（如 `ChatBubble`、`Description`） | Apache-2.0（Material Design Icons） |

界面**不加载任何外部图片资源**，所有图标均通过宿主 `Icon` 组件按名称渲染。

## 字体

无自带字体，全部使用宿主主题字体。
