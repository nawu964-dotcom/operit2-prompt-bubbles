"use strict";
/**
 * 提示词气泡 · 数据模型与纯函数。
 *
 * 这里刻意不碰任何宿主 API，方便 tests/ 里直接 import 做单元测试。
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.LEGACY_MODE_MAP = exports.ICON_CHOICES = exports.COMPOSER_LIMITS = exports.MODES = exports.ACTIONS = void 0;
exports.defaultConfig = defaultConfig;
exports.builtinSnippets = builtinSnippets;
exports.makeId = makeId;
exports.wantsComposer = wantsComposer;
exports.wantsPage = wantsPage;
exports.normalizeSnippet = normalizeSnippet;
exports.normalizeData = normalizeData;
exports.defaultData = defaultData;
exports.emptySnippet = emptySnippet;
exports.sortSnippets = sortSnippets;
exports.matchSnippet = matchSnippet;
exports.filterSnippets = filterSnippets;
exports.categoriesOf = categoriesOf;
exports.upsertSnippet = upsertSnippet;
exports.removeSnippet = removeSnippet;
exports.moveSnippet = moveSnippet;
exports.setPinned = setPinned;
exports.markUsed = markUsed;
exports.updateConfig = updateConfig;
exports.exportPayload = exportPayload;
exports.importPayload = importPayload;
exports.extractPlaceholders = extractPlaceholders;
exports.builtinPlaceholder = builtinPlaceholder;
exports.applyPlaceholders = applyPlaceholders;
exports.joinSnippets = joinSnippets;
/** 可选动作，顺序即界面展示顺序。 */
exports.ACTIONS = [
    { id: 'copy', label: '复制', icon: 'ContentCopy' },
    { id: 'insert', label: '插入', icon: 'ContentPaste' },
    { id: 'send', label: '发送', icon: 'Send' },
];
/** 可选呈现方式。 */
exports.MODES = [
    { id: 'page', label: '仅页面', icon: 'ViewList' },
    { id: 'composer', label: '仅聊天内嵌', icon: 'ChatBubble' },
    { id: 'both', label: '页面 + 内嵌', icon: 'ViewModule' },
];
/** 气泡条可选的显示条数档位。 */
exports.COMPOSER_LIMITS = [5, 8, 12];
/** 图标选项：Material PascalCase 名 + 界面显示的中文名。 */
exports.ICON_CHOICES = [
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
];
/** v1.0.x 的悬浮窗模式到新呈现方式的迁移表。 */
exports.LEGACY_MODE_MAP = {
    floating: 'composer',
    both: 'both',
    page: 'page',
};
/** 默认配置。 */
function defaultConfig() {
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
            usedCount: 0,
            lastUsedAt: 0,
        },
        {
            id: 'builtin-debug',
            title: '长排查指令',
            content: '按这个顺序排查，不要跳步：\n1. 复现：给出最小复现路径，写清环境与版本。\n' +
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
            content: '保持角色设定，不跳出、不解释自己是 AI。回答直接给内容，不要输出思考过程或工具调用细节，语气按角色卡执行。',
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
function str(value) {
    return value === null || value === undefined ? '' : String(value);
}
/** 安全转非负整数（用于 usedCount / lastUsedAt）。 */
function num(value, fallback = 0) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0)
        return fallback;
    return Math.floor(parsed);
}
/** 生成片段 id。 */
function makeId() {
    return 's-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e4).toString(36);
}
/**
 * 判断是否要显示聊天输入框上方的气泡条。
 * @param config 配置
 */
function wantsComposer(config) {
    return config.mode === 'composer' || config.mode === 'both';
}
/**
 * 判断是否启用页面入口。
 * @param config 配置
 */
function wantsPage(config) {
    return config.mode === 'page' || config.mode === 'both';
}
/**
 * 归一化单个片段，容忍残缺输入。
 * @param raw 原始对象
 */
function normalizeSnippet(raw) {
    const item = (raw && typeof raw === 'object' ? raw : {});
    const action = exports.ACTIONS.some(a => a.id === item.action) ? item.action : 'copy';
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
function normalizeData(raw) {
    const src = (raw && typeof raw === 'object' ? raw : {});
    const rawSnippets = src.snippets;
    const snippets = Array.isArray(rawSnippets) ? rawSnippets.map(normalizeSnippet) : builtinSnippets();
    const rawConfig = (src.config && typeof src.config === 'object' ? src.config : {});
    const rawMode = str(rawConfig.mode);
    const known = exports.MODES.some(m => m.id === rawMode);
    const migrated = known ? rawMode : exports.LEGACY_MODE_MAP[rawMode] ?? 'page';
    const rawSort = str(rawConfig.sortMode);
    const sortMode = rawSort === 'recent' ? 'recent' : 'manual';
    const rawLen = str(rawConfig.aiLength);
    const aiLength = rawLen === 'short' || rawLen === 'detail' ? rawLen : 'normal';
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
function defaultData() {
    return { version: 1, snippets: builtinSnippets(), config: defaultConfig(), rev: 0 };
}
/** 创建空片段。 */
function emptySnippet() {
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
function sortSnippets(list, keepPinnedFirst = true, sortMode = 'manual') {
    const recent = sortMode === 'recent';
    const byRecent = (a, b) => {
        if (b.lastUsedAt !== a.lastUsedAt)
            return b.lastUsedAt - a.lastUsedAt;
        if (b.usedCount !== a.usedCount)
            return b.usedCount - a.usedCount;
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
function matchSnippet(item, query) {
    const key = str(query).trim().toLowerCase();
    if (!key)
        return true;
    return (item.title + ' ' + item.category + ' ' + item.content).toLowerCase().indexOf(key) >= 0;
}
/**
 * 过滤 + 排序。
 * @param data 存档
 * @param query 搜索词
 * @param category 分类（'全部' 或空表示不限）
 * @param config 配置
 */
function filterSnippets(data, query, category, config) {
    const filtered = data.snippets.filter(item => {
        if (category && category !== '全部' && item.category !== category)
            return false;
        return matchSnippet(item, query);
    });
    return sortSnippets(filtered, config.keepPinnedFirst, config.sortMode);
}
/**
 * 收集现有分类（保持首次出现顺序，去重）。
 * @param data 存档
 */
function categoriesOf(data) {
    const seen = [];
    data.snippets.forEach(item => {
        if (item.category && seen.indexOf(item.category) < 0)
            seen.push(item.category);
    });
    return seen;
}
/**
 * 新增或更新片段（同 id 覆盖）。
 * @param data 存档
 * @param snippet 片段
 */
function upsertSnippet(data, snippet) {
    const next = normalizeData(data);
    const incoming = normalizeSnippet(snippet);
    const index = next.snippets.findIndex(item => item.id === incoming.id);
    if (index >= 0)
        next.snippets[index] = incoming;
    else
        next.snippets.push(incoming);
    return next;
}
/**
 * 删除片段。
 * @param data 存档
 * @param id 片段 id
 */
function removeSnippet(data, id) {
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
function moveSnippet(data, id, direction, keepPinnedFirst = true) {
    const next = normalizeData(data);
    const index = next.snippets.findIndex(item => item.id === id);
    if (index < 0)
        return { data: next, moved: false };
    const step = direction === 'up' ? -1 : 1;
    let target = index + step;
    if (target < 0 || target >= next.snippets.length)
        return { data: next, moved: false };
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
function setPinned(data, id, pinned) {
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
function markUsed(data, id, now = Date.now()) {
    const next = normalizeData(data);
    next.snippets = next.snippets.map(item => item.id === id ? { ...item, usedCount: item.usedCount + 1, lastUsedAt: now } : item);
    return next;
}
/**
 * 更新配置。
 * @param data 存档
 * @param patch 配置补丁
 */
function updateConfig(data, patch) {
    const next = normalizeData(data);
    next.config = { ...next.config, ...patch };
    return normalizeData(next);
}
/**
 * 导出为分享用 JSON。
 * @param data 存档
 */
function exportPayload(data) {
    return JSON.stringify({
        format: 'prompt-bubbles',
        version: 1,
        exportedAt: new Date().toISOString(),
        snippets: normalizeData(data).snippets,
    }, null, 2);
}
/**
 * 导入片段。
 * @param data 当前存档
 * @param text JSON 文本
 * @param mode replace 覆盖 / merge 合并
 * @returns 新存档与新增 / 覆盖 / 跳过条数
 */
function importPayload(data, text, mode) {
    let parsed;
    try {
        parsed = JSON.parse(str(text));
    }
    catch {
        throw new Error('不是合法 JSON');
    }
    const obj = (parsed && typeof parsed === 'object' ? parsed : {});
    let incoming = [];
    if (Array.isArray(parsed))
        incoming = parsed;
    else if (Array.isArray(obj.snippets))
        incoming = obj.snippets;
    else if (Array.isArray(obj.items))
        incoming = obj.items;
    if (!incoming.length)
        throw new Error('没有可导入的片段');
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
function extractPlaceholders(content) {
    const found = [];
    const text = str(content);
    PLACEHOLDER_RE.lastIndex = 0;
    let matched = PLACEHOLDER_RE.exec(text);
    while (matched) {
        const name = matched[1].trim();
        if (name && found.indexOf(name) < 0)
            found.push(name);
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
function builtinPlaceholder(name, now = new Date()) {
    const pad = (value) => (value < 10 ? '0' + value : String(value));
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
function applyPlaceholders(content, values, now = new Date()) {
    const text = str(content);
    const table = values || {};
    return text.replace(PLACEHOLDER_RE, (whole, rawName) => {
        const name = String(rawName || '').trim();
        if (!name)
            return whole;
        if (Object.prototype.hasOwnProperty.call(table, name)) {
            const given = str(table[name]);
            return given === '' ? whole : given;
        }
        const auto = builtinPlaceholder(name, now);
        return auto === null ? whole : auto;
    });
}
/** 把 2–3 条片段拼成一次插入的文本（按顺序用换行连接）。 */
function joinSnippets(list) {
    return list
        .map(item => str(item && item.content).trim())
        .filter(Boolean)
        .join('\n\n');
}
