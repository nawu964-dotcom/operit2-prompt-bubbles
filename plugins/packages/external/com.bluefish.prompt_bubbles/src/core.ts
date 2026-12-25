/**
 * 提示词气泡 · 数据模型与纯函数。
 *
 * 这里刻意不碰任何宿主 API，方便 tests/ 里直接 import 做单元测试。
 */

/** 片段执行动作。 */
/** 片段执行动作（v1.6.5：'insert' 已下线，旧存档的 insert 在归一化时回落 copy）。 */
export type SnippetAction = 'copy' | 'send';

/** 片段的历史版本（v1.4.0）。每次编辑且内容真的变了才推入。 */
export interface SnippetHistoryEntry {
  content: string;
  savedAt: number;
}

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
  /** 历史版本，最多保留 5 条，最新的在前（v1.4.0 新增）。 */
  history: SnippetHistoryEntry[];
  /** 占位符上次填过的值，按占位符名独立记忆（v1.4.0 新增）。 */
  holderValues: Record<string, string>;
}

/** 片段链：把几条片段串成分步工作流（v1.4.0）。 */
export interface SnippetChain {
  id: string;
  title: string;
  /** 步骤引用的片段 id，按顺序执行。 */
  stepIds: string[];
  icon: string;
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
  /** 是否在气泡左侧显示分类色点（v1.4.0 新增，默认开）。 */
  showCategoryDot: boolean;
  /** 是否在气泡右侧标出刚用过的片段（v1.5.0 新增，默认开）。 */
  recentDot: boolean;
}

/** 存档根对象。 */
export interface BubblesData {
  version: number;
  trash?: { item: Snippet; deletedAt: number }[];
  /**
   * 按日使用事件计数（v1.6.3）：'2026-12-16' → 当天点击次数。
   * 只保留最近 60 天，避免无限膨胀。旧存档没有这个键时按 lastUsedAt 估算。
   */
  usage?: Record<string, number>;
  snippets: Snippet[];
  config: BubblesConfig;
  /** 片段链（v1.4.0 新增），与 snippets 平级。 */
  chains: SnippetChain[];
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

/** 每条片段保留的历史版本上限（v1.4.0）。 */
export const MAX_HISTORY = 5;

/** 快照备份保留份数（v1.4.0）。 */
export const MAX_SNAPSHOTS = 5;

/** 分类色点调色板（v1.4.0）。取值偏中深，深浅色主题下都能看清。 */
export const CATEGORY_COLORS: readonly string[] = [
  '#3B82F6', // 蓝
  '#10B981', // 绿
  '#F59E0B', // 橙
  '#EF4444', // 红
  '#8B5CF6', // 紫
  '#EC4899', // 粉
  '#14B8A6', // 青
  '#F97316', // 深橙
] as const;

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
    mode: 'composer',
    keepPinnedFirst: true,
    composerLimit: 8,
    showToast: true,
    aiEnabled: true,
    aiContextLimit: 10,
    sortMode: 'manual',
    aiLength: 'normal',
    showCategoryDot: true,
    recentDot: true,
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
      history: [],
      holderValues: {},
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
      history: [],
      holderValues: {},
    },
    {
      id: 'builtin-persona',
      title: '角色卡规矩',
      content:
        '保持角色设定，不跳出、不解释自己是 AI。回答直接给内容，不要输出思考过程或工具调用细节，语气按角色卡执行。',
      category: '角色',
      icon: 'Person',
      action: 'copy',
      pinned: true,
      usedCount: 0,
      lastUsedAt: 0,
      history: [],
      holderValues: {},
    },
    {
      id: 'builtin-continue',
      title: '继续上一轮',
      content: '继续上一轮没做完的部分，接着往下做，不用重新解释方案。',
      category: '常用',
      icon: 'PlayArrow',
      action: 'copy',
      pinned: false,
      usedCount: 0,
      lastUsedAt: 0,
      history: [],
      holderValues: {},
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
      history: [],
      holderValues: {},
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
 * 归一化历史版本数组，最多保留 5 条，容忍残缺输入。
 * @param raw 原始数组
 */
export function normalizeHistory(raw: unknown): SnippetHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const rows: SnippetHistoryEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const content = str(row.content);
    if (!content) continue;
    rows.push({ content, savedAt: num(row.savedAt, 0) });
    if (rows.length >= MAX_HISTORY) break;
  }
  return rows;
}

/**
 * 归一化占位符记忆，只保留字符串值。
 * @param raw 原始对象
 */
export function normalizeHolderValues(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return out;
  const src = raw as Record<string, unknown>;
  for (const key of Object.keys(src)) {
    const name = String(key).trim();
    if (!name) continue;
    const value = src[key];
    if (typeof value === 'string') out[name] = value;
  }
  return out;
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
    // v1.4.0：旧存档补空数组 / 空对象
    history: normalizeHistory(item.history),
    holderValues: normalizeHolderValues(item.holderValues),
  };
}

/**
 * 归一化片段链，剔除残缺项。
 * @param raw 原始数组
 */
export function normalizeChains(raw: unknown): SnippetChain[] {
  if (!Array.isArray(raw)) return [];
  const out: SnippetChain[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const stepIds = Array.isArray(row.stepIds)
      ? row.stepIds.map(s => str(s).trim()).filter(s => !!s)
      : [];
    out.push({
      id: str(row.id).trim() || makeId(),
      title: str(row.title).trim() || '未命名链',
      stepIds,
      icon: str(row.icon).trim() || 'PlayArrow',
    });
  }
  return out;
}

/**
 * 归一化整个存档，并完成旧版本迁移。
 * @param raw 原始存档
 */
/** 归一化按日使用计数：只留合法日期键与正整数，最多保留 60 天。 */
function normalizeUsage(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, number> = {};
  Object.keys(raw as Record<string, unknown>).forEach(key => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return;
    const value = num((raw as Record<string, unknown>)[key], 0);
    if (value > 0) out[key] = Math.floor(value);
  });
  return Object.keys(out).sort().slice(-60).reduce<Record<string, number>>((acc, key) => {
    acc[key] = out[key];
    return acc;
  }, {});
}

/** 把时间戳格式化成 YYYY-MM-DD。 */
function dayKey(ts: number): string {
  const d = new Date(ts);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

export function normalizeData(raw: unknown): BubblesData {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawSnippets = src.snippets;
  const snippets = Array.isArray(rawSnippets) ? rawSnippets.map(normalizeSnippet) : builtinSnippets();

  const rawConfig = (src.config && typeof src.config === 'object' ? src.config : {}) as Record<string, unknown>;
  const rawMode = str(rawConfig.mode);
  const known = MODES.some(m => m.id === rawMode);
  const migrated: PresentMode = known ? (rawMode as PresentMode) : LEGACY_MODE_MAP[rawMode] ?? 'composer';

  const rawSort = str(rawConfig.sortMode);
  const sortMode: SortMode = rawSort === 'recent' ? 'recent' : 'manual';
  const rawLen = str(rawConfig.aiLength);
  const aiLength: 'short' | 'normal' | 'detail' =
    rawLen === 'short' || rawLen === 'detail' ? rawLen : 'normal';

  return {
    version: 1,
    snippets,
    // v1.4.0：旧存档没有 chains，补空数组
    chains: normalizeChains(src.chains),
    trash: Array.isArray(src.trash) ? src.trash.map((row: any) => ({ item: normalizeSnippet(row && row.item), deletedAt: num(row && row.deletedAt, 0) })) : [],
    usage: normalizeUsage(src.usage),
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
      showCategoryDot: rawConfig.showCategoryDot !== false,
      recentDot: rawConfig.recentDot !== false,
    },
  };
}

/** 创建空存档。 */
export function defaultData(): BubblesData {
  return { version: 1, snippets: builtinSnippets(), config: defaultConfig(), chains: [], rev: 0 };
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
    history: [],
    holderValues: {},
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
  if (index >= 0) {
    // v1.4.0：内容真的变了才把旧内容推入历史，避免重复保存刷爆历史
    const old = next.snippets[index];
    if (old.content !== incoming.content) {
      const pushed: SnippetHistoryEntry[] = [{ content: old.content, savedAt: Date.now() }].concat(
        old.history || []
      );
      // 最多保留 MAX_HISTORY 条，最新的在前
      incoming.history = pushed.slice(0, MAX_HISTORY);
    } else {
      // 内容没变：保留原历史，不要被表单里的空数组覆盖
      incoming.history = old.history || [];
    }
    next.snippets[index] = incoming;
  } else {
    next.snippets.push(incoming);
  }
  return next;
}

/**
 * 删除片段（兼容旧调用）：v1.6.0 起语义改为「移入回收站」。
 * 界面侧直接调用 trashSnippet，这里保留导出以免破坏外部调用方。
 * @param data 存档
 * @param id 片段 id
 */
export function removeSnippet(data: BubblesData, id: string): BubblesData {
  return trashSnippet(data, id, Date.now());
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
  // v1.6.3：同时记一条按日使用事件，7 天统计才有真实点击次数。
  const key = dayKey(now);
  const usage = { ...(next.usage || {}) };
  usage[key] = (usage[key] || 0) + 1;
  next.usage = normalizeUsage(usage);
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

/** 导出选项（v1.5.0）。默认只导片段，且不携带历史与占位符记忆。 */
export interface ExportOptions {
  /** 是否把每条片段的 history 一并导出（默认不导，连键都不出现）。 */
  includeHistory?: boolean;
  /** 是否把每条片段的 holderValues 一并导出（默认不导，连键都不出现）。 */
  includeHolderValues?: boolean;
  /** 是否把片段链一并导出（默认不导）。 */
  includeChains?: boolean;
  /** 是否把设置（config）一并导出（默认不导）。 */
  includeConfig?: boolean;
  /** 是否把回收站一并导出（默认不导）。 */
  includeTrash?: boolean;
  /** 兼容旧调用：为 true 等价于同时勾选 chains 与 config。 */
  includeChainsConfig?: boolean;
}

/**
 * 导出为分享用 JSON。
 *
 * 默认只导 snippets，并剥掉 history / holderValues 两个键（整键删除，不是置空），
 * 避免分享出去的文件带上别人的历史版本与占位符记忆。
 * chains 与 config 仅在 options.includeChainsConfig 为 true 时写入。
 * @param data 存档
 * @param options 导出选项
 */
export function exportPayload(data: BubblesData, options: ExportOptions = {}): string {
  const normalized = normalizeData(data);
  const snippets = normalized.snippets.map(item => {
    const copy: Record<string, unknown> = { ...item };
    if (options.includeHistory !== true) delete copy.history;
    if (options.includeHolderValues !== true) delete copy.holderValues;
    return copy;
  });
  const payload: Record<string, unknown> = {
    format: 'prompt-bubbles',
    version: 1,
    exportedAt: new Date().toISOString(),
    snippets,
  };
  const withChains = options.includeChains === true || options.includeChainsConfig === true;
  const withConfig = options.includeConfig === true || options.includeChainsConfig === true;
  if (withChains) payload.chains = normalized.chains;
  if (withConfig) payload.config = normalized.config;
  // v1.6.3：回收站也可选导出，否则删掉的内容备份不出来。
  if (options.includeTrash === true) payload.trash = (normalized as BubblesData & { trash?: unknown }).trash || [];
  payload.usage = normalized.usage || {};
  return JSON.stringify(payload, null, 2);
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
/** 导入时把文件里的 config 按字段合并到当前设置，缺的字段保留原值。 */
function mergeConfig(current: BubblesConfig, raw: unknown): BubblesConfig {
  if (!raw || typeof raw !== 'object') return current;
  return normalizeData({ snippets: [], config: { ...current, ...(raw as Record<string, unknown>) } }).config;
}

/** 给「保留两份」生成不重复的标题：原名（导入版）、原名（导入版2）… */
function uniqueImportTitle(base: string, taken: string[]): string {
  const first = base + '（导入版）';
  if (taken.indexOf(first) < 0) return first;
  let n = 2;
  while (taken.indexOf(base + '（导入版' + n + '）') >= 0) n += 1;
  return base + '（导入版' + n + '）';
}

/** 把导入文件里的回收站条目合并进来（按 item.id 去重）。 */
function mergeTrashRows(
  current: { item: Snippet; deletedAt: number }[],
  raw: unknown
): { item: Snippet; deletedAt: number }[] {
  if (!Array.isArray(raw)) return current;
  const rows = current.slice();
  raw.forEach(entry => {
    if (!entry || typeof entry !== 'object') return;
    const row = entry as Record<string, unknown>;
    const item = normalizeSnippet(row.item);
    if (rows.some(exist => exist.item.id === item.id)) return;
    rows.push({ item, deletedAt: num(row.deletedAt, 0) });
  });
  return rows.sort((x, y) => x.deletedAt - y.deletedAt).slice(-50);
}

export function importPayload(data: BubblesData, text: string, mode: 'overwrite' | 'replace' | 'merge' | 'keepBoth' | 'skip' = 'overwrite'): ImportResult {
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
  const hasChains = obj.chains !== undefined;
  const hasConfig = obj.config !== undefined;
  const hasTrash = obj.trash !== undefined;
  if (!incoming.length && !hasChains && !hasConfig && !hasTrash && obj.usage === undefined) throw new Error('没有可导入的片段');

  const next = normalizeData(data);
  const applyExtras = (target: BubblesData, mergeMode: boolean): void => {
    if (hasChains) {
      const incomingChains = normalizeChains(obj.chains);
      if (!mergeMode) target.chains = incomingChains;
      else {
        const merged = target.chains.slice();
        incomingChains.forEach(chain => {
          const index = merged.findIndex(row => row.id === chain.id);
          if (index >= 0) merged[index] = chain;
          else merged.push(chain);
        });
        target.chains = merged;
      }
    }
    if (hasConfig) target.config = mergeMode ? mergeConfig(target.config, obj.config) : mergeConfig(normalizeData({}).config, obj.config);
    if (hasTrash) {
      const rows = mergeTrashRows((target as BubblesData & { trash?: { item: Snippet; deletedAt: number }[] }).trash || [], obj.trash);
      (target as BubblesData & { trash?: { item: Snippet; deletedAt: number }[] }).trash = rows;
    }
    if (obj.usage !== undefined) {
      const incomingUsage = normalizeUsage(obj.usage);
      if (!mergeMode) target.usage = incomingUsage;
      else {
        const mergedUsage: Record<string, number> = { ...(target.usage || {}) };
        Object.keys(incomingUsage).forEach(key => {
          mergedUsage[key] = Math.max(mergedUsage[key] || 0, incomingUsage[key]);
        });
        target.usage = normalizeUsage(mergedUsage);
      }
    }
  };

  if (mode === 'overwrite' || mode === 'replace') {
    if (incoming.length) next.snippets = incoming.map(normalizeSnippet);
    applyExtras(next, false);
    return { data: next, added: incoming.length, updated: 0, skipped: 0 };
  }

  const existing = next.snippets.slice();
  let added = 0;
  let updated = 0;
  let skipped = 0;
  incoming.map(normalizeSnippet).forEach(item => {
    const byId = existing.findIndex(row => row.id === item.id);
    if (byId >= 0 && mode === 'skip') {
      skipped += 1;
      return;
    }
    if (byId >= 0 && mode === 'keepBoth') {
      const titleIndex = existing.findIndex(row => row.title === item.title);
      const copy = { ...item, id: makeId(), title: uniqueImportTitle(item.title, existing.map(row => row.title)) };
      existing.splice(titleIndex >= 0 ? titleIndex + 1 : byId + 1, 0, copy);
      added += 1;
      return;
    }
    if (byId >= 0) {
      existing[byId] = item;
      updated += 1;
      return;
    }
    const titleIndex = existing.findIndex(row => row.title === item.title);
    if (titleIndex >= 0) {
      if (mode === 'keepBoth') {
        const copy = { ...item, id: makeId(), title: uniqueImportTitle(item.title, existing.map(row => row.title)) };
        existing.splice(titleIndex + 1, 0, copy);
        added += 1;
      } else {
        skipped += 1;
      }
      return;
    }
    existing.push(item);
    added += 1;
  });
  next.snippets = existing;
  applyExtras(next, true);
  return { data: next, added, updated, skipped };
}

/** 将片段移入回收站（通过 data.trash 扩展存储，旧存档兼容）。 */
export function trashSnippet(data: BubblesData, id: string, now = Date.now()): BubblesData {
  const next = normalizeData(data) as BubblesData & { trash?: { item: Snippet; deletedAt: number }[] };
  if (!Array.isArray(next.trash)) next.trash = [];
  const index = next.snippets.findIndex(item => item.id === id);
  if (index < 0) return next;
  const item = next.snippets.splice(index, 1)[0];
  next.trash = (next.trash || []).concat([{ item, deletedAt: now }]).sort((a, b) => a.deletedAt - b.deletedAt).slice(-50);
  return next;
}

export function restoreTrashedSnippet(data: BubblesData, id: string): BubblesData {
  const next = normalizeData(data) as BubblesData & { trash?: { item: Snippet; deletedAt: number }[] };
  const rows = next.trash || [];
  const index = rows.findIndex(row => row.item.id === id);
  if (index < 0) return next;
  next.snippets.push(rows[index].item);
  next.trash = rows.filter((_, i) => i !== index);
  return next;
}

export function purgeTrash(data: BubblesData, now = Date.now()): BubblesData {
  const next = normalizeData(data) as BubblesData & { trash?: { item: Snippet; deletedAt: number }[] };
  next.trash = (next.trash || []).filter(row => row.deletedAt <= 0 || now - row.deletedAt <= 30 * 86400000);
  return next;
}

export function emptyTrash(data: BubblesData): BubblesData {
  const next = normalizeData(data) as BubblesData & { trash?: { item: Snippet; deletedAt: number }[] };
  next.trash = [];
  return next;
}

export function unknownPlaceholders(content: string, known: string[] = ['日期', '时间', '对话标题']): string[] {
  const knownSet = new Set(known);
  return extractPlaceholders(content).filter(name => !knownSet.has(name));
}

export function usageByDay(snippets: Snippet[], days = 7, now = Date.now()): { date: string; count: number }[] {
  const result: { date: string; count: number }[] = [];
  const totals: Record<string, number> = {};
  for (const item of snippets || []) {
    if (item.lastUsedAt > 0 && item.lastUsedAt <= now) {
      const key = dayKey(item.lastUsedAt);
      totals[key] = (totals[key] || 0) + 1;
    }
  }
  for (let i = Math.max(0, days - 1); i >= 0; i--) {
    const key = dayKey(now - i * 86400000);
    result.push({ date: key, count: totals[key] || 0 });
  }
  return result;
}

/**
 * 按日使用统计（v1.6.3）。
 *
 * 优先用存档里的 `usage` 计数（markUsed 每次点击都会 +1），这才是「那天点了多少次」。
 * 旧存档没有 usage 时回落到按 lastUsedAt 估算，至少不会一片空白。
 * @param data 存档
 * @param days 天数（含今天）
 * @param now 时间基准
 */
/**
 * 旧存档回填按日使用计数（v1.6.4）。
 *
 * 1.6.3 之前只记了 usedCount + lastUsedAt，没有按日事件表，所以 7 天统计只能按
 * 「最近一次使用日」估算。这里在启动时把已知信息一次性摊平进 usage：
 * 每条片段的 usedCount 全部记到它的 lastUsedAt 那天。
 *
 * 这是「已知信息的最优还原」，不是真实逐日分布，但比一片空白或恒为 1 更接近事实；
 * 迁移只做一次（回填后 usage 非空，不会再覆盖真实数据）。
 * @param data 存档
 * @returns 回填后的存档与是否发生回填
 */
export function backfillUsage(data: BubblesData): { data: BubblesData; filled: boolean } {
  const next = normalizeData(data);
  const table = next.usage || {};
  if (Object.keys(table).length > 0) return { data: next, filled: false };
  const seeded: Record<string, number> = {};
  let touched = false;
  next.snippets.forEach(item => {
    if (!(item.lastUsedAt > 0)) return;
    const count = item.usedCount > 0 ? item.usedCount : 1;
    const key = dayKey(item.lastUsedAt);
    seeded[key] = (seeded[key] || 0) + count;
    touched = true;
  });
  if (!touched) return { data: next, filled: false };
  next.usage = normalizeUsage(seeded);
  return { data: next, filled: true };
}

export function usageByDayFromData(data: BubblesData, days = 7, now = Date.now()): { date: string; count: number }[] {
  const normalized = normalizeData(data);
  const table = normalized.usage || {};
  if (Object.keys(table).length === 0) return usageByDay(normalized.snippets, days, now);
  const result: { date: string; count: number }[] = [];
  for (let i = Math.max(0, days - 1); i >= 0; i--) {
    const key = dayKey(now - i * 86400000);
    result.push({ date: key, count: table[key] || 0 });
  }
  return result;
}

export function diffPayloads(beforeText: string, afterText: string): { added: string[]; removed: string[]; changed: { title: string; before: string; after: string }[] } {
  const parse = (text: string): Snippet[] => { const obj = JSON.parse(text); const rows = Array.isArray(obj) ? obj : obj.snippets; return (Array.isArray(rows) ? rows : []).map(normalizeSnippet); };
  const a = parse(beforeText), b = parse(afterText);
  const added = b.filter(x => !a.some(y => y.id === x.id)).map(x => x.title);
  const removed = a.filter(x => !b.some(y => y.id === x.id)).map(x => x.title);
  const changed = b.filter(x => a.some(y => y.id === x.id && y.content !== x.content)).map(x => { const y = a.find(z => z.id === x.id)!; return { title: x.title, before: y.content, after: x.content }; });
  // v1.6.3：链与设置的差异也要报，否则「导出带链、diff 看不见」名不副实。
  const parseChains = (text: string): SnippetChain[] => { try { const obj = JSON.parse(text); return normalizeChains(Array.isArray(obj) ? [] : obj.chains); } catch { return []; } };
  const parseConfig = (text: string): Record<string, unknown> | null => { try { const obj = JSON.parse(text); const cfg = Array.isArray(obj) ? undefined : obj.config; return cfg && typeof cfg === 'object' ? (cfg as Record<string, unknown>) : null; } catch { return null; } };
  const chainA = parseChains(beforeText), chainB = parseChains(afterText);
  chainB.filter(row => !chainA.some(old => old.id === row.id)).forEach(row => added.push('链：' + row.title));
  chainA.filter(row => !chainB.some(next => next.id === row.id)).forEach(row => removed.push('链：' + row.title));
  chainB.forEach(row => {
    const old = chainA.find(item => item.id === row.id);
    if (!old) return;
    if (old.title !== row.title || JSON.stringify(old.stepIds) !== JSON.stringify(row.stepIds)) {
      changed.push({ title: '链：' + row.title, before: old.title + '（' + old.stepIds.length + ' 步）', after: row.title + '（' + row.stepIds.length + ' 步）' });
    }
  });
  const cfgA = parseConfig(beforeText), cfgB = parseConfig(afterText);
  if (cfgA && cfgB) {
    const keys = new Set(Object.keys(cfgA).concat(Object.keys(cfgB)));
    keys.forEach(key => {
      const left = JSON.stringify(cfgA[key]);
      const right = JSON.stringify(cfgB[key]);
      if (left === right) return;
      changed.push({ title: '设置：' + key, before: left === undefined ? '（无）' : left, after: right === undefined ? '（无）' : right });
    });
  }
  return { added, removed, changed };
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
  // 兼容简单空格占位符，如 {{ 姓名 }}；避免与标准匹配重复。
  const fallback = text.match(/\{\{\s*([^{}\n]{1,20}?)\s*\}\}/g) || [];
  fallback.forEach(token => { const name = token.replace(/^\{\{\s*|\s*\}\}$/g, '').trim(); if (name && found.indexOf(name) < 0) found.push(name); });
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

// ===== v1.4.0 新增纯函数 =====

/**
 * 分类名 → 调色板颜色。同名永远得到同一颜色。
 * @param category 分类名
 */
export function categoryColor(category: string): string {
  const name = str(category).trim();
  if (!name) return CATEGORY_COLORS[0];
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % 100000007;
  }
  return CATEGORY_COLORS[hash % CATEGORY_COLORS.length];
}

/**
 * 从某条片段恢复一个历史版本（只返回新存档，由界面确认后再保存）。
 * @param data 存档
 * @param id 片段 id
 * @param historyIndex 历史下标（0 为最近一条）
 */
export function restoreHistory(data: BubblesData, id: string, historyIndex: number): BubblesData {
  const next = normalizeData(data);
  const index = next.snippets.findIndex(item => item.id === id);
  if (index < 0) return next;
  const item = next.snippets[index];
  const entry = (item.history || [])[historyIndex];
  if (!entry) return next;
  // 恢复时把当前内容也推入历史，这样「恢复」本身也可撤销
  const pushed: SnippetHistoryEntry[] = [{ content: item.content, savedAt: Date.now() }].concat(
    (item.history || []).filter((_, i) => i !== historyIndex)
  );
  next.snippets[index] = {
    ...item,
    content: entry.content,
    history: pushed.slice(0, MAX_HISTORY),
  };
  return next;
}

/**
 * 记住某条片段占位符填过的值。
 * @param data 存档
 * @param id 片段 id
 * @param values 本次填写值
 */
export function rememberHolderValues(
  data: BubblesData,
  id: string,
  values: Record<string, string>
): BubblesData {
  const next = normalizeData(data);
  const index = next.snippets.findIndex(item => item.id === id);
  if (index < 0) return next;
  const merged: Record<string, string> = { ...(next.snippets[index].holderValues || {}) };
  for (const key of Object.keys(values || {})) {
    const name = str(key).trim();
    if (!name) continue;
    const value = str(values[key]);
    if (value !== '') merged[name] = value;
  }
  next.snippets[index] = { ...next.snippets[index], holderValues: merged };
  return next;
}

/**
 * 清空某条片段的占位符记忆。
 * @param data 存档
 * @param id 片段 id
 */
export function clearHolderValues(data: BubblesData, id: string): BubblesData {
  const next = normalizeData(data);
  const index = next.snippets.findIndex(item => item.id === id);
  if (index < 0) return next;
  next.snippets[index] = { ...next.snippets[index], holderValues: {} };
  return next;
}

/**
 * 取某条片段的占位符预填值：只返回该片段真的用到的占位符。
 * @param item 片段
 */
export function holderPrefill(item: Snippet): Record<string, string> {
  const out: Record<string, string> = {};
  const names = extractPlaceholders(item.content);
  const saved = item.holderValues || {};
  for (const name of names) {
    if (builtinPlaceholder(name) !== null) continue; // 内置占位符自动算，不需要预填
    if (Object.prototype.hasOwnProperty.call(saved, name)) out[name] = saved[name];
  }
  return out;
}

/**
 * 片段链执行：把已删步骤跳过，返回真正要走的片段序列。
 * @param data 存档
 * @param chainId 链 id
 * @returns 有效片段序列与缺失的步骤 id
 */
export function chainSteps(
  data: BubblesData,
  chainId: string
): { steps: Snippet[]; missing: string[] } {
  const chain = (data.chains || []).find(item => item.id === chainId);
  if (!chain) return { steps: [], missing: [] };
  const steps: Snippet[] = [];
  const missing: string[] = [];
  for (const stepId of chain.stepIds) {
    const found = data.snippets.find(item => item.id === stepId);
    if (found) steps.push(found);
    else missing.push(stepId);
  }
  return { steps, missing };
}

/** 新建空链。 */
export function emptyChain(): SnippetChain {
  return { id: makeId(), title: '', stepIds: [], icon: 'PlayArrow' };
}

/**
 * 新增或更新一条链。
 * @param data 存档
 * @param chain 链
 */
export function upsertChain(data: BubblesData, chain: unknown): BubblesData {
  const next = normalizeData(data);
  const incoming = normalizeChains([chain])[0];
  if (!incoming) return next;
  const index = next.chains.findIndex(item => item.id === incoming.id);
  if (index >= 0) next.chains[index] = incoming;
  else next.chains.push(incoming);
  return next;
}

/**
 * 删除一条链。
 * @param data 存档
 * @param id 链 id
 */
export function removeChain(data: BubblesData, id: string): BubblesData {
  const next = normalizeData(data);
  next.chains = next.chains.filter(item => item.id !== id);
  return next;
}

/**
 * 使用统计：按三组给出建议。
 * @param data 存档
 * @param now 时间基准
 * @returns 分组结果
 */
export function usageReport(
  data: BubblesData,
  now = Date.now()
): { neverUsed: Snippet[]; stale: Snippet[]; frequent: Snippet[]; total: number; categories: number; totalUses: number } {
  const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
  const list = data.snippets || [];
  const neverUsed = list.filter(item => (item.usedCount || 0) === 0);
  const stale = list.filter(
    item => (item.usedCount || 0) > 0 && item.lastUsedAt > 0 && now - item.lastUsedAt > THIRTY_DAYS
  );
  // 高频：用过且次数排在前面，取前 5 条
  const frequent = list
    .filter(item => (item.usedCount || 0) >= 2)
    .slice()
    .sort((a, b) => (b.usedCount || 0) - (a.usedCount || 0))
    .slice(0, 5);
  return {
    neverUsed,
    stale,
    frequent,
    total: list.length,
    categories: categoriesOf(data).length,
    totalUses: list.reduce((sum, item) => sum + (item.usedCount || 0), 0),
  };
}

/**
 * 拼音首字母匹配：内置一份常用字映射，够用即可。
 * @param text 待查文本
 * @param query 用户输入的首字母（如 jjd）
 */
export function pinyinInitialsMatch(text: string, query: string): boolean {
  const q = str(query).trim().toLowerCase();
  if (!q) return false;
  const initials = pinyinInitials(text);
  return initials.indexOf(q) >= 0;
}

/** 常用字 → 拼音首字母。用数组表示避免对象字面量重复键。 */
const PINYIN_PAIRS: readonly [string, string][] = [
  ['交', 'j'], ['接', 'j'], ['文', 'w'], ['档', 'd'], ['角', 'j'], ['色', 's'], ['卡', 'k'],
  ['规', 'g'], ['矩', 'j'], ['继', 'j'], ['续', 'x'], ['上', 's'], ['一', 'y'], ['轮', 'l'],
  ['长', 'c'], ['排', 'p'], ['查', 'c'], ['指', 'z'], ['令', 'l'], ['三', 's'], ['句', 'j'],
  ['话', 'h'], ['总', 'z'], ['结', 'j'], ['代', 'd'], ['码', 'm'], ['审', 's'], ['提', 't'],
  ['示', 's'], ['词', 'c'], ['模', 'm'], ['板', 'b'], ['工', 'g'], ['具', 'j'], ['搜', 's'],
  ['索', 's'], ['设', 's'], ['置', 'z'], ['灵', 'l'], ['感', 'g'], ['终', 'z'], ['端', 'd'],
  ['书', 's'], ['签', 'q'], ['聊', 'l'], ['天', 't'], ['发', 'f'], ['送', 's'], ['复', 'f'],
  ['制', 'z'], ['插', 'c'], ['入', 'r'], ['删', 's'], ['除', 'c'], ['编', 'b'], ['辑', 'j'],
  ['保', 'b'], ['存', 'c'], ['导', 'd'], ['出', 'c'], ['分', 'f'], ['类', 'l'], ['顶', 'd'],
  ['使', 's'], ['用', 'y'], ['统', 't'], ['计', 'j'], ['清', 'q'], ['理', 'l'], ['备', 'b'],
  ['份', 'f'], ['快', 'k'], ['照', 'z'], ['恢', 'h'], ['链', 'l'], ['步', 'b'], ['骤', 'z'],
  ['帮', 'b'], ['我', 'w'], ['写', 'x'], ['改', 'g'], ['优', 'y'], ['化', 'h'], ['批', 'p'],
  ['量', 'l'], ['生', 's'], ['成', 'c'], ['历', 'l'], ['史', 's'], ['版', 'b'], ['本', 'b'],
  ['占', 'z'], ['位', 'w'], ['符', 'f'], ['值', 'z'], ['记', 'j'], ['忆', 'y'], ['点', 'd'],
  ['开', 'k'], ['关', 'g'], ['中', 'z'], ['英', 'y'], ['数', 's'], ['据', 'j'], ['库', 'k'],
  ['口', 'k'], ['配', 'p'], ['项', 'x'], ['目', 'm'], ['测', 'c'], ['试', 's'], ['验', 'y'],
  ['证', 'z'], ['部', 'b'], ['署', 's'], ['布', 'b'], ['传', 'c'], ['下', 'x'], ['载', 'z'],
  ['安', 'a'], ['装', 'z'], ['启', 'q'], ['动', 'd'], ['运', 'y'], ['行', 'x'],
] as const;

/** 由数组构建查找表，同字取首个映射。 */
const PINYIN_MAP: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const [ch, initial] of PINYIN_PAIRS) {
    if (!map[ch]) map[ch] = initial;
  }
  return map;
})();

/**
 * 把中文转成拼音首字母串；非中文原样保留小写。
 * @param text 文本
 */
export function pinyinInitials(text: string): string {
  const source = str(text);
  let out = '';
  for (const ch of source) {
    const mapped = PINYIN_MAP[ch];
    if (mapped) out += mapped;
    else if (/[a-zA-Z]/.test(ch)) out += ch.toLowerCase();
    else if (/[0-9]/.test(ch)) out += ch;
  }
  return out;
}

/**
 * 增强搜索：标题 + 正文 + 拼音首字母。
 * 与 filterSnippets 签名保持兼容，另加正文命中信息。
 * @param list 片段列表
 * @param query 关键词
 * @param category 分类过滤（'全部' 或空表示不过滤）
 * @returns 命中的片段 + 每个片段的命中类型
 */
export function searchSnippets(
  list: Snippet[],
  query: string,
  category = '全部'
): { items: Snippet[]; hits: Record<string, 'title' | 'content' | 'pinyin'> } {
  const q = str(query).trim();
  const cat = str(category).trim();
  const base = list.filter(item => !cat || cat === '全部' || item.category === cat);
  if (!q) return { items: base, hits: {} };

  const lower = q.toLowerCase();
  const items: Snippet[] = [];
  const hits: Record<string, 'title' | 'content' | 'pinyin'> = {};

  for (const item of base) {
    if (str(item.title).toLowerCase().indexOf(lower) >= 0) {
      items.push(item);
      hits[item.id] = 'title';
      continue;
    }
    // 拼音首字母：标题或正文都算
    if (pinyinInitialsMatch(item.title + ' ' + item.content, lower)) {
      items.push(item);
      hits[item.id] = 'pinyin';
      continue;
    }
    if (str(item.content).toLowerCase().indexOf(lower) >= 0) {
      items.push(item);
      hits[item.id] = 'content';
    }
  }
  return { items, hits };
}

/**
 * 取正文命中的上下文片段（前后各 20 字）。
 * @param content 正文
 * @param query 关键词
 */
export function contentExcerpt(content: string, query: string): string {
  const text = str(content);
  const q = str(query).trim();
  if (!q) return '';
  const index = text.toLowerCase().indexOf(q.toLowerCase());
  if (index < 0) return '';
  const start = Math.max(0, index - 20);
  const end = Math.min(text.length, index + q.length + 20);
  return (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
}

/**
 * 导出为 Markdown 清单（按分类分组）。
 * @param data 存档
 */
export function exportMarkdown(data: BubblesData): string {
  const lines: string[] = [];
  lines.push('# 提示词气泡清单');
  lines.push('');
  lines.push('共 ' + data.snippets.length + ' 条片段。');
  lines.push('');

  const groups: Record<string, Snippet[]> = {};
  for (const item of data.snippets) {
    const key = str(item.category).trim() || '未分类';
    if (!groups[key]) groups[key] = [];
    groups[key].push(item);
  }

  const ACTION_ZH: Record<string, string> = { copy: '复制', send: '发送' };
  for (const category of Object.keys(groups)) {
    lines.push('## ' + category);
    lines.push('');
    for (const item of groups[category]) {
      lines.push('### ' + item.title);
      lines.push('');
      lines.push(
        '动作：' + (ACTION_ZH[item.action] || item.action) +
        ' ｜ 分类：' + (item.category || '未分类') +
        ' ｜ 置顶：' + (item.pinned ? '是' : '否')
      );
      lines.push('');
      lines.push('```');
      lines.push(item.content);
      lines.push('```');
      lines.push('');
    }
  }
  return lines.join('\n');
}

/**
 * 按标题精确匹配片段（供 /bubbles send 用）。
 * @param data 存档
 * @param title 标题
 */
export function findSnippetByTitle(data: BubblesData, title: string): Snippet | null {
  const target = str(title).trim();
  if (!target) return null;
  return data.snippets.find(item => str(item.title).trim() === target) || null;
}

/**
 * 快照轮转：把现有快照依次后移，最旧的丢弃。
 * 返回新的快照文件名顺序（从旧到新）。
 * @param existing 现有快照编号（1..5）
 * @param max 上限
 */
export function rotateSnapshots(existing: number[], max = MAX_SNAPSHOTS): number[] {
  const kept = existing
    .filter(n => Number.isFinite(n) && n >= 1 && n <= max)
    .sort((a, b) => a - b);
  // 后移一位：1→2, 2→3 ... max 被丢弃
  const shifted = kept.map(n => n + 1).filter(n => n <= max);
  // 新的最新一份占用 1
  return [1].concat(shifted).sort((a, b) => a - b);
}

// ===== v1.5.0 新增纯函数 =====

/**
 * 克隆一条片段：紧跟原片段之后插入一条「（副本）」。
 * 副本不继承使用记录与占位符记忆。
 * @param data 存档
 * @param id 原片段 id
 * @returns 新存档；原片段不存在时原样返回（不抛错）
 */
export function cloneSnippet(data: BubblesData, id: string): BubblesData {
  const next = normalizeData(data);
  const index = next.snippets.findIndex(item => item.id === id);
  if (index < 0) return next;

  const origin = next.snippets[index];
  const copy: Snippet = {
    id: makeId(),
    title: origin.title + '（副本）',
    content: origin.content,
    category: origin.category,
    icon: origin.icon,
    action: origin.action,
    pinned: origin.pinned,
    usedCount: 0,
    lastUsedAt: 0,
    history: [],
    holderValues: {},
  };
  next.snippets.splice(index + 1, 0, copy);
  return next;
}

/**
 * 取最近用过的片段 id（按 lastUsedAt 倒序，最多 limit 个）。
 * 从没用过（lastUsedAt 为 0）的不计入；lastUsedAt 相同按原顺序稳定。
 * @param snippets 片段列表
 * @param limit 最多取几个
 * @returns 片段 id 数组
 */
export function recentUsedIds(snippets: Snippet[], limit = 3): string[] {
  const list = (Array.isArray(snippets) ? snippets : []).filter(item => Number(item.lastUsedAt) > 0);
  // Node 的 Array.prototype.sort 是稳定排序，同 lastUsedAt 保持原顺序
  list.sort((a, b) => Number(b.lastUsedAt) - Number(a.lastUsedAt));
  return list.slice(0, Math.max(0, limit)).map(item => item.id);
}

/** 导入预览：将被新增 / 覆盖 / 跳过的片段标题与前后对比。 */
export interface ImportPreview {
  added: string[];
  updated: { title: string; before: string; after: string }[];
  skipped: string[];
}

/**
 * 计算导入预览（不落盘）。合并规则与 importPayload 的 merge 模式完全一致。
 * @param data 当前存档
 * @param text JSON 文本
 * @returns 预览；解析失败时抛中文 Error
 */
export function computeImportPreview(data: BubblesData, text: string, mode: 'overwrite' | 'replace' | 'merge' | 'keepBoth' | 'skip' = 'overwrite'): ImportPreview {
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
  // v1.6.2：只导链 / 只导设置的文件，片段为空也允许预览。
  if (!incoming.length && obj.chains === undefined && obj.config === undefined && obj.trash === undefined && obj.usage === undefined) throw new Error('没有可导入的片段');

  const existing = mode === 'merge' || mode === 'keepBoth' || mode === 'skip' ? normalizeData(data).snippets.slice() : [];
  const added: string[] = [];
  const updated: { title: string; before: string; after: string }[] = [];
  const skipped: string[] = [];

  incoming.map(normalizeSnippet).forEach(item => {
    const byId = existing.findIndex(row => row.id === item.id);
    if (byId >= 0 && mode === 'skip') {
      skipped.push(item.title);
      return;
    }
    if (byId >= 0 && mode === 'keepBoth') {
      const titleIndex = existing.findIndex(row => row.title === item.title);
      const copy = { ...item, id: makeId(), title: uniqueImportTitle(item.title, existing.map(row => row.title)) };
      added.push(copy.title);
      existing.splice(titleIndex >= 0 ? titleIndex + 1 : byId + 1, 0, copy);
      return;
    }
    if (byId >= 0) {
      updated.push({
        title: item.title,
        before: existing[byId].content.slice(0, 80),
        after: item.content.slice(0, 80),
      });
      existing[byId] = item;
      return;
    }
    const titleIndex = existing.findIndex(row => row.title === item.title);
    if (titleIndex >= 0) {
      if (mode === 'keepBoth') {
        const copy = { ...item, id: makeId(), title: uniqueImportTitle(item.title, existing.map(row => row.title)) };
        added.push(copy.title);
        existing.splice(titleIndex + 1, 0, copy);
      } else {
        skipped.push(item.title);
      }
      return;
    }
    added.push(item.title);
    existing.push(item);
  });

  return { added, updated, skipped };
}

/** 中日韩统一表意文字（用于估算 token）。 */
const CJK_RE = /[\u4e00-\u9fff]/;

/**
 * 粗估 token 数：中文 × 0.6 + 其他字符 × 0.35，四舍五入取整。
 * @param text 文本
 * @returns 估算 token 数；空串返回 0
 */
export function estimateTokens(text: string): number {
  const value = str(text);
  if (!value) return 0;
  let cjk = 0;
  let other = 0;
  // for...of 按码点遍历，避免代理对把一个汉字算成两个字符
  for (const ch of value) {
    if (CJK_RE.test(ch)) cjk += 1;
    else other += 1;
  }
  return Math.round(cjk * 0.6 + other * 0.35);
}
