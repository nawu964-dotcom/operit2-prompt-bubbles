/**
 * 无头渲染测试：用 mock 的 ToolPkg / ctx 把界面树完整构建一遍，
 * 校验：
 *  1) 所有 UI.* 组件名真实存在
 *  2) 所有 Icon name 都在 Material 注册表里（kebab-case 会让渲染树整体丢失）
 *  3) 容器子节点都在 content 数组里（不是字符串拼接）
 *  4) 引擎纯函数行为：排序、过滤、导入导出、动作分发
 *
 * 用法：node tools/headless_test.js
 */
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..', 'prompt_bubbles');
const ICON_SRC = fs.readFileSync(path.resolve(__dirname, 'material_icons.txt'), 'utf8');
const ICONS = new Set(ICON_SRC.split('|').map(s => s.trim()).filter(Boolean));

const problems = [];
function fail(msg) { problems.push(msg); }

// ---------------------------------------------------------------- mock 环境

const MOCK_COMPONENTS = [
  'Column', 'Row', 'Box', 'FlowRow', 'Spacer', 'Text', 'TextField', 'Button', 'OutlinedButton',
  'TextButton', 'IconButton', 'Icon', 'Card', 'Surface', 'Switch', 'ScrollArea', 'LazyColumn',
  'LinearProgressIndicator', 'CircularProgressIndicator', 'Markdown', 'Divider',
];

let nodeCount = 0;
function makeUI() {
  const UI = {};
  MOCK_COMPONENTS.forEach(name => {
    UI[name] = function (props, children) {
      nodeCount += 1;
      const p = props || {};
      if (name === 'Icon') {
        const icon = String(p.name || '');
        if (!ICONS.has(icon)) fail('未知图标名（会白屏）：' + icon);
      }
      if (name === 'Text' && p.weight !== undefined && typeof p.weight === 'number' && p.weight <= 4) {
        fail('Text 的 weight 是字重不是布局权重，别拿它撑宽度：' + p.text);
      }
      if (p.content !== undefined && typeof p.content === 'string') {
        fail(name + ' 的 content 传了字符串而不是节点数组：' + p.content.slice(0, 40));
      }
      return { type: name, props: p, children: children || p.content || [] };
    };
  });
  // 便捷：有些地方用 two-arg 形式，统一收进 props.content
  Object.keys(UI).forEach(name => {
    const inner = UI[name];
    UI[name] = function (props, children) {
      const merged = Object.assign({}, props || {});
      if (children) merged.content = children;
      return inner(merged);
    };
  });
  return UI;
}

function makeCtx() {
  const store = {};
  const UI = makeUI();
  return {
    UI,
    MaterialTheme: {
      colorScheme: {
        primary: '#3F6FD8',
        onSurfaceVariant: '#6B6B6B',
        error: '#C5392F',
        surfaceVariant: '#EEF1F8',
        onSurface: '#1B1B1B',
        surface: '#FFFFFF',
      },
    },
    useState(key, initial) {
      if (!(key in store)) store[key] = initial;
      return [store[key], v => { store[key] = v; }];
    },
    useMemo(key, factory) { return factory(); },
    useRef(key, initial) { return { current: initial }; },
    useEffect(key, setup) { try { setup(); } catch (e) { fail('useEffect ' + key + ' 抛错：' + e.message); } return () => {}; },
    showToast() {},
    reportError(err) { fail('界面抛错：' + (err && err.message ? err.message : err)); },
    saveFile() { return Promise.resolve({ cancelled: true, path: null }); },
    openFilePicker() { return Promise.resolve({ cancelled: true, files: [] }); },
    callTool() { return Promise.resolve({}); },
  };
}

// ---------------------------------------------------------------- 假文件系统

const files = new Map();
global.ToolPkg = {
  getSpaceDataDir: () => '/fake/space',
  getLocalDataDir: () => '/fake/local',
  ipc: {
    handlers: {},
    on(channel, fn) { this.handlers[channel] = fn; },
    async call(channel, payload) {
      const fn = this.handlers[channel];
      if (!fn) throw new Error('no handler ' + channel);
      return fn(payload);
    },
  },
  ui: {
    floatingWindows: {
      async capabilities() {
        return { supported: true, systemOverlay: true, permissionGranted: true, scope: 'system', positioning: true, alwaysOnTop: true, clickThrough: true, focusable: true, applicationOverlay: true, cameraSupported: false, cameraRequiresApplicationWindow: false };
      },
      async open(opts) { files.set('__open__', JSON.stringify(opts)); return { id: opts.id, route: opts.route, visible: true, options: opts.options || {} }; },
      async close() { return undefined; },
      async list() { return []; },
      async update(id, opts) { files.set('__update__', JSON.stringify(opts)); return { id, route: '', visible: true, options: opts }; },
      async show(id) { return { id, route: '', visible: true, options: {} }; },
      async hide(id) { return { id, route: '', visible: false, options: {} }; },
      async requestPermission() { return true; },
    },
  },
};

global.Tools = {
  Files: {
    async mkdir() { return {}; },
    async write(p, content) { files.set(p, content); return { path: p }; },
    async read(p) {
      if (!files.has(p)) throw new Error('ENOENT ' + p);
      return { path: p, content: files.get(p), size: files.get(p).length };
    },
  },
  System: {
    async setClipboardText(text) { files.set('__clip__', text); return 'ok'; },
  },
  Chat: {
    async listAll() { return { currentChatId: 'chat-1', chats: [] }; },
    async sendMessage(req) { files.set('__send__', JSON.stringify(req)); return { chatId: req.chatId, sentAt: Date.now(), outcome: 'persisted' }; },
  },
};

// ---------------------------------------------------------------- 跑起来

async function main() {
  const engine = require(path.join(ROOT, 'shared/engine.js'));
  const Page = require(path.join(ROOT, 'ui/page.ui.js')).default;
  const Bubble = require(path.join(ROOT, 'ui/bubble.ui.js')).default;

  // 引擎纯函数
  const d0 = engine.defaultData();
  if (d0.snippets.length < 3) fail('内置片段少于 3 条');
  const sorted = engine.sortSnippets(d0.snippets, true);
  if (!sorted[0].pinned) fail('置顶优先排序失效');
  const filtered = engine.filterSnippets(d0, '排查', '全部', d0.config);
  if (filtered.length !== 1) fail('搜索过滤失效，命中 ' + filtered.length);
  const catFiltered = engine.filterSnippets(d0, '', '模板', d0.config);
  if (catFiltered.length !== 1) fail('分类过滤失效，命中 ' + catFiltered.length);

  const exported = engine.exportPayload(d0);
  const parsed = JSON.parse(exported);
  if (parsed.format !== 'prompt-bubbles' || parsed.snippets.length !== d0.snippets.length) fail('导出格式不对');
  const imported = engine.importPayload({ version: 1, snippets: [] }, exported, 'merge');
  if (imported.count !== d0.snippets.length) fail('导入条数不对：' + imported.count);
  const dup = engine.importPayload(d0, exported, 'merge');
  if (dup.count !== 0) fail('重复导入未去重');

  let threw = false;
  try { engine.importPayload(d0, 'not json', 'merge'); } catch (e) { threw = true; }
  if (!threw) fail('非法 JSON 未报错');

  const moved = engine.moveSnippet(d0, d0.snippets[1].id, 'up');
  if (moved.snippets[0].id !== d0.snippets[1].id) fail('上移失效');
  const pinnedData = engine.setPinned(d0, d0.snippets[d0.snippets.length - 1].id, true);
  if (!pinnedData.snippets.find(s => s.id === d0.snippets[d0.snippets.length - 1].id).pinned) fail('置顶切换失效');

  // 动作分发
  files.clear();
  const copyRes = await engine.runAction({ title: 't', content: 'hello', action: 'copy' }, 'chat-1');
  if (!copyRes.ok || files.get('__clip__') !== 'hello') fail('复制动作失效');
  const sendRes = await engine.runAction({ title: 't', content: 'yo', action: 'send' }, 'chat-1');
  if (!sendRes.ok) fail('发送动作未返回成功');
  await new Promise(r => setTimeout(r, 30));
  const sent = files.get('__send__');
  if (!sent || JSON.parse(sent).input.text !== 'yo') fail('发送未真正调用 Chat.sendMessage');
  const emptyRes = await engine.runAction({ title: 'e', content: '   ', action: 'copy' }, 'chat-1');
  if (emptyRes.ok) fail('空内容未拦截');

  // 存档往返
  files.clear();
  await engine.saveData(d0);
  const roundTrip = await engine.loadData();
  if (roundTrip.snippets.length !== d0.snippets.length) fail('存档往返丢片段');

  // 页面形态渲染
  const ctx = makeCtx();
  nodeCount = 0;
  const pageTree = Page(ctx);
  if (!pageTree) fail('页面形态渲染为空');
  if (nodeCount < 40) fail('页面形态节点过少：' + nodeCount);

  // 悬浮形态：展开 + 收起
  const ctx2 = makeCtx();
  const bubbleTree = Bubble(ctx2);
  if (!bubbleTree) fail('悬浮形态渲染为空');

  const collapsedData = engine.updateConfig(d0, { collapsed: true });
  await engine.saveData(collapsedData);
  const ctx3 = makeCtx();
  const collapsedTree = Bubble(ctx3);
  if (!collapsedTree) fail('收起态渲染为空');

  // 悬浮窗开启 / 尺寸 / 关闭
  files.clear();
  const perm = await engine.ensurePermission();
  if (!perm.ok) fail('权限探测失败');
  const opened = await engine.openWindow(d0.config);
  if (!opened.ok) fail('打开悬浮窗失败');
  const openArgs = JSON.parse(files.get('__open__') || '{}');
  if (openArgs.id !== engine.WINDOW_ID) fail('悬浮窗 id 不对');
  if (!openArgs.options || openArgs.options.width !== engine.EXPANDED_SIZE.width) fail('展开尺寸不对');
  await engine.resizeWindow(true);
  const upd = JSON.parse(files.get('__update__') || '{}');
  if (upd.width !== engine.COLLAPSED_SIZE.width) fail('收起尺寸不对');

  // 无权限场景：capabilities 报无权限、requestPermission 拒绝
  global.ToolPkg.ui.floatingWindows.capabilities = async () => ({ supported: true, permissionGranted: false, scope: 'system' });
  global.ToolPkg.ui.floatingWindows.requestPermission = async () => false;
  const denied = await engine.ensurePermission();
  if (denied.ok !== false || denied.reason !== 'no-permission') fail('无权限未正确降级：' + JSON.stringify(denied));

  // 不支持悬浮的宿主
  global.ToolPkg.ui.floatingWindows.capabilities = async () => ({ supported: false, permissionGranted: false, scope: 'unsupported' });
  const unsupported = await engine.ensurePermission();
  if (unsupported.ok !== false || unsupported.reason !== 'unsupported') fail('不支持宿主未正确降级');

  // 完全没有悬浮接口
  delete global.ToolPkg.ui;
  const noApi = await engine.ensurePermission();
  if (noApi.ok !== false) fail('无接口宿主未降级');
  global.ToolPkg.ui = { floatingWindows: { async capabilities() { return { supported: true, permissionGranted: true }; } } };

  // main.js 注册 + 输入钩子
  const main = require(path.join(ROOT, 'main.js'));
  let registered = 0;
  global.ToolPkg.registerUiRoute = () => { registered += 1; };
  global.ToolPkg.registerNavigationEntry = () => { registered += 1; };
  global.ToolPkg.registerChatInputHook = () => { registered += 1; };
  global.ToolPkg.registerAppLifecycleHook = () => { registered += 1; };
  global.ToolPkg.registerCoreCommand = () => { registered += 1; };
  if (!main.registerToolPkg()) fail('registerToolPkg 未返回 true');
  if (registered !== 7) fail('注册项数量异常：' + registered);

  // 核心命令自检（先恢复完整 mock 悬浮窗接口，前面测降级时被删过）
  global.ToolPkg.ui = { floatingWindows: {
    _open: false,
    async capabilities() { return { supported: true, permissionGranted: true, scope: 'system', systemOverlay: true }; },
    async open(o) { this._open = true; files.set('__open__', JSON.stringify(o)); return { id: o.id, route: o.route, visible: true, options: {} }; },
    async close() { this._open = false; return undefined; },
    async list() { return this._open ? [{ id: engine.WINDOW_ID, route: '', visible: true, options: {} }] : []; },
    async update(id, o) { files.set('__update__', JSON.stringify(o)); return { id, route: '', visible: true, options: o }; },
    async show(id) { this._open = true; return { id, route: '', visible: true, options: {} }; },
    async hide(id) { return { id, route: '', visible: false, options: {} }; },
    async requestPermission() { return true; },
  } };
  const self = await main.onCoreCommand({ eventPayload: { args: ['selftest'] } });
  if (!self.json || !self.json.ok) {
    fail('selftest 有失败项：' + (self.stderr || JSON.stringify(self.json)));
  }
  const listed = await main.onCoreCommand({ eventPayload: { args: ['list'] } });
  if (!listed.json || listed.json.count < 3) fail('list 命令异常：' + JSON.stringify(listed));

  // 插入钩子：写暂存、消费一次、不再触发
  await global.ToolPkg.ipc.call(engine.IPC_PENDING, { text: 'ABC' });
  const evt = { eventName: 'input_changed', eventPayload: { chatId: 'chat-1', text: '', isProcessing: false } };
  const r1 = main.onChatInput(evt);
  if (!r1 || r1.action !== 'Replace' || r1.text !== 'ABC') fail('插入钩子未填入文本：' + JSON.stringify(r1));
  const r2 = main.onChatInput(evt);
  if (r2 !== null) fail('插入钩子重复消费');

  // 启动恢复：page 模式不弹窗
  const restorePage = await main.restoreFloating();
  if (restorePage.ok !== false || restorePage.reason !== 'mode-page') fail('page 模式仍尝试开窗');

  // ------------------------------------------------------------ 输出
  if (problems.length) {
    console.log('FAIL');
    problems.forEach(p => console.log(' - ' + p));
    process.exit(1);
  }
  console.log('PASS 全部通过｜页面节点 ' + nodeCount + ' 个｜检查项 ' + (ICONS.size) + ' 个图标名');
}

main().catch(err => {
  console.log('FAIL 未捕获异常：' + (err && err.stack ? err.stack : err));
  process.exit(1);
});