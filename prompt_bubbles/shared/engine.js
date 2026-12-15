/**
 * 提示词气泡 · 引擎
 * 负责：片段存档（JSON 文件）、增删改查排序、动作执行（复制 / 插入 / 发送）、
 * 以及悬浮窗形态的权限探测、开关与尺寸切换。
 *
 * 约定（踩过的坑）：
 *  1) Tools.Files.read 返回 FileContentData 对象，不能直接 String() 当正文，统一走 readText()。
 *  2) 悬浮窗能力一律先 capabilities() 探测，失败必须降级，绝不抛到界面上。
 *  3) 图标只用 Material PascalCase 名。
 */

const DATA_FILE_NAME = 'data.json';
const DIR_NAME = 'prompt_bubbles';
const IPC_PENDING = 'prompt_bubbles.set_pending';


/**
 * 按屏幕宽度自适应窗口宽度（v1.0.1 起不再写死）。
 * 目标：宽约占屏幕 62%，且必须留出足量横向可拖动空间。
 *  - 小屏（320dp）：约 198dp，x 可动范围 ~110dp
 *  - 常见屏（360dp）：约 223dp，x 可动范围 ~125dp
 *  - 平板（800dp+）：上限 320dp，避免拉得过宽
 */
function expandedSizeFor(metrics) {
  const screenW = metrics && Number.isFinite(metrics.width) && metrics.width > 0 ? metrics.width : 360;
  const screenH = metrics && Number.isFinite(metrics.height) && metrics.height > 0 ? metrics.height : 780;
  const usable = screenW - EDGE_MARGIN * 2;
  // 最多占屏 66%，至少 168dp，最多 320dp
  let width = Math.round(Math.min(320, Math.max(168, Math.min(usable * 0.66, screenW * 0.78))));
  // 关键：必须给横向拖动留出至少 40dp，否则又会「只能上下滑」
  const minDragRoom = 40;
  if (screenW - width - EDGE_MARGIN * 2 < minDragRoom) {
    width = Math.max(140, Math.round(screenW - EDGE_MARGIN * 2 - minDragRoom));
  }
  let height = Math.round(Math.min(420, Math.max(240, screenH * 0.42)));
  return { width: width, height: height };
}

/**
 * 悬浮窗靠边留白（dp）。窗口必须明显窄于屏幕，否则宿主的边界钳制会把 x 压成
 * 「屏幕宽 - 窗口宽」，看起来就像死死钉在中间（这就是 v1.0.0 的问题）。
 */

const ACTIONS = [
  { id: 'copy', label: '复制', icon: 'ContentCopy', hint: '点了就进剪贴板' },
  { id: 'insert', label: '插入', icon: 'ContentPaste', hint: '暂存，聚焦输入框时填入' },
  { id: 'send', label: '发送', icon: 'Send', hint: '直接发到当前对话' },
];

/**
 * 呈现方式（v1.1.0 起弃用系统悬浮窗）：
 *  - page       ：侧边栏/工具箱打开的管理页面
 *  - composer   ：聊天输入框上方内嵌气泡条（不用权限、不用开页面）
 * 两者可同时开启。
 */
const MODES = [
  { id: 'page', label: '仅页面', icon: 'ViewList' },
  { id: 'composer', label: '仅聊天内嵌', icon: 'ChatBubble' },
  { id: 'both', label: '页面 + 内嵌', icon: 'ViewModule' },
];

/** 旧版本（v1.0.x）的悬浮窗模式 → 新呈现方式，做一次无损迁移。 */
const LEGACY_MODE_MAP = { floating: 'composer', both: 'both', page: 'page' };

/** 内置片段：可编辑、可删除，删光也不会自动复活（除非重置）。 */
function builtinSnippets() {
  return [
    {
      id: 'builtin-handoff',
      title: '交接文档',
      content: '# 交接文档\n\n## 目标\n\n## 已完成\n\n## 未完成 / 阻塞\n\n## 关键文件与路径\n\n## 下一步建议\n',
      category: '模板',
      icon: 'Description',
      action: 'copy',
      pinned: true,
    },
    {
      id: 'builtin-debug',
      title: '长排查指令',
      content: '按这个顺序排查，不要跳步：\n1. 复现：给出最小复现路径，写清环境与版本。\n2. 证据：贴真实报错日志与相关代码行，不要靠猜。\n3. 定位：逐个排除假设，说明每一步为什么排除。\n4. 修复：给最小改动方案，并说明影响面。\n5. 验证：写清验证步骤与预期现象。\n不要中途问我「要不要继续」，一路做完再汇报。',
      category: '排查',
      icon: 'Build',
      action: 'copy',
      pinned: true,
    },
    {
      id: 'builtin-persona',
      title: '角色卡规矩',
      content: '保持角色设定，不跳出、不解释自己是 AI。回答直接给内容，不要输出思考过程或工具调用细节，语气按角色卡执行。',
      category: '角色',
      icon: 'Person',
      action: 'send',
      pinned: true,
    },
    {
      id: 'builtin-continue',
      title: '继续上一轮',
      content: '继续上一轮没做完的部分，接着往下做，不用重新解释方案。',
      category: '常用',
      icon: 'PlayArrow',
      action: 'insert',
      pinned: false,
    },
    {
      id: 'builtin-summary',
      title: '三句话总结',
      content: '用三句话总结上面的内容：结论、依据、下一步。不要额外铺陈。',
      category: '常用',
      icon: 'Summarize',
      action: 'copy',
      pinned: false,
    },
  ];
}

function defaultConfig() {
  return {
    mode: 'page',
    collapsed: false,
    window: { x: 24, y: 260 },
    keepPinnedFirst: true,
    composerBar: true,
    composerLimit: 8,
  };
}

function str(value) {
  return value === null || value === undefined ? '' : String(value);
}

function defaultData() {
  return { version: 1, snippets: builtinSnippets(), config: defaultConfig() };
}

function makeId() {
  return 's-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e4).toString(36);
}

function normalizeSnippet(raw) {
  const item = raw && typeof raw === 'object' ? raw : {};
  const action = ACTIONS.some(a => a.id === item.action) ? item.action : 'copy';
  return {
    id: str(item.id).trim() || makeId(),
    title: str(item.title).trim() || '未命名片段',
    content: str(item.content),
    category: str(item.category).trim(),
    icon: str(item.icon).trim() || 'ChatBubble',
    action: action,
    pinned: item.pinned === true,
  };
}

function normalizeData(raw) {
  const base = defaultData();
  const src = raw && typeof raw === 'object' ? raw : {};
  const snippets = Array.isArray(src.snippets) ? src.snippets.map(normalizeSnippet) : base.snippets;
  const config = src.config && typeof src.config === 'object' ? src.config : {};
  const rawMode = str(config.mode);
  const migrated = LEGACY_MODE_MAP[rawMode] || (MODES.some(m => m.id === rawMode) ? rawMode : 'page');

  // 会话内嵌气泡条的开关由 mode 驱动：
  //   composer / both → 开；page → 关。
  // 旧存档里可能没有 mode（只有 composerBar），这时沿用 composerBar。
  let composerOn;
  if (MODES.some(m => m.id === rawMode) || LEGACY_MODE_MAP[rawMode]) {
    composerOn = migrated === 'composer' || migrated === 'both';
  } else {
    composerOn = config.composerBar !== false;
  }

  return {
    version: 1,
    snippets: snippets,
    config: {
      mode: migrated,
      // 悬浮窗已弃用（v1.1.0）：不再保存窗口几何，仅保留字段占位以兼容旧存档读取
      collapsed: false,
      window: { x: 24, y: 260 },
      keepPinnedFirst: config.keepPinnedFirst !== false,
      composerBar: composerOn,
      composerLimit: Number.isFinite(Number(config.composerLimit)) ? Number(config.composerLimit) : 8,
    },
  };
}

// ---------------------------------------------------------------- 存档

let cachedDir = '';

function spaceDir() {
  try {
    const value = ToolPkg.getSpaceDataDir();
    if (typeof value === 'string' && value.trim()) return value.replace(/[\\/]+$/, '');
  } catch (ignored) { /* 继续回落 */ }
  try {
    const value = ToolPkg.getLocalDataDir();
    if (typeof value === 'string' && value.trim()) return value.replace(/[\\/]+$/, '');
  } catch (ignored) { /* 继续回落 */ }
  return '';
}

async function resolveDir() {
  if (cachedDir) return cachedDir;
  const base = spaceDir();
  if (!base) throw new Error('拿不到插件数据目录');
  const dir = base + '/' + DIR_NAME;
  try {
    await Tools.Files.mkdir(dir, true);
  } catch (ignored) { /* 已存在 */ }
  cachedDir = dir;
  return dir;
}

/** Files.read 在不同版本返回字符串或 FileContentData，这里全部兜住。 */
async function readText(path) {
  const raw = await Tools.Files.read(path);
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'string') return raw;
  if (typeof raw.content === 'string') return raw.content;
  if (typeof raw.text === 'string') return raw.text;
  const text = String(raw);
  const firstBreak = text.indexOf('\n');
  if (firstBreak > 0 && text.indexOf('{') > firstBreak) return text.slice(firstBreak + 1);
  return text;
}

async function loadData() {
  try {
    const dir = await resolveDir();
    const text = str(await readText(dir + '/' + DATA_FILE_NAME)).trim();
    if (!text) return defaultData();
    return normalizeData(JSON.parse(text));
  } catch (ignored) {
    return defaultData();
  }
}

async function saveData(data) {
  const dir = await resolveDir();
  const payload = normalizeData(data);
  await Tools.Files.write(dir + '/' + DATA_FILE_NAME, JSON.stringify(payload, null, 2));
  return payload;
}

// ---------------------------------------------------------------- 片段操作

function sortSnippets(list, keepPinnedFirst) {
  if (keepPinnedFirst === false) return list.slice();
  const pinned = list.filter(item => item.pinned);
  const rest = list.filter(item => !item.pinned);
  return pinned.concat(rest);
}

function matchSnippet(item, query) {
  const key = str(query).trim().toLowerCase();
  if (!key) return true;
  return (item.title + ' ' + item.category + ' ' + item.content).toLowerCase().indexOf(key) >= 0;
}

function filterSnippets(data, query, category, config) {
  const list = (data && data.snippets) || [];
  const filtered = list.filter(item => {
    if (category && category !== '全部' && item.category !== category) return false;
    return matchSnippet(item, query);
  });
  return sortSnippets(filtered, config ? config.keepPinnedFirst : true);
}

function categoriesOf(data) {
  const seen = [];
  ((data && data.snippets) || []).forEach(item => {
    const name = item.category;
    if (name && seen.indexOf(name) < 0) seen.push(name);
  });
  return seen;
}

function upsertSnippet(data, snippet) {
  const next = normalizeData(data);
  const incoming = normalizeSnippet(snippet);
  const index = next.snippets.findIndex(item => item.id === incoming.id);
  if (index >= 0) next.snippets[index] = incoming;
  else next.snippets.push(incoming);
  return next;
}

function removeSnippet(data, id) {
  const next = normalizeData(data);
  next.snippets = next.snippets.filter(item => item.id !== id);
  return next;
}

function moveSnippet(data, id, direction) {
  const next = normalizeData(data);
  const index = next.snippets.findIndex(item => item.id === id);
  if (index < 0) return next;
  const target = index + (direction === 'up' ? -1 : 1);
  if (target < 0 || target >= next.snippets.length) return next;
  const list = next.snippets.slice();
  const moved = list.splice(index, 1)[0];
  list.splice(target, 0, moved);
  next.snippets = list;
  return next;
}

function setPinned(data, id, pinned) {
  const next = normalizeData(data);
  next.snippets = next.snippets.map(item => (item.id === id ? Object.assign({}, item, { pinned: pinned }) : item));
  return next;
}

function updateConfig(data, patch) {
  const next = normalizeData(data);
  next.config = Object.assign({}, next.config, patch || {});
  return normalizeData(next);
}

function emptySnippet() {
  return { id: makeId(), title: '', content: '', category: '', icon: 'ChatBubble', action: 'copy', pinned: false };
}

// ---------------------------------------------------------------- 导入导出

function exportPayload(data) {
  const next = normalizeData(data);
  return JSON.stringify(
    {
      format: 'prompt-bubbles',
      version: 1,
      exportedAt: new Date().toISOString(),
      snippets: next.snippets,
    },
    null,
    2
  );
}

/** 导入：接受本插件导出格式，也接受裸数组或 {snippets:[...]}。 */
function importPayload(data, text, mode) {
  let parsed;
  try {
    parsed = JSON.parse(str(text));
  } catch (cause) {
    throw new Error('不是合法 JSON');
  }
  let incoming = [];
  if (Array.isArray(parsed)) incoming = parsed;
  else if (parsed && Array.isArray(parsed.snippets)) incoming = parsed.snippets;
  else if (parsed && Array.isArray(parsed.items)) incoming = parsed.items;
  if (!incoming.length) throw new Error('没有可导入的片段');

  const next = normalizeData(data);
  if (mode === 'replace') {
    next.snippets = incoming.map(normalizeSnippet);
    return { data: next, count: next.snippets.length };
  }
  // 合并：同 id 覆盖，其余追加；标题重复则跳过，避免一堆同名气泡。
  const existing = next.snippets.slice();
  let added = 0;
  incoming.map(normalizeSnippet).forEach(item => {
    const byId = existing.findIndex(row => row.id === item.id);
    if (byId >= 0) {
      existing[byId] = item;
      return;
    }
    if (existing.some(row => row.title === item.title)) return;
    existing.push(item);
    added += 1;
  });
  next.snippets = existing;
  return { data: next, count: added };
}

// ---------------------------------------------------------------- 动作

async function currentChatId() {
  try {
    const list = await Tools.Chat.listAll();
    return str(list && list.currentChatId).trim();
  } catch (ignored) {
    return '';
  }
}

/**
 * 执行一个片段的动作。
 * 复制走系统剪贴板；插入交给 main 上下文的输入钩子暂存；发送 fire-and-forget 不阻塞界面。
 */
async function runAction(snippet, chatId) {
  const action = ACTIONS.some(a => a.id === (snippet && snippet.action)) ? snippet.action : 'copy';
  const text = str(snippet && snippet.content);
  const title = str(snippet && snippet.title);
  if (!text.trim()) return { ok: false, message: '片段内容是空的' };

  if (action === 'copy') {
    await Tools.System.setClipboardText(text);
    return { ok: true, message: '已复制：' + title };
  }

  if (action === 'insert') {
    try {
      await ToolPkg.ipc.call(IPC_PENDING, { text: text });
      return { ok: true, message: '已暂存，点一下输入框就会填入' };
    } catch (cause) {
      await Tools.System.setClipboardText(text);
      return { ok: true, message: '插入通道不可用，已复制到剪贴板' };
    }
  }

  if (action === 'send') {
    const target = str(chatId).trim() || (await currentChatId());
    if (!target) return { ok: false, message: '没有当前对话，无法直接发送' };
    const request = {
      kind: 'submit',
      chatId: target,
      runtime: 'main',
      input: { text: text, attachments: [], replyToMessageTimestamp: null },
      turn: { kind: 'execute' },
      notifyReply: false,
    };
    // sendMessage 会等到真实回执才 resolve，这里不阻塞界面。
    Promise.resolve()
      .then(() => Tools.Chat.sendMessage(request))
      .catch(cause => {
        try { console.warn('prompt_bubbles send failed', cause); } catch (ignored) { /* 忽略 */ }
      });
    return { ok: true, message: '已发送：' + title };
  }

  return { ok: false, message: '未知动作' };
}

// ---------------------------------------------------------------- 呈现方式

/** 是否要在聊天输入框上方内嵌气泡条。 */
function wantsComposer(config) {
  const mode = (config && config.mode) || 'page';
  return mode === 'composer' || mode === 'both';
}

/** 是否用页面形态。 */
function wantsPage(config) {
  const mode = (config && config.mode) || 'page';
  return mode === 'page' || mode === 'both';
}

exports.ACTIONS = ACTIONS;
exports.MODES = MODES;
exports.LEGACY_MODE_MAP = LEGACY_MODE_MAP;
exports.wantsComposer = wantsComposer;
exports.wantsPage = wantsPage;
exports.IPC_PENDING = IPC_PENDING;

exports.builtinSnippets = builtinSnippets;
exports.defaultData = defaultData;
exports.defaultConfig = defaultConfig;
exports.loadData = loadData;
exports.saveData = saveData;
exports.normalizeData = normalizeData;
exports.normalizeSnippet = normalizeSnippet;
exports.emptySnippet = emptySnippet;
exports.makeId = makeId;
exports.sortSnippets = sortSnippets;
exports.filterSnippets = filterSnippets;
exports.categoriesOf = categoriesOf;
exports.upsertSnippet = upsertSnippet;
exports.removeSnippet = removeSnippet;
exports.moveSnippet = moveSnippet;
exports.setPinned = setPinned;
exports.updateConfig = updateConfig;
exports.exportPayload = exportPayload;
exports.importPayload = importPayload;
exports.runAction = runAction;
exports.currentChatId = currentChatId;
exports.readText = readText;
exports.resolveDir = resolveDir;