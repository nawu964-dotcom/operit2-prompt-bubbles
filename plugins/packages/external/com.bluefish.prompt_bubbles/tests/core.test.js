/**
 * core.ts 单元测试：纯函数，不依赖宿主 API。
 * 运行：node --test tests/core.test.js
 */
const test = require('node:test');
const assert = require('node:assert');
const core = require('../dist-test/core.js');

test('内置片段与默认配置可用', () => {
  const data = core.defaultData();
  assert.ok(data.snippets.length >= 5, '内置片段应至少 5 条');
  assert.strictEqual(data.config.mode, 'page');
  assert.strictEqual(data.config.keepPinnedFirst, true);
  assert.ok(data.snippets.every(s => s.title && s.id));
});

test('置顶优先排序把 pinned 排到最前', () => {
  const list = [
    { id: 'a', title: 'A', content: '', category: '', icon: 'ChatBubble', action: 'copy', pinned: false },
    { id: 'b', title: 'B', content: '', category: '', icon: 'ChatBubble', action: 'copy', pinned: true },
    { id: 'c', title: 'C', content: '', category: '', icon: 'ChatBubble', action: 'copy', pinned: false },
  ];
  const sorted = core.sortSnippets(list, true);
  assert.strictEqual(sorted[0].id, 'b');
  assert.strictEqual(core.sortSnippets(list, false)[0].id, 'a', '关掉置顶优先应保持原序');
});

test('搜索过滤命中标题 / 分类 / 内容', () => {
  const data = core.defaultData();
  assert.strictEqual(core.filterSnippets(data, '排查', '全部', data.config).length, 1);
  assert.strictEqual(core.filterSnippets(data, '模板', '全部', data.config).length, 1);
  assert.strictEqual(core.filterSnippets(data, 'zzz-不存在', '全部', data.config).length, 0);
});

test('导出 / 导入往返，以及重复导入去重', () => {
  const data = core.defaultData();
  const json = core.exportPayload(data);
  const parsed = JSON.parse(json);
  assert.strictEqual(parsed.format, 'prompt-bubbles');
  assert.strictEqual(parsed.snippets.length, data.snippets.length);

  const into = core.importPayload({ version: 1, snippets: [], config: core.defaultConfig() }, json, 'merge');
  assert.strictEqual(into.count, data.snippets.length);

  const again = core.importPayload(data, json, 'merge');
  assert.strictEqual(again.count, 0, '同内容再导入应为 0 条新增');
});

test('非法 JSON 抛错', () => {
  assert.throws(() => core.importPayload(core.defaultData(), 'not json', 'merge'), /不是合法 JSON/);
  assert.throws(() => core.importPayload(core.defaultData(), '[]', 'merge'), /没有可导入的片段/);
});

test('旧版本 floating 模式迁移为 composer', () => {
  const migrated = core.normalizeData({ config: { mode: 'floating' } });
  assert.strictEqual(migrated.config.mode, 'composer');
  assert.strictEqual(core.wantsComposer(migrated.config), true);
  assert.strictEqual(core.wantsPage(migrated.config), false);
});

test('呈现方式决定页面 / 内嵌的显隐', () => {
  const page = core.updateConfig(core.defaultData(), { mode: 'page' });
  assert.strictEqual(core.wantsPage(page.config), true);
  assert.strictEqual(core.wantsComposer(page.config), false);

  const composer = core.updateConfig(core.defaultData(), { mode: 'composer' });
  assert.strictEqual(core.wantsPage(composer.config), false);
  assert.strictEqual(core.wantsComposer(composer.config), true);

  const both = core.updateConfig(core.defaultData(), { mode: 'both' });
  assert.strictEqual(core.wantsPage(both.config), true);
  assert.strictEqual(core.wantsComposer(both.config), true);
});

test('增删改与移动片段', () => {
  let data = core.defaultData();
  const firstId = data.snippets[0].id;
  const secondId = data.snippets[1].id;

  data = core.moveSnippet(data, secondId, 'up');
  assert.strictEqual(data.snippets[0].id, secondId, '上移应生效');

  data = core.setPinned(data, firstId, true);
  assert.strictEqual(data.snippets.filter(s => s.id === firstId)[0].pinned, true);

  data = core.removeSnippet(data, firstId);
  assert.strictEqual(data.snippets.filter(s => s.id === firstId).length, 0);

  data = core.upsertSnippet(data, { id: 'custom-1', title: '自定义', content: 'hi' });
  assert.strictEqual(data.snippets.filter(s => s.id === 'custom-1').length, 1);

  data = core.upsertSnippet(data, { id: 'custom-1', title: '改过名', content: 'hi2' });
  assert.strictEqual(data.snippets.filter(s => s.id === 'custom-1').length, 1, '同 id 应覆盖而不是新增');
  assert.strictEqual(data.snippets.filter(s => s.id === 'custom-1')[0].title, '改过名');
});

test('分类收集去重且保序', () => {
  const data = core.defaultData();
  const cats = core.categoriesOf(data);
  assert.ok(cats.length > 0);
  assert.strictEqual(new Set(cats).size, cats.length, '分类不应重复');
});