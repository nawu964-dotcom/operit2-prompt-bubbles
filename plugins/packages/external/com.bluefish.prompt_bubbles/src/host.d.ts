/**
 * 宿主（Operit2 ToolPkg）全局对象的最小类型声明。
 *
 * 只声明本插件实际用到的接口，不 vendor 完整 SDK。
 * 依据：PackageBuilder/types/index.d.ts 里的 `declare global` 块。
 */

/** 多语言文本。 */
export interface LocalizedText {
  zh: string;
  en: string;
}

/** Compose DSL 节点工厂的统一签名。 */
export type UIComponent = (props: Record<string, unknown>) => unknown;

/** Compose DSL 的组件表。 */
export type UIComponents = Record<string, UIComponent>;

/** 指针位置（长按回调的入参）。 */
export interface PointerOffsetEvent {
  x: number;
  y: number;
}

/** Modifier 代理：链式调用，每个方法返回自身。 */
export interface ModifierProxy {
  defaultMinSize(minWidth: number, minHeight?: number): ModifierProxy;
  fillMaxWidth(fraction?: number): ModifierProxy;
  padding(value: number): ModifierProxy;
  clickable(onClick: () => void | Promise<void>): ModifierProxy;
  tapGestures(options: {
    onLongPress?: (event: PointerOffsetEvent) => void | Promise<void>;
  }): ModifierProxy;
  [key: string]: (...args: unknown[]) => ModifierProxy;
}

/** 界面渲染上下文（Compose DSL screen 的入参）。 */
export interface ComposeContext {
  UI: UIComponents;
  Modifier: ModifierProxy;
  MaterialTheme?: { colorScheme?: Record<string, string> };
  useState<T>(key: string, initial: T): [T, (value: T) => void];
  useMemo<T>(key: string, factory: () => T): T;
  useRef<T>(key: string, initial: T): { current: T };
  useEffect(key: string, setup: () => void | (() => void), deps?: unknown[]): void;
  reportError?(error: unknown): void;
  showToast?(message: string): void;
  saveFile?(options: Record<string, unknown>): Promise<{ cancelled?: boolean; path?: string }>;
  openFilePicker?(options: Record<string, unknown>): Promise<{ files?: { path: string }[]; cancelled?: boolean }>;
}

/** Compose DSL screen。 */
export type ComposeScreen = (ctx: ComposeContext) => unknown;

/** 生命周期 / 输入钩子事件。 */
export interface HookEvent {
  eventName: string;
  eventPayload?: Record<string, unknown>;
}

/** 核心命令的返回值。 */
export interface CoreCommandResult {
  stdout?: string;
  stderr?: string;
  json?: unknown;
}

/** 文件读取返回体。 */
export interface FileContentData {
  path: string;
  content: string;
  size?: number;
}

/** ToolPkg 全局对象。 */
export interface ToolPkgGlobal {
  getSpaceDataDir(): string;
  getLocalDataDir(): string;
  registerUiRoute(definition: Record<string, unknown>): void;
  registerNavigationEntry(definition: Record<string, unknown>): void;
  registerChatComposerSlot(definition: Record<string, unknown>): void;
  registerChatInputHook(definition: { id: string; function: (event: HookEvent) => unknown }): void;
  registerAppLifecycleHook(definition: { id: string; event: string; function: (event: HookEvent) => unknown }): void;
  registerCoreCommand(definition: Record<string, unknown>): void;
  ipc: {
    on(channel: string, handler: (payload?: Record<string, unknown>) => unknown): void;
    call(channel: string, payload?: Record<string, unknown>): Promise<unknown>;
  };
}

/** 无障碍树里的一个节点（只声明本插件用到的字段）。 */
export interface EditableNode {
  className?: string;
  text?: string;
  contentDesc?: string;
  resourceId?: string;
  bounds?: string;
  isClickable?: boolean;
  children?: EditableNode[];
}

/** 当前页面快照。 */
export interface PageSnapshot {
  windowId?: string;
  summary?: string;
  packageName?: string;
  activityName?: string;
  uiElements?: EditableNode;
}

/** 宿主 Tools 命名空间中本插件用到的部分。 */
/** 消息查询参数。 */
export interface ChatMessagesQuery {
  limit?: number;
  order?: string;
}

/** 一条消息。 */
export interface ChatMessageItem {
  sender: string;
  content: string;
  timestamp: number;
  provider?: string;
  modelName?: string;
  variantIndex?: number;
  variantCount?: number;
}

/** 消息列表结果。 */
export interface ChatMessagesPage {
  chatId: string;
  order: string;
  limit: number;
  messages: ChatMessageItem[];
}

/** 一轮提示词。 */
export interface ChatPromptTurn {
  kind: string;
  content: string;
  toolName?: string;
  metadata?: Record<string, unknown>;
}

/** 功能模型调用参数。 */
export interface ChatCallOptions {
  functionType: string;
  turns: ChatPromptTurn[];
  recordTokenUsage?: boolean;
  enableThinking?: boolean;
}

/** 功能模型调用结果。 */
export interface ChatCallResult {
  text: string;
  finishReason: string;
  turns?: unknown[];
  metadata?: Record<string, unknown>;
}

export interface ToolsGlobal {
  Files: {
    read(path: string): Promise<string | FileContentData>;
    write(path: string, content: string): Promise<unknown>;
    mkdir(path: string, createParents?: boolean): Promise<unknown>;
  };
  System: {
    setClipboardText(text: string): Promise<string>;
  };
  Chat: {
    listAll(): Promise<{
      currentChatId?: string | null;
      chats?: { id: string; title: string; isCurrent?: boolean }[];
    }>;
    sendMessage(request: Record<string, unknown>): Promise<unknown>;
    createNew(options?: { setAsCurrentChat?: boolean }): Promise<{ chatId?: string; createdAt?: number }>;
    /** 读取指定对话的消息（用于「帮我写」参考上下文）。 */
    getMessages(chatId: string, options?: ChatMessagesQuery): Promise<ChatMessagesPage>;
    /** 调用已配置的功能模型，不写入聊天记录。 */
    call(options: ChatCallOptions): Promise<ChatCallResult>;
  };
  /** 无障碍自动化：用来把文本直接写进聊天输入框。 */
  UI: {
    getPageInfo(windowId?: string): Promise<PageSnapshot>;
    setText(text: string, resourceId?: string): Promise<unknown>;
    tap(x: number, y: number): Promise<unknown>;
    clickElement(resourceId: string): Promise<unknown>;
  };
}

declare global {
  const ToolPkg: ToolPkgGlobal;
  const Tools: ToolsGlobal;
  /** QuickJS u8fd0u884cu65f6u63d0u4f9bu7684u5b9au65f6u5668u3002 */
  function setTimeout(handler: () => void, timeout?: number): number;
  /** u53d6u6d88u5b9au65f6u5668u3002 */
  function clearTimeout(timerId?: number): void;
  /** 周期性定时器（用于页面拉取 AI 草稿）。 */
  function setInterval(handler: () => void, timeout?: number): number;
  /** 取消周期性定时器。 */
  function clearInterval(timerId?: number): void;
}
