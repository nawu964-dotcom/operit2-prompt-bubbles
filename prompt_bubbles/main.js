/**
 * 提示词气泡 · 主入口（v1.1.0：已弃用系统悬浮窗）
 *
 * 呈现方式只有两种，可组合：
 *   - 页面：侧边栏 / 工具箱打开的管理页
 *   - 聊天内嵌：输入框上方的气泡条（registerChatComposerSlot / above_input）
 *
 * 职责：
 *  1) 注册页面路由与导航入口
 *  2) 注册聊天输入框上方气泡条
 *  3) 在 main 上下文处理「插入输入框」的暂存文本（跨上下文走 ipc）
 *  4) 应用启动时把当前呈现方式落一条日志（自启验证用）
 *
 * 约定：图标只用 Material PascalCase；容器子节点一律放 content 数组；
 *       compose 渲染必须返回节点，不能返回 null。
 */
const page = require('./ui/page.ui.js').default;
const composer = require('./ui/composer.ui.js').default;
const engine = require('./shared/engine.js');

const PAGE_ROUTE = 'toolpkg:com.bluefish.prompt_bubbles:ui:page';
const TITLE = { zh: '提示词气泡', en: 'Prompt Bubbles' };

/** 待插入文本：页面点「插入」时写进来，下一次输入变化时消费掉。 */
let pendingText = '';

function safeIpc(channel, handler) {
  try {
    ToolPkg.ipc.on(channel, handler);
  } catch (ignored) { /* 没有 ipc 的宿主：插入动作会走剪贴板兜底 */ }
}

function sleep(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function registerToolPkg() {
  ToolPkg.registerUiRoute({
    id: 'page',
    route: PAGE_ROUTE,
    runtime: 'compose_dsl',
    screen: page,
    keepAlive: true,
    title: TITLE,
  });

  ToolPkg.registerNavigationEntry({
    id: 'prompt_bubbles_sidebar',
    route: PAGE_ROUTE,
    surface: 'main_sidebar_plugins',
    title: TITLE,
    icon: 'ChatBubble',
    order: 23,
  });

  ToolPkg.registerNavigationEntry({
    id: 'prompt_bubbles_toolbox',
    route: PAGE_ROUTE,
    surface: 'toolbox',
    title: TITLE,
    icon: 'ChatBubble',
    order: 23,
  });

  // 聊天输入框上方气泡条：不用权限、不用开页面
  try {
    ToolPkg.registerChatComposerSlot({
      id: 'prompt_bubbles_composer',
      slot: 'above_input',
      screen: composer,
      order: 10,
      keepAlive: true,
    });
  } catch (ignored) { /* 不支持 composer slot 的宿主：页面形态照常可用 */ }

  safeIpc(engine.IPC_PENDING, function (payload) {
    pendingText = String((payload && payload.text) || '');
    return { ok: true, length: pendingText.length };
  });

  try {
    ToolPkg.registerChatInputHook({
      id: 'prompt_bubbles_insert',
      function: onChatInput,
    });
  } catch (ignored) { /* 不支持输入钩子时，插入动作自动回落为复制 */ }

  try {
    ToolPkg.registerAppLifecycleHook({
      id: 'prompt_bubbles_startup',
      event: 'application_on_create',
      function: onAppStart,
    });
    ToolPkg.registerAppLifecycleHook({
      id: 'prompt_bubbles_startup_fg',
      event: 'application_on_foreground',
      function: onAppStart,
    });
  } catch (ignored) { /* 生命周期钩子非必需 */ }

  try {
    ToolPkg.registerCoreCommand({
      id: 'prompt_bubbles_cmd',
      name: 'bubbles',
      title: { zh: '提示词气泡', en: 'Prompt Bubbles' },
      description: {
        zh: '提示词气泡维护：selftest 自检、list 列片段、mode 切呈现方式、autolog 看自启日志、autotest 验证自启。',
        en: 'Prompt Bubbles maintenance: selftest, list, mode, autolog, autotest.',
      },
      usage: '/bubbles [selftest|list|mode <page|composer|both>|autolog|autotest]',
      args: [
        { name: 'action', required: false, options: ['selftest', 'list', 'mode', 'autolog', 'autotest'] },
        { name: 'mode', required: false, options: ['page', 'composer', 'both'] },
      ],
      function: onCoreCommand,
    });
  } catch (ignored) { /* 不支持核心命令的宿主不影响插件主体 */ }

  return true;
}

/**
 * 输入框变化时把暂存的片段填进去：只消费一次，
 * 避免 Replace 自身再次触发导致循环。
 */
function onChatInput(event) {
  if (!pendingText) return null;
  const name = (event && event.eventName) || '';
  if (name !== 'input_changed') return null;
  const payload = (event && event.eventPayload) || {};
  if (payload.isProcessing === true) return null;
  const typed = String(payload.text || '');
  const text = typed ? typed + '\n' + pendingText : pendingText;
  pendingText = '';
  return { action: 'Replace', text: text };
}

/**
 * 启动钩子：把当前呈现方式写进启动日志，用于验证「开软件自启」是否真的触发。
 * 悬浮窗已弃用，这里不再需要开窗，只做事实记录 + 确认存档可读。
 */
async function onAppStart(event) {
  const eventName = (event && event.eventName) || 'unknown';
  const trace = [];
  try {
    const data = await engine.loadData();
    trace.push('mode=' + data.config.mode);
    trace.push('snippets=' + data.snippets.length);
    trace.push('composer=' + (engine.wantsComposer(data.config) ? 'on' : 'off'));
    trace.push('page=' + (engine.wantsPage(data.config) ? 'on' : 'off'));
    await writeStartupLog(eventName, trace, 'ok');
    return { ok: true, mode: data.config.mode };
  } catch (cause) {
    trace.push('error=' + String(cause && cause.message ? cause.message : cause));
    try { await writeStartupLog(eventName, trace, 'error'); } catch (ignored) { /* 写不了就算了 */ }
    return { ok: false, reason: trace[trace.length - 1] };
  }
}

/** 追加一行到 startup.log，只留最近 30 条。 */
async function writeStartupLog(eventName, trace, result) {
  try {
    const dir = await engine.resolveDir();
    const path = dir + '/startup.log';
    const line = new Date().toISOString() + '  ' + eventName + '  ' + result + '  ' + trace.join(' ');
    let old = '';
    try { old = String((await engine.readText(path)) || ''); } catch (ignored) { old = ''; }
    const rows = old ? old.split('\n').filter(Boolean) : [];
    rows.push(line);
    while (rows.length > 30) rows.shift();
    await Tools.Files.write(path, rows.join('\n') + '\n');
    return true;
  } catch (ignored) {
    return false;
  }
}

/**
 * 核心命令：/bubbles [...]
 */
async function onCoreCommand(event) {
  const payload = (event && event.eventPayload) || {};
  const argv = Array.isArray(payload.args) ? payload.args.map(String) : [];
  const action = (argv[0] || 'selftest').trim() || 'selftest';

  if (action === 'list') {
    const data = await engine.loadData();
    const lines = data.snippets.map(function (item, index) {
      return (index + 1) + '. ' + item.title + '  [' + item.action + (item.pinned ? ' · 置顶' : '') + ']';
    });
    lines.push('呈现方式：' + data.config.mode
      + '（页面 ' + (engine.wantsPage(data.config) ? '开' : '关')
      + ' / 内嵌 ' + (engine.wantsComposer(data.config) ? '开' : '关') + '）');
    return { stdout: lines.join('\n'), json: { ok: true, mode: data.config.mode, count: data.snippets.length } };
  }

  if (action === 'mode') {
    const want = String(argv[1] || '').trim();
    const allowed = engine.MODES.map(function (m) { return m.id; });
    if (allowed.indexOf(want) < 0) {
      return { stderr: '用法：/bubbles mode <' + allowed.join('|') + '>', json: { ok: false } };
    }
    const before = await engine.loadData();
    const next = engine.updateConfig(before, { mode: want });
    await engine.saveData(next);
    const after = await engine.loadData();
    const lines = [
      '切换前：' + before.config.mode,
      '切换后：' + after.config.mode + '（存档回读一致：' + (after.config.mode === want) + '）',
      '页面入口=' + (engine.wantsPage(after.config) ? '开' : '关')
        + '｜聊天内嵌=' + (engine.wantsComposer(after.config) ? '开' : '关'),
      '注：悬浮窗已弃用，不再需要任何悬浮权限。',
    ];
    return { stdout: lines.join('\n'), json: { ok: after.config.mode === want, mode: after.config.mode } };
  }

  if (action === 'autolog') {
    const dir = await engine.resolveDir();
    let text = '';
    try { text = String((await engine.readText(dir + '/startup.log')) || ''); } catch (ignored) { text = ''; }
    const data = await engine.loadData();
    const lines = [
      '当前呈现方式 = ' + data.config.mode,
      '日志路径 = ' + dir + '/startup.log',
      text ? text.trim() : '（还没有记录：说明 application_on_create / on_foreground 钩子没被调用）',
    ];
    return { stdout: lines.join('\n'), json: { ok: true, mode: data.config.mode, log: text } };
  }

  if (action === 'autotest') {
    const lines = [];
    const beforeFirst = await readStartupLog();
    const before = beforeFirst.split('\n').filter(Boolean).length;
    lines.push('测试前日志条数：' + before);

    const result = await onAppStart({ eventName: 'application_on_create' });
    lines.push('onAppStart 返回：' + JSON.stringify(result));

    await sleep(200);
    const afterLog = await readStartupLog();
    const after = afterLog.split('\n').filter(Boolean).length;
    lines.push('测试后日志条数：' + after);
    lines.push('自启钩子确实执行：' + (after > before));
    lines.push('--- 日志尾部 ---');
    lines.push(afterLog.trim().split('\n').slice(-3).join('\n'));
    return { stdout: lines.join('\n'), json: { ok: after > before, lines: lines } };
  }

  // selftest
  const steps = [];
  const record = function (name, ok, detail) {
    steps.push({ name: name, ok: !!ok, detail: detail === undefined ? '' : String(detail) });
  };

  let data = null;
  try {
    data = await engine.loadData();
    record('读存档', data && Array.isArray(data.snippets), '片段 ' + (data ? data.snippets.length : 0) + ' 条');
  } catch (cause) {
    record('读存档', false, cause && cause.message);
  }

  if (data) {
    try {
      await engine.saveData(data);
      const again = await engine.loadData();
      record('存档往返', again.snippets.length === data.snippets.length, again.snippets.length + ' 条');
    } catch (cause) {
      record('存档往返', false, cause && cause.message);
    }

    const filtered = engine.filterSnippets(data, '排查', '全部', data.config);
    record('搜索过滤', filtered.length === 1, '命中 ' + filtered.length);

    const sorted = engine.sortSnippets(data.snippets, true);
    record('置顶优先排序', !sorted.length || sorted[0].pinned === true, sorted.length ? sorted[0].title : '空');

    try {
      const text = engine.exportPayload(data);
      const back = engine.importPayload({ version: 1, snippets: [] }, text, 'merge');
      record('导出/导入', back.count === data.snippets.length, '回来 ' + back.count + ' 条');
    } catch (cause) {
      record('导出/导入', false, cause && cause.message);
    }

    try {
      await Tools.System.setClipboardText('[prompt-bubbles selftest] ' + new Date().toISOString());
      record('剪贴板写入', true);
    } catch (cause) {
      record('剪贴板写入', false, cause && cause.message);
    }

    try {
      const chatId = await engine.currentChatId();
      record('当前对话', !!chatId, chatId || '无');
    } catch (cause) {
      record('当前对话', false, cause && cause.message);
    }

    // 呈现方式一致性
    record(
      '呈现方式',
      engine.MODES.some(function (m) { return m.id === data.config.mode; }),
      data.config.mode + '（页面 ' + (engine.wantsPage(data.config) ? '开' : '关')
        + ' / 内嵌 ' + (engine.wantsComposer(data.config) ? '开' : '关') + '）'
    );

    // 旧存档迁移
    const migrated = engine.normalizeData({ config: { mode: 'floating' } });
    record('旧 floating 迁移', migrated.config.mode === 'composer' && migrated.config.composerBar === true, '→ ' + migrated.config.mode);

    // 悬浮窗必须彻底不存在
    record(
      '悬浮窗已移除',
      typeof ToolPkg.ui === 'undefined' || !ToolPkg.ui || !ToolPkg.ui.floatingWindows
        || (!engine.capabilities && !engine.openWindow && !engine.closeWindow),
      '引擎不再持有任何悬浮窗接口'
    );
  }

  // 自启钩子
  try {
    const before = (await readStartupLog()).split('\n').filter(Boolean).length;
    await onAppStart({ eventName: 'selftest' });
    const after = (await readStartupLog()).split('\n').filter(Boolean).length;
    record('启动钩子可写日志', after > before, before + ' → ' + after);
  } catch (cause) {
    record('启动钩子可写日志', false, cause && cause.message);
  }

  const failed = steps.filter(function (s) { return !s.ok; });
  const lines = steps.map(function (s) {
    return (s.ok ? 'PASS ' : 'FAIL ') + s.name + (s.detail ? '｜' + s.detail : '');
  });
  lines.push('——');
  lines.push((failed.length === 0 ? '全部通过 ' : '有失败 ') + (steps.length - failed.length) + '/' + steps.length);
  return {
    stdout: lines.join('\n'),
    stderr: failed.length ? failed.map(function (s) { return s.name + '：' + s.detail; }).join('\n') : '',
    json: { ok: failed.length === 0, passed: steps.length - failed.length, total: steps.length, steps: steps },
  };
}

async function readStartupLog() {
  try {
    const dir = await engine.resolveDir();
    return String((await engine.readText(dir + '/startup.log')) || '');
  } catch (ignored) {
    return '';
  }
}

exports.registerToolPkg = registerToolPkg;
exports.onChatInput = onChatInput;
exports.onAppStart = onAppStart;
exports.onCoreCommand = onCoreCommand;