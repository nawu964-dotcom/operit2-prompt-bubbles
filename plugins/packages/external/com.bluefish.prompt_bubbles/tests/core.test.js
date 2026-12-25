/**
 * core.ts 单元测试：纯函数，不依赖宿主 API。
 * 运行：node --test tests/core.test.js
 */
const test = require('node:test');
const assert = require('node:assert');
const core = require('../dist-test/core.js');
const ai = require('../dist-test/ai.js');

test('内置片段与默认配置可用', () => {
  const data = core.defaultData();
  assert.ok(data.snippets.length >= 5, '内置片段应至少 5 条');
  assert.strictEqual(data.config.mode, 'composer');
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
  assert.strictEqual(into.added, data.snippets.length);
  assert.strictEqual(into.updated, 0);
  assert.strictEqual(into.skipped, 0);

  const again = core.importPayload(data, json, 'merge');
  assert.strictEqual(again.added, 0, '同内容再导入应为 0 条新增');
  assert.strictEqual(again.updated, data.snippets.length, '同 id 应计入覆盖');
  assert.strictEqual(again.skipped, 0);
});

test('导入分别报出 新增 / 覆盖 / 跳过', () => {
  const base = {
    version: 1,
    rev: 0,
    snippets: [
      { id: 'a', title: '甲', content: 'old', category: '', icon: 'ChatBubble', action: 'copy', pinned: false },
      { id: 'b', title: '乙', content: 'keep', category: '', icon: 'ChatBubble', action: 'copy', pinned: false },
    ],
    config: core.defaultConfig(),
  };
  const incoming = JSON.stringify({
    snippets: [
      { id: 'a', title: '甲', content: 'new' },        // 同 id -> 覆盖
      { id: 'c', title: '乙', content: 'dup' },        // 同标题不同 id -> 跳过
      { id: 'd', title: '丙', content: 'fresh' },      // 全新 -> 新增
    ],
  });
  const result = core.importPayload(base, incoming, 'merge');
  assert.strictEqual(result.added, 1, '新增应为 1');
  assert.strictEqual(result.updated, 1, '覆盖应为 1');
  assert.strictEqual(result.skipped, 1, '跳过应为 1');
  assert.strictEqual(result.data.snippets.filter(s => s.id === 'a')[0].content, 'new', '同 id 应被覆盖');
  assert.strictEqual(result.data.snippets.filter(s => s.id === 'b').length, 1, '同标题不应新增');
  assert.strictEqual(result.data.snippets.length, 3);
});

test('replace 模式全量覆盖并计入新增', () => {
  const data = core.defaultData();
  const incoming = JSON.stringify({ snippets: [{ id: 'z', title: '唯一', content: 'x' }] });
  const result = core.importPayload(data, incoming, 'replace');
  assert.strictEqual(result.added, 1);
  assert.strictEqual(result.updated, 0);
  assert.strictEqual(result.skipped, 0);
  assert.strictEqual(result.data.snippets.length, 1);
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

  // 默认 keepPinnedFirst=true，只能同组内移动；内置前两条都是置顶，同组可换
  const up = core.moveSnippet(data, secondId, 'up', true);
  assert.strictEqual(up.moved, true, '同组内上移应生效');
  assert.strictEqual(up.data.snippets[0].id, secondId, '上移应生效');

  data = core.setPinned(up.data, firstId, true);
  assert.strictEqual(data.snippets.filter(s => s.id === firstId)[0].pinned, true);

  data = core.removeSnippet(data, firstId);
  assert.strictEqual(data.snippets.filter(s => s.id === firstId).length, 0);

  data = core.upsertSnippet(data, { id: 'custom-1', title: '自定义', content: 'hi' });
  assert.strictEqual(data.snippets.filter(s => s.id === 'custom-1').length, 1);

  data = core.upsertSnippet(data, { id: 'custom-1', title: '改过名', content: 'hi2' });
  assert.strictEqual(data.snippets.filter(s => s.id === 'custom-1').length, 1, '同 id 应覆盖而不是新增');
  assert.strictEqual(data.snippets.filter(s => s.id === 'custom-1')[0].title, '改过名');
});

test('置顶优先时跨组移动被拒绝并报 moved=false', () => {
  const data = {
    version: 1,
    rev: 0,
    snippets: [
      { id: 'p1', title: '置顶1', content: '', category: '', icon: 'ChatBubble', action: 'copy', pinned: true },
      { id: 'n1', title: '普通1', content: '', category: '', icon: 'ChatBubble', action: 'copy', pinned: false },
    ],
    config: core.defaultConfig(),
  };
  const cross = core.moveSnippet(data, 'n1', 'up', true);
  assert.strictEqual(cross.moved, false, '非置顶项不能越到置顶项之前');
  assert.strictEqual(cross.data.snippets[0].id, 'p1', '顺序不变');

  const free = core.moveSnippet(data, 'n1', 'up', false);
  assert.strictEqual(free.moved, true, '关掉置顶优先后允许跨组移动');
});

test('记录使用次数与时间', () => {
  let data = core.defaultData();
  const id = data.snippets[0].id;
  data = core.markUsed(data, id, 1000);
  assert.strictEqual(data.snippets.filter(s => s.id === id)[0].usedCount, 1);
  assert.strictEqual(data.snippets.filter(s => s.id === id)[0].lastUsedAt, 1000);
  data = core.markUsed(data, id, 2000);
  const row = data.snippets.filter(s => s.id === id)[0];
  assert.strictEqual(row.usedCount, 2);
  assert.strictEqual(row.lastUsedAt, 2000);
});

test('最近使用排序只在同组内生效', () => {
  const list = [
    { id: 'p1', title: 'P1', content: '', category: '', icon: 'ChatBubble', action: 'copy', pinned: true, usedCount: 1, lastUsedAt: 100 },
    { id: 'n1', title: 'N1', content: '', category: '', icon: 'ChatBubble', action: 'copy', pinned: false, usedCount: 5, lastUsedAt: 900 },
    { id: 'n2', title: 'N2', content: '', category: '', icon: 'ChatBubble', action: 'copy', pinned: false, usedCount: 2, lastUsedAt: 500 },
  ];
  const sorted = core.sortSnippets(list, true, 'recent');
  assert.strictEqual(sorted[0].id, 'p1', '置顶项仍在最前');
  assert.strictEqual(sorted[1].id, 'n1', '非置顶组内按最近使用倒序');
  assert.strictEqual(sorted[2].id, 'n2');
});

test('旧存档补 usedCount / lastUsedAt / rev 默认值', () => {
  const legacy = core.normalizeData({
    snippets: [{ id: 'old', title: '旧条', content: 'c', category: '', icon: 'ChatBubble', action: 'copy', pinned: false }],
    config: { mode: 'composer' },
  });
  assert.strictEqual(legacy.snippets[0].usedCount, 0);
  assert.strictEqual(legacy.snippets[0].lastUsedAt, 0);
  assert.strictEqual(legacy.rev, 0);
  assert.strictEqual(legacy.config.sortMode, 'manual', '旧存档默认手工顺序');
  // 不破坏既有数据
  assert.strictEqual(legacy.snippets[0].title, '旧条');
  assert.strictEqual(legacy.config.mode, 'composer');
});

test('占位符：提取去重、自动值、替换、留空保留', () => {
  assert.deepStrictEqual(core.extractPlaceholders('{{日期}} {{主题}} {{日期}}'), ['日期', '主题']);
  assert.deepStrictEqual(core.extractPlaceholders('没有占位符'), []);

  const now = new Date(2026, 0, 2, 3, 4);
  assert.strictEqual(core.builtinPlaceholder('日期', now), '2026-01-02');
  assert.strictEqual(core.builtinPlaceholder('时间', now), '03:04');

  const filled = core.applyPlaceholders('{{日期}} {{主题}} {{未知}}', { 主题: '测试' }, now);
  assert.strictEqual(filled, '2026-01-02 测试 {{未知}}', '内置自动填，未给值保留原样');

  const kept = core.applyPlaceholders('{{主题}}', { 主题: '' }, now);
  assert.strictEqual(kept, '{{主题}}', '留空则保留占位符');
});

test('组合插入按顺序用空行拼接', () => {
  const joined = core.joinSnippets([
    { content: '第一条' },
    { content: '  ' },
    { content: '第二条' },
  ]);
  assert.strictEqual(joined, '第一条\n\n第二条', '空内容应被跳过');
});

test('splitTitle 识别「**标题：** xxx」格式', () => {
  const parsed = ai.splitTitle('**标题：** 排查代码问题\n正文第一行\n正文第二行', '兜底');
  assert.strictEqual(parsed.title, '排查代码问题');
  assert.strictEqual(parsed.content, '正文第一行\n正文第二行');
});

test('splitTitle 识别「标题: xxx / 正文: ...」格式', () => {
  const parsed = ai.splitTitle('标题: 写交接文档\n正文: 先写目标，再写已完成。', '兜底');
  assert.strictEqual(parsed.title, '写交接文档');
  assert.ok(parsed.content.indexOf('先写目标') >= 0, '正文应保留');
});

test('splitTitle 无标题时用兜底', () => {
  const parsed = ai.splitTitle('直接就是正文，没有标题行', '我的需求');
  assert.strictEqual(parsed.title, '我的需求');
  assert.strictEqual(parsed.content, '直接就是正文，没有标题行');
});

test('分类收集去重且保序', () => {
  const data = core.defaultData();
  const cats = core.categoriesOf(data);
  assert.ok(cats.length > 0);
  assert.strictEqual(new Set(cats).size, cats.length, '分类不应重复');
});

test('图标选项带中文名且都是合法 Material 名', () => {
  assert.ok(core.ICON_CHOICES.length >= 12);
  assert.ok(core.ICON_CHOICES.every(c => c.icon && c.label), '每项都要有图标名与中文名');
  assert.ok(core.ICON_CHOICES.every(c => /^[A-Z][A-Za-z]+$/.test(c.icon)), '图标名必须是 PascalCase');
});

test('气泡条条数档位与默认值', () => {
  assert.deepStrictEqual(Array.from(core.COMPOSER_LIMITS), [5, 8, 12]);
  assert.strictEqual(core.defaultConfig().composerLimit, 8);
});
// ===== 1.3.1 新增测试 =====

test('1.3.1 CHAT 在候选功能位里且排在最前', () => {
  assert.ok(ai.AI_FUNCTION_TYPES.indexOf('CHAT') === 0, 'CHAT 应排第一');
  assert.ok(ai.AI_FUNCTION_TYPES.length >= 4);
});

test('1.3.1 looksTruncated 识别 length 与断句', () => {
  // finishReason=length 一律判截断
  assert.strictEqual(ai.looksTruncated('随便什么', 'length'), true);
  // 收尾标点齐全 → 完整
  assert.strictEqual(ai.looksTruncated('这是一句完整的话。', ''), false);
  assert.strictEqual(ai.looksTruncated('真的吗？', ''), false);
  assert.strictEqual(ai.looksTruncated('好！', ''), false);
  assert.strictEqual(ai.looksTruncated('结尾是代码块\n```', ''), false);
  // 停在半句 → 截断
  assert.strictEqual(ai.looksTruncated('第一行：角色：你是插件维护工程师，任务：', ''), true);
  assert.strictEqual(ai.looksTruncated('不要用 Markdown 标题符', ''), true);
  // 空文本不算截断
  assert.strictEqual(ai.looksTruncated('', ''), false);
});

test('1.3.1 buildSystemWrite 三档措辞不同且都要求骨架四行', () => {
  const short = ai.buildSystemWrite('short');
  const normal = ai.buildSystemWrite('normal');
  const detail = ai.buildSystemWrite('detail');
  assert.notStrictEqual(short, normal);
  assert.notStrictEqual(normal, detail);
  // 都要包含骨架四段
  for (const text of [short, normal, detail]) {
    assert.ok(text.indexOf('角色：') >= 0, '缺角色段');
    assert.ok(text.indexOf('任务：') >= 0, '缺任务段');
    assert.ok(text.indexOf('约束：') >= 0, '缺约束段');
    assert.ok(text.indexOf('输出：') >= 0, '缺输出段');
    assert.ok(text.indexOf('标题：') >= 0, '缺标题行');
  }
  assert.ok(short.indexOf('120') >= 0);
  assert.ok(normal.indexOf('300') >= 0);
  assert.ok(detail.indexOf('600') >= 0);
  // 未知档位回落 normal
  assert.strictEqual(ai.buildSystemWrite('bogus'), normal);
});

test('1.3.1 旧存档缺 aiLength 时补 normal', () => {
  const legacy = core.normalizeData({ snippets: [], config: { mode: 'page' } });
  assert.strictEqual(legacy.config.aiLength, 'normal');
});

test('1.3.1 aiLength 非法值回落 normal，合法值保留', () => {
  assert.strictEqual(core.normalizeData({ config: { aiLength: 'detail' } }).config.aiLength, 'detail');
  assert.strictEqual(core.normalizeData({ config: { aiLength: 'short' } }).config.aiLength, 'short');
  assert.strictEqual(core.normalizeData({ config: { aiLength: 'huge' } }).config.aiLength, 'normal');
  assert.strictEqual(core.normalizeData({ config: { aiLength: 123 } }).config.aiLength, 'normal');
});

test('1.3.1 默认配置带 aiLength', () => {
  assert.strictEqual(core.defaultConfig().aiLength, 'normal');
});
test('1.3.1 isNetworkFailure 识别连接类错误', () => {
  assert.strictEqual(ai.isNetworkFailure('request failed: connection failed: error sending request'), true);
  assert.strictEqual(ai.isNetworkFailure('tcp connect error: Connection refused (os error 111)'), true);
  assert.strictEqual(ai.isNetworkFailure('模型响应超时（20 秒）'), true);
  assert.strictEqual(ai.isNetworkFailure('ECONNREFUSED'), true);
  // 内容层失败不算网络问题
  assert.strictEqual(ai.isNetworkFailure('模型返回为空'), false);
  assert.strictEqual(ai.isNetworkFailure('模型返回了工具调用，不是文本'), false);
  assert.strictEqual(ai.isNetworkFailure(''), false);
});
test('1.3.1 splitTitle 清洗 Markdown 符号', () => {
  const input = '## 扩写后的提示词\n\n**角色**\n你是一位资深软件工程师。\n\n**任务**\n请审查代码。';
  const out = ai.splitTitle(input, '兜底');
  assert.strictEqual(out.content.indexOf('##'), -1, '不应残留 ##');
  assert.strictEqual(out.content.indexOf('**'), -1, '不应残留 **');
  assert.ok(out.content.indexOf('资深软件工程师') >= 0, '正文内容应保留');
  assert.ok(out.content.indexOf('请审查代码') >= 0, '正文内容应保留');
  // 标题行带 ## 也要正确识别
  const out2 = ai.splitTitle('## 标题：代码审查\n角色：你是工程师', '兜底');
  assert.strictEqual(out2.title, '代码审查');
  assert.ok(out2.content.indexOf('角色：') === 0);
});
// ===== v1.4.0 新增测试 =====

test('1.4.0 旧存档补 history / holderValues / chains 默认值', () => {
  const legacy = core.normalizeData({ snippets: [{ id: 'a', title: 't', content: 'c' }], config: {} });
  assert.deepStrictEqual(legacy.snippets[0].history, []);
  assert.deepStrictEqual(legacy.snippets[0].holderValues, {});
  assert.deepStrictEqual(legacy.chains, []);
  assert.strictEqual(legacy.config.showCategoryDot, true);
});

test('1.4.0 历史版本推入与淘汰上限 5 条', () => {
  let data = core.defaultData();
  const id = data.snippets[0].id;
  data.snippets = [{ ...data.snippets[0], content: 'v1', history: [] }];
  for (let i = 2; i <= 9; i += 1) {
    const cur = data.snippets.find(s => s.id === id);
    data = core.upsertSnippet(data, { ...cur, content: 'v' + i });
  }
  const item = data.snippets.find(s => s.id === id);
  assert.strictEqual(item.history.length, 5, '历史应被截到 5 条');
  // 最新的一条应该是上一版内容 v8
  assert.strictEqual(item.history[0].content, 'v8');
  assert.ok(item.history[0].savedAt > 0);
});

test('1.4.0 内容没变时不推历史', () => {
  let data = core.defaultData();
  const id = data.snippets[0].id;
  data = core.upsertSnippet(data, { ...data.snippets[0], content: 'changed' });
  const lenAfterFirst = data.snippets.find(s => s.id === id).history.length;
  // 再存一次同样内容
  const cur = data.snippets.find(s => s.id === id);
  data = core.upsertSnippet(data, { ...cur });
  assert.strictEqual(data.snippets.find(s => s.id === id).history.length, lenAfterFirst);
});

test('1.4.0 restoreHistory 把历史填回并保留当前内容', () => {
  let data = core.defaultData();
  const id = data.snippets[0].id;
  data.snippets = [{ ...data.snippets[0], content: 'old', history: [] }];
  data = core.upsertSnippet(data, { ...data.snippets[0], content: 'new' });
  // 此时 history[0] 是 'old'
  const restored = core.restoreHistory(data, id, 0);
  const item = restored.snippets.find(s => s.id === id);
  assert.strictEqual(item.content, 'old');
  assert.strictEqual(item.history[0].content, 'new', '恢复时当前内容也应进历史');
});

test('1.4.0 占位符记忆：记住、预填、清空', () => {
  let data = core.defaultData();
  const id = data.snippets[0].id;
  data.snippets = [{ ...data.snippets[0], content: '主题：{{主题}} 语气：{{语气}}', holderValues: {} }];
  data = core.rememberHolderValues(data, id, { 主题: '测试', 语气: '正式' });
  const item = data.snippets.find(s => s.id === id);
  assert.strictEqual(item.holderValues['主题'], '测试');
  const prefill = core.holderPrefill(item);
  assert.strictEqual(prefill['主题'], '测试');
  assert.strictEqual(prefill['语气'], '正式');
  // 清空
  const cleared = core.clearHolderValues(data, id);
  assert.deepStrictEqual(cleared.snippets.find(s => s.id === id).holderValues, {});
});

test('1.4.0 holderPrefill 不返回内置占位符', () => {
  const item = {
    ...core.emptySnippet(),
    content: '{{日期}} {{主题}}',
    holderValues: { 日期: '不该预填', 主题: '该预填' },
  };
  const prefill = core.holderPrefill(item);
  assert.strictEqual(prefill['日期'], undefined, '内置占位符自动算，不该预填');
  assert.strictEqual(prefill['主题'], '该预填');
});

test('1.4.0 片段链跳过已删片段', () => {
  let data = core.defaultData();
  const a = data.snippets[0].id;
  const b = data.snippets[1].id;
  data = core.upsertChain(data, { id: 'c1', title: '链', stepIds: [a, 'deleted-id', b], icon: 'PlayArrow' });
  const info = core.chainSteps(data, 'c1');
  assert.strictEqual(info.steps.length, 2);
  assert.deepStrictEqual(info.missing, ['deleted-id']);
});

test('1.4.0 搜索：正文命中与拼音首字母命中', () => {
  const data = core.defaultData();
  // 标题命中
  const byTitle = core.searchSnippets(data.snippets, '交接', '全部');
  assert.ok(byTitle.items.length > 0);
  assert.strictEqual(byTitle.hits[byTitle.items[0].id], 'title');
  // 拼音首字母 jjwd → 交接文档
  const byPinyin = core.searchSnippets(data.snippets, 'jjwd', '全部');
  assert.ok(byPinyin.items.length > 0, '拼音应能命中交接文档');
  // 正文命中：内置片段正文里有「未完成」
  const byContent = core.searchSnippets(data.snippets, '未完成', '全部');
  assert.ok(byContent.items.length > 0);
  assert.strictEqual(byContent.hits[byContent.items[0].id], 'content');
});

test('1.4.0 contentExcerpt 取前后各 20 字', () => {
  const text = 'a'.repeat(50) + 'KEYWORD' + 'b'.repeat(50);
  const excerpt = core.contentExcerpt(text, 'KEYWORD');
  assert.ok(excerpt.indexOf('KEYWORD') >= 0);
  assert.ok(excerpt.length < text.length, '应是截取而不是全文');
  assert.ok(excerpt.indexOf('…') >= 0);
});

test('1.4.0 快照轮转顺序与上限', () => {
  // 空 → 只有 1
  assert.deepStrictEqual(core.rotateSnapshots([], 5), [1]);
  // 已有 1,2 → 变成 1,2,3
  assert.deepStrictEqual(core.rotateSnapshots([1, 2], 5), [1, 2, 3]);
  // 已满 1..5 → 仍 1..5，最旧的 5 被丢弃
  const full = core.rotateSnapshots([1, 2, 3, 4, 5], 5);
  assert.deepStrictEqual(full, [1, 2, 3, 4, 5]);
  assert.strictEqual(full.length, 5);
});

test('1.4.0 分类色点同名同色、不同名可不同', () => {
  assert.strictEqual(core.categoryColor('模板'), core.categoryColor('模板'));
  assert.ok(core.categoryColor('模板').startsWith('#'));
  // 空分类回落调色板首色
  assert.strictEqual(core.categoryColor(''), core.CATEGORY_COLORS[0]);
});

test('1.4.0 usageReport 三组建议', () => {
  const now = Date.now();
  const data = core.defaultData();
  data.snippets = [
    { ...core.emptySnippet(), id: 'n1', title: '没用过', usedCount: 0, lastUsedAt: 0 },
    { ...core.emptySnippet(), id: 's1', title: '很久没用', usedCount: 3, lastUsedAt: now - 40 * 24 * 3600 * 1000 },
    { ...core.emptySnippet(), id: 'f1', title: '高频', usedCount: 10, lastUsedAt: now },
  ];
  const report = core.usageReport(data, now);
  assert.strictEqual(report.neverUsed.length, 1);
  assert.strictEqual(report.neverUsed[0].id, 'n1');
  assert.strictEqual(report.stale.length, 1);
  assert.strictEqual(report.stale[0].id, 's1');
  // frequent 取 usedCount>=2 的前 5 条：s1(3) 与 f1(10) 都满足，按次数倒序
  assert.strictEqual(report.frequent.length, 2);
  assert.strictEqual(report.frequent[0].id, 'f1');
  assert.strictEqual(report.total, 3);
  assert.strictEqual(report.totalUses, 13);
});

test('1.4.0 exportMarkdown 按分类分组', () => {
  const data = core.defaultData();
  const md = core.exportMarkdown(data);
  assert.ok(md.indexOf('# 提示词气泡清单') === 0);
  assert.ok(md.indexOf('## 模板') >= 0, '应含分类标题');
  assert.ok(md.indexOf('```') >= 0, '正文应放在代码块里');
  assert.ok(md.indexOf('交接文档') >= 0);
});

test('1.4.0 findSnippetByTitle 精确匹配', () => {
  const data = core.defaultData();
  const found = core.findSnippetByTitle(data, '交接文档');
  assert.ok(found);
  assert.strictEqual(found.title, '交接文档');
  assert.strictEqual(core.findSnippetByTitle(data, '交接'), null, '必须是精确匹配');
  assert.strictEqual(core.findSnippetByTitle(data, ''), null);
});

test('1.4.0 normalizeChains 剔除残缺项', () => {
  const chains = core.normalizeChains([
    { id: 'a', title: '好链', stepIds: ['s1', '', 's2'] },
    null,
    { title: '' },
  ]);
  assert.strictEqual(chains.length, 2);
  assert.deepStrictEqual(chains[0].stepIds, ['s1', 's2']);
  assert.strictEqual(chains[1].title, '未命名链');
});


test('1.4.2 内置片段默认动作全为 copy', () => {
  const list = core.builtinSnippets();
  assert.ok(list.length >= 5);
  for (const item of list) {
    assert.strictEqual(item.action, 'copy', item.title + ' 的默认动作应为 copy');
  }
});

test('1.4.2 空片段默认动作为 copy', () => {
  assert.strictEqual(core.emptySnippet().action, 'copy');
});

test('1.4.2 旧存档非法 action 回落 copy', () => {
  const fixed = core.normalizeSnippet({ title: 'x', action: 'unknown-thing' });
  assert.strictEqual(fixed.action, 'copy');
  const kept = core.normalizeSnippet({ title: 'y', action: 'send' });
  assert.strictEqual(kept.action, 'send', '用户自己改过的合法动作要保留');
});

// ===== v1.5.0 新增测试 =====

test('1.5.0 core 层不含宿主取值：对话标题仍为 null，由界面层注入', () => {
  const now = new Date(2026, 0, 2, 3, 4);
  assert.strictEqual(core.builtinPlaceholder('对话标题', now), null, 'core 是纯函数，标题必须由 actions.ts 注入');
});

test('1.5.0 内置占位符日期与时间仍自动取值', () => {
  const now = new Date(2026, 0, 2, 3, 4);
  assert.strictEqual(core.builtinPlaceholder('日期', now), '2026-01-02');
  assert.strictEqual(core.builtinPlaceholder('时间', now), '03:04');
  assert.strictEqual(core.builtinPlaceholder('未知', now), null);
});

test('1.5.0 cloneSnippet 克隆字段正确且紧随原片段', () => {
  const data = {
    version: 1,
    rev: 3,
    snippets: [
      { id: 'a', title: '甲', content: 'c-a', category: '', icon: 'ChatBubble', action: 'copy', pinned: false },
      {
        id: 'b',
        title: '乙',
        content: '正文',
        category: '模板',
        icon: 'Star',
        action: 'send',
        pinned: true,
        usedCount: 5,
        lastUsedAt: 1234,
        history: [{ content: '旧正文', savedAt: 99 }],
        holderValues: { 主题: '测试' },
      },
      { id: 'c', title: '丙', content: 'c-c', category: '', icon: 'ChatBubble', action: 'copy', pinned: false },
    ],
    config: core.defaultConfig(),
  };
  const originIndex = data.snippets.findIndex(s => s.id === 'b');
  const next = core.cloneSnippet(data, 'b');
  assert.strictEqual(next.snippets.length, 4);

  const copy = next.snippets[originIndex + 1];
  assert.notStrictEqual(copy.id, 'b', '副本 id 必须不同');
  assert.ok(copy.id, '副本必须有 id');
  assert.strictEqual(copy.title, '乙（副本）');
  assert.strictEqual(copy.content, '正文');
  assert.strictEqual(copy.category, '模板');
  assert.strictEqual(copy.icon, 'Star');
  assert.strictEqual(copy.action, 'send');
  assert.strictEqual(copy.pinned, true);
  assert.strictEqual(copy.usedCount, 0, '副本不继承使用次数');
  assert.strictEqual(copy.lastUsedAt, 0, '副本不继承最近使用时间');
  assert.strictEqual(copy.history.length, 0, '副本不继承历史版本');
  assert.deepStrictEqual(copy.holderValues, {}, '副本不继承占位符记忆');
  assert.strictEqual(next.snippets.findIndex(s => s.id === 'b'), originIndex, '原片段下标不变');

  // 原片段字段未被改动
  const origin = next.snippets[originIndex];
  assert.strictEqual(origin.title, '乙');
  assert.strictEqual(origin.content, '正文');
  assert.strictEqual(origin.usedCount, 5);
  assert.strictEqual(origin.lastUsedAt, 1234);
  assert.strictEqual(origin.history.length, 1);
  assert.strictEqual(origin.holderValues['主题'], '测试');
  // 后面那条仍在副本之后
  assert.strictEqual(next.snippets[originIndex + 2].id, 'c');
});

test('1.5.0 cloneSnippet 克隆不存在的 id 不报错', () => {
  const data = core.defaultData();
  const before = data.snippets.length;
  let next = null;
  assert.doesNotThrow(() => {
    next = core.cloneSnippet(data, 'no-such-id');
  });
  assert.strictEqual(next.snippets.length, before, '不存在的 id 不应新增任何片段');
});

test('1.5.0 recentUsedIds 只取用过的并按最近倒序', () => {
  const make = (id, lastUsedAt) => ({ ...core.emptySnippet(), id, title: id, lastUsedAt });

  // 没用过的不计入
  const list = [make('never', 0), make('a', 100), make('b', 300), make('c', 200)];
  assert.deepStrictEqual(core.recentUsedIds(list, 3), ['b', 'c', 'a'], '应按 lastUsedAt 倒序');
  assert.deepStrictEqual(core.recentUsedIds(list, 1), ['b'], '超过 limit 只取 limit 个');
  assert.deepStrictEqual(core.recentUsedIds([make('x', 0)], 3), [], '全都没用过应为空数组');
  assert.deepStrictEqual(core.recentUsedIds([], 3), [], '空列表不报错');
  assert.deepStrictEqual(core.recentUsedIds(null, 3), [], '非数组不报错');

  // lastUsedAt 相同时按原顺序稳定
  const same = [make('p', 500), make('q', 500), make('r', 500)];
  assert.deepStrictEqual(core.recentUsedIds(same, 3), ['p', 'q', 'r'], '同时间戳应保持原顺序');
  assert.deepStrictEqual(core.recentUsedIds(same, 2), ['p', 'q']);
});

test('1.5.0 旧存档缺 recentDot 时补 true', () => {
  assert.strictEqual(core.normalizeData({ config: {} }).config.recentDot, true);
  assert.strictEqual(core.normalizeData({ config: { recentDot: false } }).config.recentDot, false);
  assert.strictEqual(core.defaultConfig().recentDot, true);
});

test('1.5.0 computeImportPreview 与 importPayload 规则一致', () => {
  const longOld = 'O'.repeat(120);
  const longNew = 'N'.repeat(120);
  const base = {
    version: 1,
    rev: 0,
    snippets: [
      { id: 'a', title: '甲', content: longOld, category: '', icon: 'ChatBubble', action: 'copy', pinned: false },
      { id: 'b', title: '乙', content: 'keep', category: '', icon: 'ChatBubble', action: 'copy', pinned: false },
    ],
    config: core.defaultConfig(),
  };
  const text = JSON.stringify({
    snippets: [
      { id: 'a', title: '甲', content: longNew },   // 同 id -> 覆盖
      { id: 'c', title: '乙', content: 'dup' },     // 同标题不同 id -> 跳过
      { id: 'd', title: '丙', content: 'fresh' },   // 全新 -> 新增
    ],
  });

  const preview = core.computeImportPreview(base, text, 'merge');
  assert.deepStrictEqual(preview.added, ['丙']);
  assert.deepStrictEqual(preview.skipped, ['乙']);
  assert.strictEqual(preview.updated.length, 1);
  assert.strictEqual(preview.updated[0].title, '甲');
  assert.strictEqual(preview.updated[0].before.length, 80, 'before 只截前 80 字');
  assert.strictEqual(preview.updated[0].after.length, 80, 'after 只截前 80 字');
  assert.strictEqual(preview.updated[0].before, longOld.slice(0, 80));
  assert.strictEqual(preview.updated[0].after, longNew.slice(0, 80));
  assert.strictEqual(preview.payload, undefined, '预览不含 payload 字段');

  // 与 importPayload 的 merge 结果三个数字分别相等
  const result = core.importPayload(base, text, 'merge');
  assert.strictEqual(preview.added.length, result.added);
  assert.strictEqual(preview.updated.length, result.updated);
  assert.strictEqual(preview.skipped.length, result.skipped);
  assert.strictEqual(result.added, 1);
  assert.strictEqual(result.updated, 1);
  assert.strictEqual(result.skipped, 1);

  // 错误路径
  assert.throws(() => core.computeImportPreview(base, 'not json'), (err) => {
    assert.strictEqual(err.message, '不是合法 JSON');
    return true;
  });
  assert.throws(() => core.computeImportPreview(base, '[]'), (err) => {
    assert.strictEqual(err.message, '没有可导入的片段');
    return true;
  });
  assert.throws(() => core.computeImportPreview(base, JSON.stringify({ snippets: [] })), (err) => {
    assert.strictEqual(err.message, '没有可导入的片段');
    return true;
  });

  // items 形态也要支持，且与 importPayload 一致
  const itemsText = JSON.stringify({ items: [{ id: 'd', title: '丙', content: 'fresh' }] });
  const itemsPreview = core.computeImportPreview(base, itemsText);
  const itemsResult = core.importPayload(base, itemsText, 'merge');
  assert.strictEqual(itemsPreview.added.length, itemsResult.added);
  assert.deepStrictEqual(itemsPreview.added, ['丙']);
});

test('1.5.0 estimateTokens 按公式粗估且单调不减', () => {
  assert.strictEqual(core.estimateTokens(''), 0);
  assert.strictEqual(core.estimateTokens('中文十个字啊啊啊啊啊'), 6, '10 个汉字应为 6');
  assert.strictEqual(core.estimateTokens('a b c d e '), 4, '10 个其他字符（含空格）应为 4');

  // 长度递增时估算值单调不减
  const sizes = [1, 2, 5, 10, 50, 200];
  let lastCjk = -1;
  let lastOther = -1;
  for (const n of sizes) {
    const cjkValue = core.estimateTokens('中'.repeat(n));
    const otherValue = core.estimateTokens('a'.repeat(n));
    assert.ok(cjkValue >= lastCjk, '中文 n=' + n + ' 应单调不减');
    assert.ok(otherValue >= lastOther, '英文 n=' + n + ' 应单调不减');
    lastCjk = cjkValue;
    lastOther = otherValue;
  }

  // 代理对（emoji）按码点算一个「其他字符」，不该被算成两个
  assert.strictEqual(core.estimateTokens('😀'), Math.round(1 * 0.35), '代理对按 1 个码点计');
  // 中英混排按公式加权
  assert.strictEqual(core.estimateTokens('中a'), Math.round(1 * 0.6 + 1 * 0.35));
  assert.strictEqual(core.estimateTokens(null), 0, '非字符串输入不报错');
});


test('v1.5.0 exportPayload 默认只导片段，不携带 history / holderValues / chains / config', () => {
  const data = core.defaultData();
  data.chains = [{ id: 'c', title: '链', stepIds: [], icon: 'PlayArrow' }];
  data.snippets = [
    {
      ...core.emptySnippet(),
      id: 'with-memory',
      title: '带记忆',
      content: '{{主题}}',
      history: [{ content: '旧正文', savedAt: 1 }],
      holderValues: { 主题: '测试' },
    },
  ];

  const payload = JSON.parse(core.exportPayload(data));
  assert.strictEqual(payload.format, 'prompt-bubbles');
  assert.strictEqual(payload.snippets.length, 1);
  assert.strictEqual('chains' in payload, false, '默认不导出 chains');
  assert.strictEqual('config' in payload, false, '默认不导出 config');
  const row = payload.snippets[0];
  assert.strictEqual('history' in row, false, '默认整键删掉 history，而不是置空');
  assert.strictEqual('holderValues' in row, false, '默认整键删掉 holderValues，而不是置空');
  assert.strictEqual(row.title, '带记忆');
  assert.strictEqual(row.content, '{{主题}}');
});

test('v1.5.0 exportPayload 显式选项才带上 chains / config / history / holderValues', () => {
  const data = core.defaultData();
  data.chains = [{ id: 'c', title: '链', stepIds: [], icon: 'PlayArrow' }];
  data.snippets = [
    {
      ...core.emptySnippet(),
      id: 'with-memory',
      title: '带记忆',
      content: '{{主题}}',
      history: [{ content: '旧正文', savedAt: 1 }],
      holderValues: { 主题: '测试' },
    },
  ];

  const chainsOnly = JSON.parse(core.exportPayload(data, { includeChainsConfig: true }));
  assert.ok(Array.isArray(chainsOnly.chains), 'includeChainsConfig 为 true 要带 chains');
  assert.ok(chainsOnly.config && chainsOnly.config.mode, 'includeChainsConfig 为 true 要带 config');
  assert.strictEqual('history' in chainsOnly.snippets[0], false, '没开 includeHistory 仍要删 history');
  assert.strictEqual('holderValues' in chainsOnly.snippets[0], false, '没开 includeHolderValues 仍要删 holderValues');

  const full = JSON.parse(
    core.exportPayload(data, { includeHistory: true, includeHolderValues: true, includeChainsConfig: true })
  );
  assert.strictEqual(full.snippets[0].history.length, 1, 'includeHistory 要保留历史');
  assert.strictEqual(full.snippets[0].holderValues['主题'], '测试', 'includeHolderValues 要保留占位符记忆');
  assert.ok(Array.isArray(full.chains));
  assert.ok(full.config);
});

test('v1.5.0 分析辅助：unknownPlaceholders / usageByDay / diffPayloads', () => {
  const data = core.defaultData();
  const only = {
    ...data,
    snippets: [{ ...core.emptySnippet(), id: 'x', title: 'X', content: '{{主题}} {{日期}}' }],
  };
  assert.deepStrictEqual(core.unknownPlaceholders('{{主题}} {{日期}}'), ['主题'], '内置占位符不算未知');
  assert.ok(Array.isArray(core.usageByDay(data.snippets)));
  const diff = core.diffPayloads(JSON.stringify({ snippets: [] }), core.exportPayload(data));
  assert.ok(diff.added.length > 0);
});

test('B14 import default overwrite and merge opt-in preview', () => {
 const data = core.defaultData(); const text = JSON.stringify([{id:'new',title:'N',content:'x'}]);
 const preview = core.computeImportPreview(data, text); assert.deepStrictEqual(preview.added, ['N']);
 const merge = core.computeImportPreview(data, text, 'merge'); assert.deepStrictEqual(merge.added, ['N']);
});

test('v1.6 keepBoth inserts labeled copy; skip leaves title conflict untouched', () => {
 const base=core.defaultData(); const original=base.snippets[0];
 const payload=JSON.stringify({snippets:[{...original,id:'incoming',title:original.title,content:'imported'}]});
 const both=core.importPayload(base,payload,'keepBoth');
 const originalIndex=both.data.snippets.findIndex(x=>x.id===original.id);
 assert.equal(both.data.snippets[originalIndex+1].title,original.title+'（导入版）');
 const skipped=core.importPayload(base,payload,'skip'); assert.equal(skipped.skipped,1);
});

test('v1.6 removeSnippet trashes; trash capped and purge retains recent entries', () => {
 let data=core.defaultData(); const id=data.snippets[0].id; data=core.removeSnippet(data,id); assert.ok(data.trash.some(x=>x.item.id===id));
 const now=40*86400000; data.trash=Array.from({length:52},(_,i)=>({item:{...data.snippets[0],id:'t'+i},deletedAt:now-i}));
 data=core.trashSnippet(data,data.snippets[0].id,now); assert.ok(data.trash.length<=50);
 data=core.purgeTrash(data,now); assert.ok(data.trash.every(x=>now-x.deletedAt<=30*86400000));
 data=core.emptyTrash(data); assert.equal(data.trash.length,0);
});

test('v1.6 analytics signatures return unknown names and count last-use events by date', () => {
 assert.deepEqual(core.unknownPlaceholders('hi {{姓名}} {{日期}}'),['姓名']);
 const now=new Date(2026,0,7,12).getTime(); const rows=core.usageByDay([{lastUsedAt:now,usedCount:99},{lastUsedAt:now-86400000,usedCount:4}],7,now);
 assert.equal(rows.length,7); assert.equal(rows[6].date,new Date(now).getFullYear()+'-'+String(new Date(now).getMonth()+1).padStart(2,'0')+'-'+String(new Date(now).getDate()).padStart(2,'0')); assert.equal(rows[6].count,1); assert.equal(rows[5].count,1);
});

test('B8 trash restore purge', () => {
 let data = core.defaultData(); const id=data.snippets[0].id;
 data=core.trashSnippet(data,id,123); assert.ok(data.trash.length===1);
 data=core.restoreTrashedSnippet(data,id); assert.ok(data.snippets.some(x=>x.id===id));
 data=core.trashSnippet(data,id,123); data=core.purgeTrash(data); assert.deepStrictEqual(data.trash,[]);
});

test('v1.6.2 import restores chains and config', () => {
 const base=core.defaultData();
 base.chains=[{id:'c1',title:'链A',stepIds:[],icon:'PlayArrow'}];
 base.config={...base.config,mode:'composer'};
 const text=core.exportPayload(base,{includeChains:true,includeConfig:true});
 const back=core.importPayload(core.defaultData(),text,'overwrite');
 assert.equal(back.data.chains.length,1);
 assert.equal(back.data.chains[0].title,'链A');
 assert.equal(back.data.config.mode,'composer');
});

test('v1.6.2 chains-only payload can be imported', () => {
 const text=JSON.stringify({format:'prompt-bubbles',version:1,snippets:[],chains:[{id:'c2',title:'链B',stepIds:[]}],config:{mode:'composer'}});
 const preview=core.computeImportPreview(core.defaultData(),text,'overwrite');
 assert.equal(preview.added.length,0);
 const back=core.importPayload(core.defaultData(),text,'overwrite');
 assert.equal(back.data.chains.length,1);
 assert.equal(back.data.config.mode,'composer');
});

test('v1.6.2 merge keeps existing chains and appends new ones', () => {
 const base=core.defaultData();
 base.chains=[{id:'keep',title:'保留',stepIds:[],icon:'PlayArrow'}];
 const text=JSON.stringify({snippets:[],chains:[{id:'add',title:'新增',stepIds:[]}],config:{mode:'composer'}});
 const back=core.importPayload(base,text,'merge');
 assert.deepEqual(back.data.chains.map(c=>c.id).sort(),['add','keep']);
 assert.equal(back.data.config.mode,'composer');
});

test('v1.6.3 merge import keeps untouched config fields', () => {
 const base=core.defaultData();
 base.config={...base.config,mode:'composer',composerLimit:3,aiContextLimit:4};
 const back=core.importPayload(base,JSON.stringify({snippets:[],config:{mode:'page'}}),'merge');
 assert.equal(back.data.config.mode,'page');
 assert.equal(back.data.config.composerLimit,3);
 assert.equal(back.data.config.aiContextLimit,4);
});

test('v1.6.3 keepBoth never produces duplicate titles', () => {
 const base=core.defaultData();
 const title=base.snippets[0].title;
 const payload=JSON.stringify({snippets:[{id:'dup',title,content:'x'}]});
 const once=core.importPayload(base,payload,'keepBoth');
 const twice=core.importPayload(once.data,payload,'keepBoth');
 const titles=twice.data.snippets.map(s=>s.title);
 assert.equal(titles.length,new Set(titles).size);
});

test('v1.6.3 trash round-trips through export and import', () => {
 let base=core.defaultData();
 base=core.trashSnippet(base,base.snippets[0].id,1000);
 const text=core.exportPayload(base,{includeTrash:true});
 assert.ok('trash' in JSON.parse(text));
 const back=core.importPayload(core.defaultData(),text,'overwrite');
 assert.equal((back.data.trash||[]).length,1);
});

test('v1.6.3 diffPayloads reports chain and config changes', () => {
 const a=JSON.stringify({snippets:[],chains:[{id:'x',title:'A',stepIds:[]}],config:{mode:'page'}});
 const b=JSON.stringify({snippets:[],chains:[{id:'x',title:'B',stepIds:[]}],config:{mode:'composer'}});
 const diff=core.diffPayloads(a,b);
 assert.ok(diff.changed.some(row=>row.title.startsWith('链：')));
 assert.ok(diff.changed.some(row=>row.title==='设置：mode'));
});

test('v1.6.3 markUsed records per-day usage and stats use it', () => {
 const now=new Date(2026,0,7,12).getTime();
 let data=core.defaultData();
 const id=data.snippets[0].id;
 data=core.markUsed(data,id,now);
 data=core.markUsed(data,id,now);
 data=core.markUsed(data,id,now-86400000);
 const rows=core.usageByDayFromData(data,7,now);
 assert.equal(rows.length,7);
 assert.equal(rows[6].count,2);
 assert.equal(rows[5].count,1);
});

test('v1.6.3 usage survives export and import', () => {
 const now=Date.now();
 let data=core.defaultData();
 data=core.markUsed(data,data.snippets[0].id,now);
 const text=core.exportPayload(data,{includeTrash:true});
 const back=core.importPayload(core.defaultData(),text,'overwrite');
 assert.equal(core.usageByDayFromData(back.data,1,now)[0].count,1);
});

test('v1.6.4 backfillUsage seeds daily table from usedCount + lastUsedAt', () => {
 const now=new Date(2026,0,7,12).getTime();
 let data=core.defaultData();
 const a=data.snippets[0].id, b=data.snippets[1].id;
 data.snippets[0]={...data.snippets[0],usedCount:4,lastUsedAt:now};
 data.snippets[1]={...data.snippets[1],usedCount:2,lastUsedAt:now-86400000};
 const filled=core.backfillUsage(data);
 assert.equal(filled.filled,true);
 const rows=core.usageByDayFromData(filled.data,2,now);
 assert.equal(rows[1].count,4);
 assert.equal(rows[0].count,2);
});

test('v1.6.4 backfillUsage never overwrites existing usage', () => {
 const now=new Date(2026,0,7,12).getTime();
 let data=core.defaultData();
 data.snippets[0]={...data.snippets[0],usedCount:9,lastUsedAt:now};
 data=core.markUsed(data,data.snippets[0].id,now);
 const before=JSON.stringify(data.usage);
 const after=core.backfillUsage(data);
 assert.equal(after.filled,false);
 assert.equal(JSON.stringify(after.data.usage),before);
});

test('v1.6.4 backfillUsage does nothing when nothing was ever used', () => {
 const result=core.backfillUsage(core.defaultData());
 assert.equal(result.filled,false);
 assert.deepEqual(result.data.usage,{});
});

test('v1.6.5 legacy insert action falls back to copy', () => {
 const legacy={id:'a',title:'A',content:'x',action:'insert'};
 const item=core.normalizeSnippet(legacy);
 assert.equal(item.action,'copy');
});

test('v1.6.5 action catalog no longer lists insert', () => {
 const ids=core.ACTIONS.map(a=>a.id);
 assert.deepEqual(ids,['copy','send']);
});
