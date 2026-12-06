"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.modeCatalog = exports.actionCatalog = void 0;
exports.listSnippets = listSnippets;
exports.findSnippetByTitle = findSnippetByTitle;
exports.upsertSnippet = upsertSnippet;
exports.runSnippetByTitle = runSnippetByTitle;
exports.getPresentMode = getPresentMode;
exports.setPresentMode = setPresentMode;
exports.exportJson = exportJson;
exports.importJson = importJson;
exports.listCategories = listCategories;
exports.searchSnippets = searchSnippets;
exports.isComposerVisible = isComposerVisible;
exports.isPageEnabled = isPageEnabled;
/**
 * 提示词气泡 · 公开 API
 *
 * 供其他插件通过 manifest 的 `public_api` 引用。
 * 这里的每个导出都是稳定契约：改动需同步升 minor 版本。
 */
const core_1 = require("./core");
const storage_1 = require("./storage");
const actions_1 = require("./actions");
/**
 * 读取当前全部片段。
 * @returns 片段数组（已归一化）
 */
async function listSnippets() {
    const data = await (0, storage_1.loadData)();
    return data.snippets;
}
/**
 * 按标题查一个片段（精确匹配，找不到返回 null）。
 * @param title 片段标题
 * @returns 片段或 null
 */
async function findSnippetByTitle(title) {
    const data = await (0, storage_1.loadData)();
    const key = String(title || '').trim();
    if (!key)
        return null;
    return data.snippets.filter(item => item.title === key)[0] ?? null;
}
/**
 * 新增或更新一个片段。
 * @param snippet 片段（同 id 覆盖）
 * @returns 保存后的片段
 */
async function upsertSnippet(snippet) {
    const data = await (0, storage_1.loadData)();
    const incoming = (0, core_1.normalizeSnippet)(snippet);
    const index = data.snippets.findIndex(item => item.id === incoming.id);
    if (index >= 0)
        data.snippets[index] = incoming;
    else
        data.snippets.push(incoming);
    await (0, storage_1.saveData)(data);
    return incoming;
}
/**
 * 执行某个片段的动作（复制 / 插入 / 发送）。
 * @param title 片段标题
 * @returns 执行结果；找不到片段时 ok=false
 */
async function runSnippetByTitle(title) {
    const snippet = await findSnippetByTitle(title);
    if (!snippet)
        return { ok: false, message: '找不到片段：' + title };
    return (0, actions_1.runAction)(snippet);
}
/**
 * 读取当前呈现方式。
 * @returns page / composer / both
 */
async function getPresentMode() {
    const data = await (0, storage_1.loadData)();
    return data.config.mode;
}
/**
 * 切换呈现方式。
 * @param mode 目标方式
 * @returns 切换后的方式
 */
async function setPresentMode(mode) {
    const valid = core_1.MODES.some(item => item.id === mode);
    if (!valid)
        throw new Error('非法呈现方式：' + String(mode));
    const data = await (0, storage_1.loadData)();
    data.config.mode = mode;
    const saved = await (0, storage_1.saveData)(data);
    return saved.config.mode;
}
/**
 * 导出全部片段为可分享 JSON。
 * @returns JSON 文本
 */
async function exportJson() {
    return (0, core_1.exportPayload)(await (0, storage_1.loadData)());
}
/**
 * 导入片段 JSON（合并模式）。
 * @param text JSON 文本
 * @returns 导入结果：新增 / 覆盖 / 跳过条数
 */
async function importJson(text) {
    const result = (0, core_1.importPayload)(await (0, storage_1.loadData)(), text, 'merge');
    await (0, storage_1.saveData)(result.data);
    return { added: result.added, updated: result.updated, skipped: result.skipped };
}
/**
 * 查询某个片段集合的分类。
 * @returns 分类名数组
 */
async function listCategories() {
    return (0, core_1.categoriesOf)(await (0, storage_1.loadData)());
}
/**
 * 搜索片段。
 * @param query 关键词
 * @returns 命中片段
 */
async function searchSnippets(query) {
    const data = await (0, storage_1.loadData)();
    return (0, core_1.filterSnippets)(data, query, '全部', data.config);
}
/** 可选动作列表（只读）。 */
exports.actionCatalog = core_1.ACTIONS;
/** 可选呈现方式列表（只读）。 */
exports.modeCatalog = core_1.MODES;
/** 当前是否显示聊天内嵌气泡条。 */
async function isComposerVisible() {
    return (0, core_1.wantsComposer)((await (0, storage_1.loadData)()).config);
}
/** 当前是否启用页面入口。 */
async function isPageEnabled() {
    return (0, core_1.wantsPage)((await (0, storage_1.loadData)()).config);
}
