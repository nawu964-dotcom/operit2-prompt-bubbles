/**
 * 提示词气泡 · 数据模型与纯函数。
 *
 * 这里刻意不碰任何宿主 API，方便 tests/ 里直接 import 做单元测试。
 */

/** 片段执行动作。 */
export type SnippetAction = 'copy' | 'insert' | 'send';

/** 一个提示词片段。 */
export interface Snippet {
  id: string;
  title: string;
  content: string;
  category: string;
  icon: string;
  action: SnippetAction;
  pinned: boolean;
  /** 被点过多少次（v1.3.0 新增，旧存档补 0）。 */
  usedCount: number;
  /** 最近一次使用的时间戳（毫秒），没用过为 0。 */
  lastUsedAt: number;
}

/** 呈现方式：仅页面 / 仅聊天内嵌 / 两者同时。 */
export type PresentMode = 'page' | 'composer' | 'both';

/** 气泡条排序方式。 */
export type SortMode = 'manual' | 'recent';

/** 插件配置。 */
export interface BubblesConfig {
  mode: PresentMode;
  keepPinnedFirst: boolean;
  composerLimit: number;
  /** 点气泡后是否弹一条状态提示（5 秒后自动消失）。 */
  showToast: boolean;
  /** 是否启用 AI 辅助（「帮我写」气泡与批量优化）。 */
  aiEnabled: boolean;
  /** AI 参考对话时取最近多少条消息。 */
  aiContextLimit: number;
  /** 气泡条排序：manual 手工顺序 / recent 最近使用。 */
  sortMode: SortMode;
  /** AI 生成长度档位：short 短 / normal 标准 / detail 详细。只改提示词措辞。 */
  aiLength: 'short' | 'normal' | 'detail';
}

/** 存档根对象。 */
export interface BubblesData {
  version: number;
  snippets: Snippet[];
  config: BubblesConfig;
  /**
   * 存档修订号：每次落盘自增。
   * 气泡条靠轮询它判断管理页有没有改过数据，从而不用重启就刷新。
   */
  rev: number;
}

/** 动作元数据。 */
export interface ActionMeta {
  id: SnippetAction;
  label: string;
  icon: string;
}

/** 呈现方式元数据。 */
export interface ModeMeta {
  id: PresentMode;
  label: string;
  icon: string;
}

/** 可选动作，顺序即界面展示顺序。 */
export const ACTIONS: readonly ActionMeta[] = [
  { id: 'copy', label: '复制', icon: 'ContentCopy' },
  { id: 'insert', label: '插入', icon: 'ContentPaste' },
  { id: 'send', label: '发送', icon: 'Send' },
] as const;

/** 可选呈现方式。 */
export const MODES: readonly ModeMeta[] = [
  { id: 'page', label: '仅页面', icon: 'ViewList' },
  { id: 'composer', label: '仅聊天内嵌', icon: 'ChatBubble' },
  { id: 'both', label: '页面 + 内嵌', icon: 'ViewModule' },
] as const;

/** 气泡条可选的显示条数档位。 */
export const COMPOSER_LIMITS: readonly number[] = [5, 8, 12] as const;

/** 图标选项：Material PascalCase 名 + 界面显示的中文名。 */
export const ICON_CHOICES: readonly { icon: string; label: string }[] = [
  { icon: 'ChatBubble', label: '聊天' },
  { icon: 'Description', label: '文档' },
  { icon: 'Build', label: '工具' },
  { icon: 'Person', label: '人物' },
  { icon: 'Star', label: '星标' },
  { icon: 'Send', label: '发送' },
  { icon: 'Search', label: '搜索' },
  { icon: 'Settings', label: '设置' },
  { icon: 'Lightbulb', label: '灵感' },
  { icon: 'Terminal', label: '终端' },
  { icon: 'Bookmark', label: '书签' },
  { icon: 'Code', label: '代码' },
] as const;

/** v1.0.x 的悬浮窗模式到新呈现方式的迁移表。 */
export const LEGACY_MODE_MAP: Record<string, PresentMode> = {
  floating: 'composer',
  both: 'both',
  page: 'page',
};

/** 默认配置。 */
export function defaultConfig(): BubblesConfig {
  return {
    mode: 'page',
    keepPinnedFirst: true,
    composerLimit: 8,
    showToast: true,
    aiEnabled: true,
    aiContextLimit: 10,
    sortMode: 'manual',
    aiLength: 'normal',
  };
}

/** 内置片段：可编辑、可删除。 */
export function builtinSnippets(): Snippet[] {
  return [
    {
      id: 'builtin-handoff',
      title: '交接文档',
      content:
        '# 交接文档\n\n## 目标\n\n## 已完成\n\n## 未完成 / 阻塞\n\n## 关键文件与路径\n\n## 下一步建议\n',
      category: '模板',
      icon: 'Description',
      action: 'copy',
      pinned: true,
      usedCount: 0,
      lastUsedAt: 0,
    },
    {
      id: 'builtin-debug',
      title: '长排查指令',
      content:
        '按这个顺序排查，不要跳步：\n1. 复现：给出最小复现路径，写清环境与版本。\n' +
        '2. 证据：贴真实报错日志与相关代码行，不要靠猜。\n' +
        '3. 定位：逐个排除假设，说明每一步为什么排除。\n' +
        '4. 修复：给最小改动方案，并说明影响面。\n' +
        '5. 验证：写清验证步骤与预期现象。\n' +
        '不要中途问我「要不要继续」，一路做完再汇报。',
      category: '排查',
      icon: 'Build',
      action: 'copy',
      pinned: true,
      usedCount: 0,
      lastUsedAt: 0,
    },
    {
      id: 'builtin-persona',
      title: '角色卡规矩',
      content:
        '保持角色设定，不跳出、不解释自己是 AI。回答直接给内容，不要输出思考过程或工具调用细节，语气按角色卡执行。',
      category: '角色',
      icon: 'Person',
      action: 'send',
      pinned: true,
      usedCount: 0,
      lastUsedAt: 0,
    },
    {
      id: 'builtin-continue',
      title: '继续上一轮',
      content: '继续上一轮没做完的部分，接着往下做，不用重新解释方案。',
      category: '常用',
      icon: 'PlayArrow',
      action: 'insert',
      pinned: false,
      usedCount: 0,
      lastUsedAt: 0,
    },
    {
      id: 'builtin-summary',
      title: '三句话总结',
      content: '用三句话总结上面的内容：结论、依据、下一步。不要额外铺陈。',
      category: '常用',
      icon: 'Summarize',
      action: 'copy',
      pinned: false,
      usedCount: 0,
      lastUsedAt: 0,
    },
  ];
}

/** 安全转字符串。 */
function str(value: unknown): string {
  return value === null || value === undefined ? '' : String(value);
}

/** 安全转非负整数（用于 usedCount / lastUsedAt）。 */
function num(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return Math.floor(parsed);
}

/** 生成片段 id。 */
export function makeId(): string {
  return 's-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e4).toString(36);
}

/**
 * 判断是否要显示聊天输入框上方的气泡条。
 * @param config 配置
 */
export function wantsComposer(config: BubblesConfig): boolean {
  return config.mode === 'composer' || config.mode === 'both';
}

/**
 * 判断是否启用页面入口。
 * @param config 配置
 */
export function wantsPage(config: BubblesConfig): boolean {
  return config.mode === 'page' || config.mode === 'both';
}

/**
 * 归一化单个片段，容忍残缺输入。
 * @param raw 原始对象
 */
export function normalizeSnippet(raw: unknown): Snippet {
  const item = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const action = ACTIONS.some(a => a.id === item.action) ? (item.action as SnippetAction) : 'copy';
  return {
    id: str(item.id).trim() || makeId(),
    title: str(item.title).trim() || '未命名片段',
    content: str(item.content),
    category: str(item.category).trim(),
    icon: str(item.icon).trim() || 'ChatBubble',
    action,
    pinned: item.pinned === true,
    // 旧存档没有这两个字段，补默认值即可，不改动既有数据
    usedCount: num(item.usedCount, 0),
    lastUsedAt: num(item.lastUsedAt, 0),
  };
}

/**
 * 归一化整个存档，并完成旧版本迁移。
 * @param raw 原始存档
 */
export function normalizeData(raw: unknown): BubblesData {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawSnippets = src.snippets;
  const snippets = Array.isArray(rawSnippets) ? rawSnippets.map(normalizeSnippet) : builtinSnippets();

  const rawConfig = (src.config && typeof src.config === 'object' ? src.config : {}) as Record<string, unknown>;
  const rawMode = str(rawConfig.mode);
  const known = MODES.some(m => m.id === rawMode);
  const migrated: PresentMode = known ? (rawMode as PresentMode) : LEGACY_MODE_MAP[rawMode] ?? 'page';

  const rawSort = str(rawConfig.sortMode);
  const sortMode: SortMode = rawSort === 'recent' ? 'recent' : 'manual';
  const rawLen = str(rawConfig.aiLength);
  const aiLength: 'short' | 'normal' | 'detail' =
    rawLen === 'short' || rawLen === 'detail' ? rawLen : 'normal';

  return {
    version: 1,
    snippets,
    // 旧存档没有 rev，补 0
    rev: num(src.rev, 0),
    config: {
      mode: migrated,
      keepPinnedFirst: rawConfig.keepPinnedFirst !== false,
      composerLimit: Number.isFinite(Number(rawConfig.composerLimit)) ? Number(rawConfig.composerLimit) : 8,
      showToast: rawConfig.showToast !== false,
      aiEnabled: rawConfig.aiEnabled !== false,
      aiContextLimit: Number.isFinite(Number(rawConfig.aiContextLimit))
        ? Math.min(30, Math.max(3, Number(rawConfig.aiContextLimit)))
        : 10,
      sortMode,
      aiLength,
    },
  };
}

/** 创建空存档。 */
export function defaultData(): BubblesData {
  return { version: 1, snippets: builtinSnippets(), config: defaultConfig(), rev: 0 };
}

/** 创建空片段。 */
export function emptySnippet(): Snippet {
  return {
    id: makeId(),
    title: '',
    content: '',
    category: '',
    icon: 'ChatBubble',
    action: 'copy',
    pinned: false,
    usedCount: 0,
    lastUsedAt: 0,
  };
}

/**
 * 排序：置顶优先（可选），可叠加「最近使用」。
 *
 * recent 排序只在同组内（置顶 / 非置顶）按 lastUsedAt 倒序，
 * 不会把非置顶项顶到置顶项前面，与置顶优先保持一致。
 * @param list 片段列表
 * @param keepPinnedFirst 是否置顶优先
 * @param sortMode 排序方式
 */
export function sortSnippets(list: Snippet[], keepPinnedFirst = true, sortMode: SortMode = 'manual'): Snippet[] {
  const recent = sortMode === 'recent';
  const byRecent = (a: Snippet, b: Snippet): number => {
    if (b.lastUsedAt !== a.lastUsedAt) return b.lastUsedAt - a.lastUsedAt;
    if (b.usedCount !== a.usedCount) return b.usedCount - a.usedCount;
    return 0;
  };

  if (!keepPinnedFirst) {
    const all = list.slice();
    return recent ? all.sort(byRecent) : all;
  }
  const pinned = list.filter(item => item.pinned);
  const rest = list.filter(item => !item.pinned);
  if (recent) {
    pinned.sort(byRecent);
    rest.sort(byRecent);
  }
  return pinned.concat(rest);
}

/**
 * 单条是否命中搜索词（标题 / 分类 / 内容）。
 * @param item 片段
 * @param query 搜索词
 */
export function matchSnippet(item: Snippet, query: string): boolean {
  const key = str(query).trim().toLowerCase();
  if (!key) return true;
  return (item.title + ' ' + item.category + ' ' + item.content).toLowerCase().indexOf(key) >= 0;
}

/**
 * 过滤 + 排序。
 * @param data 存档
 * @param query 搜索词
 * @param category 分类（'全部' 或空表示不限）
 * @param config 配置
 */
export function filterSnippets(
  data: BubblesData,
  query: string,
  category: string,
  config: BubblesConfig
): Snippet[] {
  const filtered = data.snippets.filter(item => {
    if (category && category !== '全部' && item.category !== category) return false;
    return matchSnippet(item, query);
  });
  return sortSnippets(filtered, config.keepPinnedFirst, config.sortMode);
}

/**
 * 收集现有分类（保持首次出现顺序，去重）。
 * @param data 存档
 */
export function categoriesOf(data: BubblesData): string[] {
  const seen: string[] = [];
  data.snippets.forEach(item => {
    if (item.category && seen.indexOf(item.category) < 0) seen.push(item.category);
  });
  return seen;
}

/**
 * 新增或更新片段（同 id 覆盖）。
 * @param data 存档
 * @param snippet 片段
 */
export function upsertSnippet(data: BubblesData, snippet: unknown): BubblesData {
  const next = normalizeData(data);
  const incoming = normalizeSnippet(snippet);
  const index = next.snippets.findIndex(item => item.id === incoming.id);
  if (index >= 0) next.snippets[index] = incoming;
  else next.snippets.push(incoming);
  return next;
}

/**
 * 删除片段。
 * @param data 存档
 * @param id 片段 id
 */
export function removeSnippet(data: BubblesData, id: string): BubblesData {
  const next = normalizeData(data);
  next.snippets = next.snippets.filter(item => item.id !== id);
  return next;
}

/**
 * 上移 / 下移一个片段。
 *
 * 开启「置顶优先」时，渲染顺序是「置顶组 + 非置顶组」。如果直接交换底层数组，
 * 把非置顶项移到置顶项之前，视觉位置不会变，看起来就像按钮没反应。
 * 所以这里在同组内移动；已在组边界时返回 moved=false，由界面给出提示。
 * @param data 存档
 * @param id 片段 id
 * @param direction 方向
 * @param keepPinnedFirst 是否置顶优先（决定是否限制在同组内）
 * @returns 新存档与是否真的移动了
 */
export function moveSnippet(
  data: BubblesData,
  id: string,
  direction: 'up' | 'down',
  keepPinnedFirst = true
): { data: BubblesData; moved: boolean } {
  const next = normalizeData(data);
  const index = next.snippets.findIndex(item => item.id === id);
  if (index < 0) return { data: next, moved: false };

  const step = direction === 'up' ? -1 : 1;
  let target = index + step;
  if (target < 0 || target >= next.snippets.length) return { data: next, moved: false };

  const current = next.snippets[index];
  if (keepPinnedFirst) {
    // 同组内才允许移动：跨组移动视觉上不生效，直接拒绝
    if (next.snippets[target].pinned !== current.pinned) {
      return { data: next, moved: false };
    }
  }

  const list = next.snippets.slice();
  const moved = list.splice(index, 1)[0];
  list.splice(target, 0, moved);
  next.snippets = list;
  return { data: next, moved: true };
}

/**
 * 设置置顶。
 * @param data 存档
 * @param id 片段 id
 * @param pinned 是否置顶
 */
export function setPinned(data: BubblesData, id: string, pinned: boolean): BubblesData {
  const next = normalizeData(data);
  next.snippets = next.snippets.map(item => (item.id === id ? { ...item, pinned } : item));
  return next;
}

/**
 * 记一次使用：usedCount +1，lastUsedAt 落到当前时间。
 * @param data 存档
 * @param id 片段 id
 * @param now 当前时间戳
 */
export function markUsed(data: BubblesData, id: string, now = Date.now()): BubblesData {
  const next = normalizeData(data);
  next.snippets = next.snippets.map(item =>
    item.id === id ? { ...item, usedCount: item.usedCount + 1, lastUsedAt: now } : item
  );
  return next;
}

/**
 * 更新配置。
 * @param data 存档
 * @param patch 配置补丁
 */
export function updateConfig(data: BubblesData, patch: Partial<BubblesConfig>): BubblesData {
  const next = normalizeData(data);
  next.config = { ...next.config, ...patch };
  return normalizeData(next);
}

/**
 * 导出为分享用 JSON。
 * @param data 存档
 */
export function exportPayload(data: BubblesData): string {
  return JSON.stringify(
    {
      format: 'prompt-bubbles',
      version: 1,
      exportedAt: new Date().toISOString(),
      snippets: normalizeData(data).snippets,
    },
    null,
    2
  );
}

/** 导入结果：新增 / 覆盖 / 跳过三项分开报，不再只报一个总数。 */
export interface ImportResult {
  data: BubblesData;
  added: number;
  updated: number;
  skipped: number;
}

/**
 * 导入片段。
 * @param data 当前存档
 * @param text JSON 文本
 * @param mode replace 覆盖 / merge 合并
 * @returns 新存档与新增 / 覆盖 / 跳过条数
 */
export function importPayload(data: BubblesData, text: string, mode: 'replace' | 'merge'): ImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(str(text));
  } catch {
    throw new Error('不是合法 JSON');
  }

  const obj = (parsed && typeof parsed === 'object' ? parsed : {}) as Record<string, unknown>;
  let incoming: unknown[] = [];
  if (Array.isArray(parsed)) incoming = parsed;
  else if (Array.isArray(obj.snippets)) incoming = obj.snippets as unknown[];
  else if (Array.isArray(obj.items)) incoming = obj.items as unknown[];
  if (!incoming.length) throw new Error('没有可导入的片段');

  const next = normalizeData(data);
  if (mode === 'replace') {
    next.snippets = incoming.map(normalizeSnippet);
    return { data: next, added: next.snippets.length, updated: 0, skipped: 0 };
  }

  const existing = next.snippets.slice();
  let added = 0;
  let updated = 0;
  let skipped = 0;
  incoming.map(normalizeSnippet).forEach(item => {
    const byId = existing.findIndex(row => row.id === item.id);
    if (byId >= 0) {
      existing[byId] = item;
      updated += 1;
      return;
    }
    if (existing.some(row => row.title === item.title)) {
      skipped += 1;
      return;
    }
    existing.push(item);
    added += 1;
  });
  next.snippets = existing;
  return { data: next, added, updated, skipped };
}

/** 占位符：形如 {{日期}}。 */
const PLACEHOLDER_RE = /\{\{\s*([^{}\n]{1,20}?)\s*\}\}/g;

/**
 * 找出内容里的占位符（去重、保持出现顺序）。
 * @param content 片段内容
 * @returns 占位符名列表
 */
export function extractPlaceholders(content: string): string[] {
  const found: string[] = [];
  const text = str(content);
  PLACEHOLDER_RE.lastIndex = 0;
  let matched = PLACEHOLDER_RE.exec(text);
  while (matched) {
    const name = matched[1].trim();
    if (name && found.indexOf(name) < 0) found.push(name);
    matched = PLACEHOLDER_RE.exec(text);
  }
  return found;
}

/**
 * 内置占位符的取值（不需要用户填）。
 * @param name 占位符名
 * @param now 时间基准
 * @returns 能自动算出来就返回值，否则返回 null
 */
export function builtinPlaceholder(name: string, now = new Date()): string | null {
  const pad = (value: number): string => (value < 10 ? '0' + value : String(value));
  const key = str(name).trim();
  if (key === '日期') {
    return now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
  }
  if (key === '时间') {
    return pad(now.getHours()) + ':' + pad(now.getMinutes());
  }
  return null;
}

/**
 * 把占位符替换成给定值；未给值的占位符原样保留。
 * @param content 片段内容
 * @param values 占位符名 → 值
 * @param now 时间基准（用于内置占位符）
 * @returns 替换后的文本
 */
export function applyPlaceholders(
  content: string,
  values: Record<string, string>,
  now = new Date()
): string {
  const text = str(content);
  const table = values || {};
  return text.replace(PLACEHOLDER_RE, (whole: string, rawName: string) => {
    const name = String(rawName || '').trim();
    if (!name) return whole;
    if (Object.prototype.hasOwnProperty.call(table, name)) {
      const given = str(table[name]);
      return given === '' ? whole : given;
    }
    const auto = builtinPlaceholder(name, now);
    return auto === null ? whole : auto;
  });
}

/** 把 2–3 条片段拼成一次插入的文本（按顺序用换行连接）。 */
export function joinSnippets(list: Snippet[]): string {
  return list
    .map(item => str(item && item.content).trim())
    .filter(Boolean)
    .join('\n\n');
}
