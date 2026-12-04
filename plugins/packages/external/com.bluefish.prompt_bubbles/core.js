"use strict";
/**
 * 提示词气泡 · 数据模型与纯函数。
 *
 * 这里刻意不碰任何宿主 API，方便 tests/ 里直接 import 做单元测试。
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.LEGACY_MODE_MAP = exports.MODES = exports.ACTIONS = void 0;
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
exports.updateConfig = updateConfig;
exports.exportPayload = exportPayload;
exports.importPayload = importPayload;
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
/** v1.0.x 的悬浮窗模式到新呈现方式的迁移表。 */
exports.LEGACY_MODE_MAP = {
    floating: 'composer',
    both: 'both',
    page: 'page',
};
/** 默认配置。 */
function defaultConfig() {
    return { mode: 'page', keepPinnedFirst: true, composerLimit: 8, showToast: true, aiEnabled: true, aiContextLimit: 10 };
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
/** 安全转字符串。 */
function str(value) {
    return value === null || value === undefined ? '' : String(value);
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
    return {
        version: 1,
        snippets,
        config: {
            mode: migrated,
            keepPinnedFirst: rawConfig.keepPinnedFirst !== false,
            composerLimit: Number.isFinite(Number(rawConfig.composerLimit)) ? Number(rawConfig.composerLimit) : 8,
            showToast: rawConfig.showToast !== false,
            aiEnabled: rawConfig.aiEnabled !== false,
            aiContextLimit: Number.isFinite(Number(rawConfig.aiContextLimit))
                ? Math.min(30, Math.max(3, Number(rawConfig.aiContextLimit)))
                : 10,
        },
    };
}
/** 创建空存档。 */
function defaultData() {
    return { version: 1, snippets: builtinSnippets(), config: defaultConfig() };
}
/** 创建空片段。 */
function emptySnippet() {
    return { id: makeId(), title: '', content: '', category: '', icon: 'ChatBubble', action: 'copy', pinned: false };
}
/**
 * 排序：置顶优先（可选）。
 * @param list 片段列表
 * @param keepPinnedFirst 是否置顶优先
 */
function sortSnippets(list, keepPinnedFirst = true) {
    if (!keepPinnedFirst)
        return list.slice();
    const pinned = list.filter(item => item.pinned);
    const rest = list.filter(item => !item.pinned);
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
    return sortSnippets(filtered, config.keepPinnedFirst);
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
 * @param data 存档
 * @param id 片段 id
 * @param direction 方向
 */
function moveSnippet(data, id, direction) {
    const next = normalizeData(data);
    const index = next.snippets.findIndex(item => item.id === id);
    if (index < 0)
        return next;
    const target = index + (direction === 'up' ? -1 : 1);
    if (target < 0 || target >= next.snippets.length)
        return next;
    const list = next.snippets.slice();
    const moved = list.splice(index, 1)[0];
    list.splice(target, 0, moved);
    next.snippets = list;
    return next;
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
 * 更新配置（自动处理 mode → composerBar 的联动）。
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
 * @returns 新存档与导入条数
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
        return { data: next, count: next.snippets.length };
    }
    const existing = next.snippets.slice();
    let added = 0;
    incoming.map(normalizeSnippet).forEach(item => {
        const byId = existing.findIndex(row => row.id === item.id);
        if (byId >= 0) {
            existing[byId] = item;
            return;
        }
        if (existing.some(row => row.title === item.title))
            return;
        existing.push(item);
        added += 1;
    });
    next.snippets = existing;
    return { data: next, count: added };
}
