/**
 * 提示词气泡 · 公开 API
 *
 * 供其他插件通过 manifest 的 `public_api` 引用。
 * 这里的每个导出都是稳定契约：改动需同步升 minor 版本。
 */
import {
  BubblesData,
  Snippet,
  PresentMode,
  ACTIONS,
  MODES,
  categoriesOf,
  filterSnippets,
  normalizeSnippet,
  wantsComposer,
  wantsPage,
  exportPayload,
  importPayload,
} from './core';
import { loadData, saveData } from './storage';
import { runAction, ActionResult } from './actions';

export type { BubblesData, Snippet, PresentMode, ActionResult };

/**
 * 读取当前全部片段。
 * @returns 片段数组（已归一化）
 */
export async function listSnippets(): Promise<Snippet[]> {
  const data = await loadData();
  return data.snippets;
}

/**
 * 按标题查一个片段（精确匹配，找不到返回 null）。
 * @param title 片段标题
 * @returns 片段或 null
 */
export async function findSnippetByTitle(title: string): Promise<Snippet | null> {
  const data = await loadData();
  const key = String(title || '').trim();
  if (!key) return null;
  return data.snippets.filter(item => item.title === key)[0] ?? null;
}

/**
 * 新增或更新一个片段。
 * @param snippet 片段（同 id 覆盖）
 * @returns 保存后的片段
 */
export async function upsertSnippet(snippet: Partial<Snippet>): Promise<Snippet> {
  const data = await loadData();
  const incoming = normalizeSnippet(snippet);
  const index = data.snippets.findIndex(item => item.id === incoming.id);
  if (index >= 0) data.snippets[index] = incoming;
  else data.snippets.push(incoming);
  await saveData(data);
  return incoming;
}

/**
 * 执行某个片段的动作（复制 / 插入 / 发送）。
 * @param title 片段标题
 * @returns 执行结果；找不到片段时 ok=false
 */
export async function runSnippetByTitle(title: string): Promise<ActionResult> {
  const snippet = await findSnippetByTitle(title);
  if (!snippet) return { ok: false, message: '找不到片段：' + title };
  return runAction(snippet);
}

/**
 * 读取当前呈现方式。
 * @returns page / composer / both
 */
export async function getPresentMode(): Promise<PresentMode> {
  const data = await loadData();
  return data.config.mode;
}

/**
 * 切换呈现方式。
 * @param mode 目标方式
 * @returns 切换后的方式
 */
export async function setPresentMode(mode: PresentMode): Promise<PresentMode> {
  const valid = MODES.some(item => item.id === mode);
  if (!valid) throw new Error('非法呈现方式：' + String(mode));
  const data = await loadData();
  data.config.mode = mode;
  const saved = await saveData(data);
  return saved.config.mode;
}

/**
 * 导出全部片段为可分享 JSON。
 * @returns JSON 文本
 */
export async function exportJson(): Promise<string> {
  return exportPayload(await loadData());
}

/**
 * 导入片段 JSON（合并模式）。
 * @param text JSON 文本
 * @returns 导入结果：新增 / 覆盖 / 跳过条数
 */
export async function importJson(text: string): Promise<{ added: number; updated: number; skipped: number }> {
  const result = importPayload(await loadData(), text, 'merge');
  await saveData(result.data);
  return { added: result.added, updated: result.updated, skipped: result.skipped };
}

/**
 * 查询某个片段集合的分类。
 * @returns 分类名数组
 */
export async function listCategories(): Promise<string[]> {
  return categoriesOf(await loadData());
}

/**
 * 搜索片段。
 * @param query 关键词
 * @returns 命中片段
 */
export async function searchSnippets(query: string): Promise<Snippet[]> {
  const data = await loadData();
  return filterSnippets(data, query, '全部', data.config);
}

/** 可选动作列表（只读）。 */
export const actionCatalog = ACTIONS;

/** 可选呈现方式列表（只读）。 */
export const modeCatalog = MODES;

/** 当前是否显示聊天内嵌气泡条。 */
export async function isComposerVisible(): Promise<boolean> {
  return wantsComposer((await loadData()).config);
}

/** 当前是否启用页面入口。 */
export async function isPageEnabled(): Promise<boolean> {
  return wantsPage((await loadData()).config);
}