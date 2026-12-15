/**
 * 形态 A：页面内胶囊气泡 + 管理区。
 * 外观对齐 Operit「新对话」按钮：大圆角浅底、左侧图标、右侧话筒位（装饰）。
 *
 * 硬性约定：
 *  - 图标只用 Material PascalCase（PushPin 之类不在注册表里的名字会让渲染树整体丢失，
 *    所以置顶用 Star / StarOutline）
 *  - 所有容器的子节点走 content 数组，绝不拼进字符串
 */
const engine = require('../shared/engine.js');

const ACTION_LABEL = { copy: '复制', insert: '插入', send: '发送' };
const ACTION_ICON = { copy: 'ContentCopy', insert: 'ContentPaste', send: 'Send' };

function errorScreen(ctx, title, message) {
  const { UI } = ctx;
  return UI.ScrollArea({
    fillMaxSize: true,
    content: UI.Column({
      fillMaxWidth: true,
      padding: 20,
      spacing: 12,
      content: [
        UI.Text({ text: title, style: 'titleLarge' }),
        UI.Text({ text: String(message || '未知错误') }),
        UI.Text({ text: '把这段文字发回给作者就能定位问题。' }),
      ],
    }),
  });
}

function Page(ctx) {
  try {
    return build(ctx);
  } catch (cause) {
    try { ctx.reportError(cause); } catch (ignored) { /* 忽略 */ }
    return errorScreen(ctx, '提示词气泡崩了', (cause && cause.stack) || String(cause));
  }
}

function build(ctx) {
  const { UI } = ctx;
  let colors = {};
  try { colors = ctx.MaterialTheme.colorScheme || {}; } catch (ignored) { colors = {}; }
  const cPrimary = colors.primary || '#3F6FD8';
  const cDim = colors.onSurfaceVariant || '#6B6B6B';
  const cError = colors.error || '#C5392F';
  const cSurface = colors.surfaceVariant || '#EEF1F8';
  const cOnSurface = colors.onSurface || '#1B1B1B';

  const dataState = ctx.useState('data', engine.defaultData());
  const data = dataState[0];
  const setData = dataState[1];

  const loadedState = ctx.useState('loaded', false);
  const loaded = loadedState[0];
  const setLoaded = loadedState[1];

  const queryState = ctx.useState('query', '');
  const query = queryState[0];
  const setQuery = queryState[1];

  const categoryState = ctx.useState('category', '全部');
  const category = categoryState[0];
  const setCategory = categoryState[1];

  const editingState = ctx.useState('editing', '');
  const editing = editingState[0];
  const setEditing = editingState[1];

  const formState = ctx.useState('form', engine.emptySnippet());
  const form = formState[0];
  const setForm = formState[1];

  const noticeState = ctx.useState('notice', '');
  const notice = noticeState[0];
  const setNotice = noticeState[1];

  const errorState = ctx.useState('error', '');
  const error = errorState[0];
  const setError = errorState[1];

  const busyState = ctx.useState('busy', '');
  const busy = busyState[0];
  const setBusy = busyState[1];

  const chatState = ctx.useState('chatId', '');
  const chatId = chatState[0];
  const setChatId = chatState[1];

  // 首次进入：读存档 + 探测悬浮窗能力 + 记下当前对话
  ctx.useEffect('bootstrap', function () {
    engine.loadData().then(function (saved) {
      setData(saved);
      setLoaded(true);
    }).catch(function (cause) {
      setError('读取存档失败：' + String(cause && cause.message ? cause.message : cause));
      setLoaded(true);
    });
    engine.currentChatId().then(function (id) { setChatId(id); }).catch(function () { setChatId(''); });
    return function () { /* noop */ };
  }, []);

  function persist(next, hint) {
    setData(next);
    engine.saveData(next).then(function () {
      if (hint) setNotice(hint);
    }).catch(function (cause) {
      setError('保存失败：' + String(cause && cause.message ? cause.message : cause));
    });
  }

  function refreshChat() {
    engine.currentChatId().then(function (id) { setChatId(id); }).catch(function () { setChatId(''); });
  }

  function fire(snippet) {
    setNotice('');
    setError('');
    refreshChat();
    engine.runAction(snippet, chatId).then(function (result) {
      if (result.ok) setNotice(result.message);
      else setError(result.message);
    }).catch(function (cause) {
      setError(String(cause && cause.message ? cause.message : cause));
    });
  }

  function startCreate() {
    setEditing('new');
    setForm(engine.emptySnippet());
    setError('');
    setNotice('');
  }

  function startEdit(item) {
    setEditing(item.id);
    setForm(Object.assign({}, item));
    setError('');
    setNotice('');
  }

  function cancelEdit() {
    setEditing('');
    setForm(engine.emptySnippet());
  }

  function submitForm() {
    const title = String(form.title || '').trim();
    if (!title) {
      setError('标题不能空着，不然气泡上看不出是什么');
      return;
    }
    const next = engine.upsertSnippet(data, form);
    persist(next, '已保存：' + title);
    cancelEdit();
  }

  function deleteItem(item) {
    persist(engine.removeSnippet(data, item.id), '已删除：' + item.title);
    if (editing === item.id) cancelEdit();
  }

  function togglePin(item) {
    persist(engine.setPinned(data, item.id, !item.pinned), item.pinned ? '已取消置顶' : '已置顶');
  }

  function move(item, dir) {
    persist(engine.moveSnippet(data, item.id, dir), dir === 'up' ? '上移了一位' : '下移了一位');
  }

  function switchMode(mode) {
    if (busy) return;
    if (!engine.MODES.some(function (m) { return m.id === mode; })) return;
    setError('');
    setBusy('');
    const next = engine.updateConfig(data, { mode: mode });
    const picked = engine.MODES.filter(function (m) { return m.id === mode; })[0];
    persist(next, '已切到「' + (picked ? picked.label : mode) + '」');
  }

  function exportJson() {
    setBusy('正在准备导出…');
    const content = engine.exportPayload(data);
    return ctx.saveFile({
      suggestedName: 'prompt-bubbles.json',
      content: content,
      mimeType: 'application/json',
      extensions: ['json'],
    }).then(function (saved) {
      setBusy('');
      if (saved && saved.cancelled) setNotice('取消导出了');
      else setNotice('已导出：' + ((saved && saved.path) || 'prompt-bubbles.json'));
    }).catch(function (cause) {
      setBusy('');
      setError('导出失败：' + String(cause && cause.message ? cause.message : cause));
    });
  }

  function importJson() {
    setBusy('选择要导入的 JSON…');
    return ctx.openFilePicker({ picker: 'document', mimeTypes: ['application/json'] }).then(function (picked) {
      const file = picked && picked.files && picked.files[0];
      if (!file || !file.path) {
        setBusy('');
        setNotice('没有选文件');
        return null;
      }
      return engine.readText(file.path).then(function (text) {
        const result = engine.importPayload(data, text, 'merge');
        setData(result.data);
        return engine.saveData(result.data).then(function () {
          setBusy('');
          setNotice('已导入 ' + result.count + ' 条片段');
        });
      });
    }).catch(function (cause) {
      setBusy('');
      setError('导入失败：' + String(cause && cause.message ? cause.message : cause));
    });
  }

  function restoreBuiltins() {
    const next = engine.normalizeData(data);
    const builtins = engine.builtinSnippets();
    const existing = next.snippets.slice();
    let added = 0;
    builtins.forEach(function (item) {
      if (existing.some(function (row) { return row.title === item.title; })) return;
      existing.push(item);
      added += 1;
    });
    next.snippets = existing;
    persist(next, added ? '补回 ' + added + ' 条内置片段' : '内置片段都在，不用补');
  }

  // ------------------------------------------------------------ 组件片段

  function section(title, children) {
    return UI.Card({
      fillMaxWidth: true,
      content: UI.Column({
        fillMaxWidth: true,
        padding: 16,
        spacing: 10,
        content: [UI.Text({ text: title, style: 'titleMedium' })].concat(children),
      }),
    });
  }

  /** 胶囊气泡：左侧图标 + 标题 +（右侧话筒位）。 */
  function pill(item) {
    const accent = item.pinned ? cPrimary : cOnSurface;
    return UI.Surface({
      key: 'pill-' + item.id,
      containerColor: cSurface,
      shape: { type: 'pill' },
      onClick: function () { fire(item); },
      content: UI.Row({
        verticalAlignment: 'center',
        padding: { start: 14, end: 10, top: 9, bottom: 9 },
        content: [
          UI.Icon({ name: item.icon || 'ChatBubble', size: 18, tint: accent }),
          UI.Spacer({ width: 8 }),
          UI.Column({
            spacing: 0,
            content: [
              UI.Text({ text: item.title, style: 'labelLarge', color: accent }),
              UI.Text({
                text: ACTION_LABEL[item.action] + (item.category ? ' · ' + item.category : ''),
                style: 'labelSmall',
                color: cDim,
              }),
            ],
          }),
          UI.Spacer({ width: 10 }),
          UI.Icon({ name: 'Mic', size: 15, tint: cDim }),
        ],
      }),
    });
  }

  function actionChips(current, onPick) {
    return engine.ACTIONS.map(function (act) {
      const label = act.label;
      if (act.id === current) {
        return UI.Button({ text: label, onClick: function () { onPick(act.id); } });
      }
      return UI.OutlinedButton({ content: UI.Text({ text: label }), onClick: function () { onPick(act.id); } });
    });
  }

  const blocks = [];

  // 标题
  blocks.push(UI.Row({
    fillMaxWidth: true,
    verticalAlignment: 'center',
    content: [
      UI.Icon({ name: 'ChatBubble', size: 30, tint: cPrimary }),
      UI.Spacer({ width: 12 }),
      UI.Column({
        weight: 1,
        spacing: 4,
        content: [
          UI.Text({ text: '提示词气泡', style: 'headlineSmall' }),
          UI.Text({ text: '把常用提示词存成气泡，点一下就用', style: 'bodyMedium', color: cDim }),
        ],
      }),
    ],
  }));

  // 气泡排
  const bubbles = engine.filterSnippets(data, query, category, data.config);
  const bubbleChildren = [];
  if (!loaded) {
    bubbleChildren.push(UI.Text({ text: '正在捞存档…', color: cDim }));
  } else if (!bubbles.length) {
    bubbleChildren.push(UI.Text({
      text: data.snippets.length ? '这组里没匹配到气泡，换个搜索词试试。' : '还没有片段，下面添加第一条。',
      color: cDim,
    }));
  } else {
    bubbleChildren.push(UI.FlowRow({
      spacing: 8,
      runSpacing: 8,
      fillMaxWidth: true,
      content: bubbles.map(pill),
    }));
  }
  bubbleChildren.push(UI.Text({
    text: '共 ' + bubbles.length + ' / ' + data.snippets.length + ' 条气泡'
      + (chatId ? '｜当前对话已就绪' : '｜没有活动对话，「发送」会不可用'),
    style: 'bodySmall',
    color: cDim,
  }));
  blocks.push(section('点一下就用', bubbleChildren));

  // 提示条
  if (notice) {
    blocks.push(UI.Card({
      fillMaxWidth: true,
      content: UI.Column({
        padding: 12,
        content: [UI.Text({ text: notice, color: cPrimary, style: 'bodyMedium' })],
      }),
    }));
  }
  if (error) {
    blocks.push(UI.Card({
      fillMaxWidth: true,
      content: UI.Column({
        padding: 12,
        content: [UI.Text({ text: error, color: cError, style: 'bodyMedium' })],
      }),
    }));
  }
  if (busy) {
    blocks.push(UI.Card({
      fillMaxWidth: true,
      content: UI.Column({
        padding: 12,
        spacing: 8,
        content: [
          UI.Text({ text: busy, color: cDim, style: 'bodySmall' }),
          UI.LinearProgressIndicator({ fillMaxWidth: true }),
        ],
      }),
    }));
  }

  // 搜索 + 分类
  const catList = ['全部'].concat(engine.categoriesOf(data));
  const catChips = catList.map(function (name) {
    if (name === category) return UI.Button({ text: name, onClick: function () { setCategory(name); } });
    return UI.OutlinedButton({ content: UI.Text({ text: name }), onClick: function () { setCategory(name); } });
  });

  blocks.push(section('搜索过滤', [
    UI.TextField({
      label: '搜索标题 / 分类 / 内容',
      placeholder: '输入关键字，气泡会实时筛',
      value: query,
      onValueChange: setQuery,
      singleLine: true,
      fillMaxWidth: true,
    }),
    UI.FlowRow({ spacing: 8, runSpacing: 8, fillMaxWidth: true, content: catChips }),
    UI.Text({ text: '分类来自现有片段，删空自动消失。', style: 'bodySmall', color: cDim }),
  ]));

  // 呈现方式（悬浮窗已在 v1.1.0 弃用）
  const modeButtons = engine.MODES.map(function (mode) {
    const active = data.config.mode === mode.id;
    const onPick = function () { switchMode(mode.id); };
    if (active) return UI.Button({ text: mode.label, onClick: onPick });
    return UI.OutlinedButton({ content: UI.Text({ text: mode.label }), onClick: onPick });
  });

  const modeChildren = [
    UI.FlowRow({ spacing: 8, runSpacing: 8, fillMaxWidth: true, content: modeButtons }),
    UI.Text({
      text: '页面：侧边栏/工具箱打开管理区。聊天内嵌：气泡条贴在输入框上方，不用权限也不用开页面。两者可同时开。',
      style: 'bodySmall',
      color: cDim,
    }),
    UI.Row({
      spacing: 10,
      verticalAlignment: 'center',
      content: [
        UI.Switch({
          checked: data.config.keepPinnedFirst !== false,
          onCheckedChange: function (value) {
            persist(engine.updateConfig(data, { keepPinnedFirst: value }), value ? '置顶优先排前面' : '按手工顺序排');
          },
        }),
        UI.Text({ text: '置顶片段排在最前（关掉就按手动排序）', style: 'bodyMedium' }),
      ],
    }),
    UI.Text({
      text: '当前：页面 ' + (engine.wantsPage(data.config) ? '开' : '关')
        + '｜聊天内嵌 ' + (engine.wantsComposer(data.config) ? '开' : '关')
        + '｜系统悬浮窗已弃用，不需要任何悬浮权限',
      style: 'bodySmall',
      color: cPrimary,
    }),
  ];
  blocks.push(section('呈现方式', modeChildren));

  // 编辑器
  if (editing) {
    const isNew = editing === 'new';
    const iconOptions = ['ChatBubble', 'Description', 'Build', 'Person', 'Star', 'Send', 'Search', 'Settings', 'Lightbulb', 'Terminal', 'Bookmark', 'Code', 'Translate', 'RecordVoiceOver'];
    const iconChips = iconOptions.map(function (name) {
      const picked = (form.icon || 'ChatBubble') === name;
      if (picked) {
        return UI.Button({
          text: name,
          onClick: function () { setForm(Object.assign({}, form, { icon: name })); },
        });
      }
      return UI.OutlinedButton({
        content: UI.Text({ text: name }),
        onClick: function () { setForm(Object.assign({}, form, { icon: name })); },
      });
    });

    blocks.push(section(isNew ? '新增片段' : '编辑片段', [
      UI.TextField({
        label: '标题（气泡上显示这个）',
        value: form.title,
        onValueChange: function (value) { setForm(Object.assign({}, form, { title: value })); },
        singleLine: true,
        fillMaxWidth: true,
      }),
      UI.TextField({
        label: '内容（要复制 / 发送的正文，支持多行）',
        value: form.content,
        onValueChange: function (value) { setForm(Object.assign({}, form, { content: value })); },
        minLines: 4,
        maxLines: 12,
        fillMaxWidth: true,
      }),
      UI.TextField({
        label: '分类（可留空）',
        value: form.category,
        onValueChange: function (value) { setForm(Object.assign({}, form, { category: value })); },
        singleLine: true,
        fillMaxWidth: true,
      }),
      UI.Text({ text: '点一下做什么', style: 'labelLarge' }),
      UI.FlowRow({
        spacing: 8,
        runSpacing: 8,
        fillMaxWidth: true,
        content: actionChips(form.action, function (id) {
          setForm(Object.assign({}, form, { action: id }));
        }),
      }),
      UI.Text({ text: '图标', style: 'labelLarge' }),
      UI.FlowRow({ spacing: 8, runSpacing: 8, fillMaxWidth: true, content: iconChips }),
      UI.Row({
        spacing: 10,
        verticalAlignment: 'center',
        content: [
          UI.Switch({
            checked: form.pinned === true,
            onCheckedChange: function (value) { setForm(Object.assign({}, form, { pinned: value })); },
          }),
          UI.Text({ text: '置顶这个气泡', style: 'bodyMedium' }),
        ],
      }),
      UI.Row({
        spacing: 10,
        content: [
          UI.Button({ text: '保存', onClick: submitForm }),
          UI.TextButton({ text: '取消', onClick: cancelEdit }),
        ],
      }),
    ]));
  } else {
    blocks.push(section('新增', [
      UI.Button({ text: '添加一条片段', onClick: startCreate }),
    ]));
  }

  // 管理列表
  const listChildren = [];
  if (!loaded) {
    listChildren.push(UI.Text({ text: '加载中…', color: cDim }));
  } else if (!bubbles.length) {
    listChildren.push(UI.Text({ text: '没有可管理的片段。', color: cDim }));
  } else {
    bubbles.forEach(function (item) {
      listChildren.push(UI.Card({
        key: 'row-' + item.id,
        fillMaxWidth: true,
        content: UI.Column({
          fillMaxWidth: true,
          padding: 12,
          spacing: 6,
          content: [
            UI.Row({
              fillMaxWidth: true,
              verticalAlignment: 'center',
              content: [
                UI.Icon({ name: item.icon || 'ChatBubble', size: 18, tint: item.pinned ? cPrimary : cDim }),
                UI.Spacer({ width: 8 }),
                UI.Box({
                  weight: 1,
                  content: [UI.Text({ text: item.title, style: 'titleSmall' })],
                }),
                UI.IconButton({
                  icon: item.pinned ? 'Star' : 'StarOutline',
                  tooltip: item.pinned ? '取消置顶' : '置顶',
                  onClick: function () { togglePin(item); },
                }),
                UI.IconButton({
                  icon: 'KeyboardArrowUp',
                  tooltip: '上移',
                  onClick: function () { move(item, 'up'); },
                }),
                UI.IconButton({
                  icon: 'KeyboardArrowDown',
                  tooltip: '下移',
                  onClick: function () { move(item, 'down'); },
                }),
              ],
            }),
            UI.Text({
              text: ACTION_LABEL[item.action] + (item.category ? ' · ' + item.category : '')
                + '｜' + String(item.content || '').slice(0, 60).replace(/\n/g, ' '),
              style: 'bodySmall',
              color: cDim,
            }),
            UI.Row({
              spacing: 8,
              content: [
                UI.TextButton({ text: '用一下', onClick: function () { fire(item); } }),
                UI.TextButton({ text: '编辑', onClick: function () { startEdit(item); } }),
                UI.TextButton({ text: '删除', onClick: function () { deleteItem(item); } }),
              ],
            }),
          ],
        }),
      }));
    });
  }
  blocks.push(section('管理片段', listChildren));

  // 导入导出
  blocks.push(section('导入导出', [
    UI.Text({
      text: '导出是一份带 format/version 的 JSON，可以直接发给别人；导入按标题去重合并，同 id 覆盖。',
      style: 'bodySmall',
      color: cDim,
    }),
    UI.FlowRow({
      spacing: 8,
      runSpacing: 8,
      fillMaxWidth: true,
      content: [
        UI.Button({ text: '导出 JSON', onClick: exportJson }),
        UI.OutlinedButton({ content: UI.Text({ text: '导入 JSON' }), onClick: importJson }),
        UI.OutlinedButton({ content: UI.Text({ text: '补回内置片段' }), onClick: restoreBuiltins }),
        UI.OutlinedButton({ content: UI.Text({ text: '刷新数据' }), onClick: function () {
          engine.loadData().then(function (saved) { setData(saved); setNotice('已刷新'); });
        } }),
      ],
    }),
  ]));

  blocks.push(section('聊天内嵌气泡条', [
    UI.Text({
      text: '当前：' + (engine.wantsComposer(data.config) ? '已开启' : '已关闭')
        + '。开启后气泡直接贴在聊天输入框上方，不用开页面、不用任何悬浮权限，边聊边点最省事。',
      style: 'bodySmall',
      color: cDim,
    }),
    UI.Text({ text: '开关就是上面的「呈现方式」，选「仅聊天内嵌」或「页面 + 内嵌」。', style: 'bodySmall', color: cDim }),
  ]));

  // 底部说明
  blocks.push(UI.Text({
    text: '数据存在插件空间目录下的 prompt_bubbles/data.json；形态开关重启后保持。',
    style: 'bodySmall',
    color: cDim,
  }));

  return UI.ScrollArea({
    fillMaxSize: true,
    content: UI.Column({
      fillMaxWidth: true,
      padding: 16,
      spacing: 14,
      content: blocks,
    }),
  });
}

module.exports = Page;
module.exports.default = Page;