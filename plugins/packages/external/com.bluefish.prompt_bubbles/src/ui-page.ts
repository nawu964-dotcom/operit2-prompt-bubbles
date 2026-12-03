/**
 * 管理页面：预览气泡排 + 搜索过滤 + 增删改 + 导入导出。
 *
 * 硬性约束：图标只用 Material PascalCase；容器子节点一律走 content 数组。
 */
import {
  BubblesData,
  Snippet,
  defaultData,
  emptySnippet,
  filterSnippets,
  categoriesOf,
  removeSnippet,
  setPinned,
  moveSnippet,
  upsertSnippet,
  updateConfig,
  exportPayload,
  importPayload,
  builtinSnippets,
  normalizeData,
  wantsComposer,
  wantsPage,
  MODES,
  ACTIONS,
} from './core';
import { loadData, saveData, readText } from './storage';
import { runAction, currentChatId, startNewChat } from './actions';
import { ComposeContext } from './host';

const ACTION_LABEL: Record<string, string> = { copy: '复制', insert: '插入', send: '发送' };
const ICON_CHOICES = [
  'ChatBubble', 'Description', 'Build', 'Person', 'Star', 'Send',
  'Search', 'Settings', 'Lightbulb', 'Terminal', 'Bookmark', 'Code',
];

/**
 * 出错兜底界面。
 * @param ctx 渲染上下文
 * @param message 错误信息
 */
function errorScreen(ctx: ComposeContext, message: string) {
  const { UI } = ctx;
  return UI.ScrollArea({
    fillMaxSize: true,
    content: UI.Column({
      fillMaxWidth: true,
      padding: 20,
      spacing: 12,
      content: [
        UI.Text({ text: '提示词气泡崩了', style: 'titleLarge' }),
        UI.Text({ text: String(message || '未知错误') }),
        UI.Text({ text: '把这段文字发回给作者就能定位问题。' }),
      ],
    }),
  });
}

/**
 * 页面屏幕入口。
 * @param ctx 渲染上下文
 */
function Page(ctx: ComposeContext): unknown {
  try {
    return build(ctx);
  } catch (cause) {
    try {
      ctx.reportError?.(cause);
    } catch {
      /* 忽略 */
    }
    return errorScreen(ctx, cause instanceof Error ? cause.stack || cause.message : String(cause));
  }
}

/**
 * 构建页面。
 * @param ctx 渲染上下文
 */
function build(ctx: ComposeContext): unknown {
  const { UI } = ctx;
  let colors: Record<string, string> = {};
  try {
    colors = (ctx.MaterialTheme && ctx.MaterialTheme.colorScheme) || {};
  } catch {
    colors = {};
  }
  const cPrimary = colors.primary || '#3F6FD8';
  const cDim = colors.onSurfaceVariant || '#6B6B6B';
  const cError = colors.error || '#C5392F';
  const cSurface = colors.surfaceVariant || '#EEF1F8';
  const cOnSurface = colors.onSurface || '#1B1B1B';

  const [data, setData] = ctx.useState<BubblesData>('data', defaultData());
  const [, setLoaded] = ctx.useState<boolean>('loaded', false);
  const [query, setQuery] = ctx.useState<string>('query', '');
  const [category, setCategory] = ctx.useState<string>('category', '全部');
  const [editing, setEditing] = ctx.useState<string>('editing', '');
  const [form, setForm] = ctx.useState<Snippet>('form', emptySnippet());
  const [notice, setNotice] = ctx.useState<string>('notice', '');
  const [error, setError] = ctx.useState<string>('error', '');
  const [chatId, setChatId] = ctx.useState<string>('chatId', '');

  // ttl: notice / error auto clear after 5s
  ctx.useEffect(
    'notice-ttl',
    () => {
      if (!notice && !error) return () => undefined;
      const timer = setTimeout(() => {
        setNotice('');
        setError('');
      }, 5000);
      return () => clearTimeout(timer);
    },
    [notice, error]
  );

  ctx.useEffect(
    'bootstrap',
    () => {
      loadData()
        .then(saved => {
          setData(saved);
          setLoaded(true);
        })
        .catch(() => setLoaded(true));
      currentChatId()
        .then(id => setChatId(id))
        .catch(() => setChatId(''));
      return () => undefined;
    },
    []
  );

  /**
   * 写存档并给一句提示。
   * @param next 新存档
   * @param hint 提示语
   */
  function persist(next: BubblesData, hint?: string): void {
    setData(next);
    saveData(next)
      .then(() => {
        if (hint) setNotice(hint);
      })
      .catch((cause: unknown) => {
        setError('保存失败：' + (cause instanceof Error ? cause.message : String(cause)));
      });
  }

  /**
   * 执行一个片段。
   * @param item 片段
   */
  function fire(item: Snippet): void {
    setNotice('');
    setError('');
    currentChatId()
      .then(id => {
        setChatId(id);
        return runAction(item, id, { showToast: false });
      })
      .then(result => {
        if (result.ok) setNotice(result.message);
        else setError(result.message);
      })
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : String(cause));
      });
  }

  /** 新建片段。 */
  function startCreate(): void {
    setEditing('new');
    setForm(emptySnippet());
    setError('');
    setNotice('');
  }

  /**
   * 编辑片段。
   * @param item 片段
   */
  function startEdit(item: Snippet): void {
    setEditing(item.id);
    setForm({ ...item });
    setError('');
    setNotice('');
  }

  /** 取消编辑。 */
  function cancelEdit(): void {
    setEditing('');
    setForm(emptySnippet());
  }

  /** 提交表单。 */
  function submitForm(): void {
    const title = String(form.title || '').trim();
    if (!title) {
      setError('标题不能空着，不然气泡上看不出是什么');
      return;
    }
    persist(upsertSnippet(data, form), '已保存：' + title);
    cancelEdit();
  }

  /**
   * 删除片段。
   * @param item 片段
   */
  function deleteItem(item: Snippet): void {
    persist(removeSnippet(data, item.id), '已删除：' + item.title);
    if (editing === item.id) cancelEdit();
  }

  /**
   * 切换置顶。
   * @param item 片段
   */
  function togglePin(item: Snippet): void {
    persist(setPinned(data, item.id, !item.pinned), item.pinned ? '已取消置顶' : '已置顶');
  }

  /**
   * 切换呈现方式。
   * @param mode 方式 id
   */
  function switchMode(mode: string): void {
    const picked = MODES.filter(item => item.id === mode)[0];
    if (!picked) return;
    setError('');
    persist(updateConfig(data, { mode: picked.id }), '已切到「' + picked.label + '」');
  }

  /** 导出 JSON。 */
  /** 一键新建对话并切过去。 */
  function newChat(): void {
    setNotice('');
    setError('');
    startNewChat()
      .then(result => {
        if (result.ok) {
          setNotice(result.message);
          currentChatId()
            .then(id => setChatId(id))
            .catch(() => setChatId(''));
        } else {
          setError(result.message);
        }
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)));
  }

  function doExport(): void {
    const content = exportPayload(data);
    const saver = ctx.saveFile;
    if (!saver) {
      setError('宿主不支持保存文件，已改为复制到剪贴板');
      ToolPkg.ipc.call('prompt_bubbles.copy_json', { content }).catch(() => undefined);
      return;
    }
    saver({
      suggestedName: 'prompt-bubbles.json',
      content,
      mimeType: 'application/json',
      extensions: ['json'],
    })
      .then(saved => {
        if (saved && saved.cancelled) setNotice('取消导出了');
        else setNotice('已导出：' + ((saved && saved.path) || 'prompt-bubbles.json'));
      })
      .catch((cause: unknown) => setError('导出失败：' + (cause instanceof Error ? cause.message : String(cause))));
  }

  /** 导入 JSON。 */
  function doImport(): void {
    const picker = ctx.openFilePicker;
    if (!picker) {
      setError('宿主不支持选择文件，无法导入');
      return;
    }
    picker({ picker: 'document', mimeTypes: ['application/json'] })
      .then(picked => {
        const file = picked && picked.files && picked.files[0];
        if (!file || !file.path) {
          setNotice('没有选文件');
          return null;
        }
        return readText(file.path).then(text => {
          const result = importPayload(data, text, 'merge');
          setData(result.data);
          return saveData(result.data).then(() => setNotice('已导入 ' + result.count + ' 条片段'));
        });
      })
      .catch((cause: unknown) => setError('导入失败：' + (cause instanceof Error ? cause.message : String(cause))));
  }

  /** 补回内置片段。 */
  function restoreBuiltins(): void {
    const next = normalizeData(data);
    let added = 0;
    builtinSnippets().forEach(item => {
      if (next.snippets.some(row => row.title === item.title)) return;
      next.snippets.push(item);
      added += 1;
    });
    persist(next, added ? '补回 ' + added + ' 条内置片段' : '内置片段都在，不用补');
  }

  /**
   * 生成一个分区卡片。
   * @param title 标题
   * @param children 子节点
   */
  function section(title: string, children: unknown[]): unknown {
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

  /**
   * 生成一个胶囊气泡。
   * @param item 片段
   */
  function pill(item: Snippet): unknown {
    const accent = item.pinned ? cPrimary : cOnSurface;
    return UI.Surface({
      key: 'pill-' + item.id,
      containerColor: cSurface,
      shape: { type: 'pill' },
      onClick: () => fire(item),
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
        ],
      }),
    });
  }

  const blocks: unknown[] = [];

  // 标题
  blocks.push(
    UI.Row({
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
    })
  );

  // 气泡排
  const bubbles = filterSnippets(data, query, category, data.config);
  const bubbleChildren: unknown[] = [];
  if (!bubbles.length) {
    bubbleChildren.push(
      UI.Text({
        text: data.snippets.length ? '这组里没匹配到气泡，换个搜索词试试。' : '还没有片段，下面添加第一条。',
        color: cDim,
      })
    );
  } else {
    bubbleChildren.push(
      UI.FlowRow({ spacing: 8, runSpacing: 8, fillMaxWidth: true, content: bubbles.map(pill) })
    );
  }
  bubbleChildren.push(
    UI.Text({
      text:
        '共 ' + bubbles.length + ' / ' + data.snippets.length + ' 条气泡' +
        (chatId ? '｜当前对话已就绪' : '｜没有活动对话，发送会不可用'),
      style: 'bodySmall',
      color: cDim,
    })
  );
  blocks.push(section('点一下就用', bubbleChildren));

  // 提示条
  if (notice) {
    blocks.push(
      UI.Card({
        fillMaxWidth: true,
        content: UI.Column({ padding: 12, content: [UI.Text({ text: notice, color: cPrimary, style: 'bodyMedium' })] }),
      })
    );
  }
  if (error) {
    blocks.push(
      UI.Card({
        fillMaxWidth: true,
        content: UI.Column({ padding: 12, content: [UI.Text({ text: error, color: cError, style: 'bodyMedium' })] }),
      })
    );
  }

  // 呈现方式
  const modeButtons = MODES.map(mode => {
    const active = data.config.mode === mode.id;
    const onPick = () => switchMode(mode.id);
    return active
      ? UI.Button({ text: mode.label, onClick: onPick })
      : UI.OutlinedButton({ content: UI.Text({ text: mode.label }), onClick: onPick });
  });
  blocks.push(
    section('呈现方式', [
      UI.FlowRow({ spacing: 8, runSpacing: 8, fillMaxWidth: true, content: modeButtons }),
      UI.Text({
        text: '页面：侧边栏打开管理区。聊天内嵌：气泡条贴在输入框上方，无需任何权限。',
        style: 'bodySmall',
        color: cDim,
      }),
      UI.Row({
        spacing: 10,
        verticalAlignment: 'center',
        content: [
          UI.Switch({
            checked: data.config.keepPinnedFirst,
            onCheckedChange: (value: boolean) =>
              persist(updateConfig(data, { keepPinnedFirst: value }), value ? '置顶优先' : '按手工顺序排'),
          }),
          UI.Text({ text: '置顶片段排在最前', style: 'bodyMedium' }),
        ],
      }),
      UI.Row({
        spacing: 10,
        verticalAlignment: 'center',
        content: [
          UI.Switch({
            checked: data.config.showToast !== false,
            onCheckedChange: (value: boolean) =>
              persist(
                updateConfig(data, { showToast: value }),
                value ? '已开启状态提示' : '已关闭状态提示'
              ),
          }),
          UI.Text({ text: '插入时直接填进聊天输入框', style: 'bodyMedium' }),
        ],
      }),
      UI.Text({
        text:
          '开着：点气泡后在气泡条右侧显示一条状态提示，五秒后自动消失。关掉则不弹任何提示。',
        style: 'bodySmall',
        color: cDim,
      }),
      UI.Row({
        spacing: 10,
        verticalAlignment: 'center',
        content: [
          UI.Button({ text: '一键新建对话', onClick: newChat }),
          UI.Spacer({ width: 6 }),
          UI.Text({ text: '不用回主页去点加号', style: 'bodySmall', color: cDim }),
        ],
      }),
      UI.Text({
        text:
          '当前：页面 ' + (wantsPage(data.config) ? '开' : '关') +
          '｜聊天内嵌 ' + (wantsComposer(data.config) ? '开' : '关'),
        style: 'bodySmall',
        color: cPrimary,
      }),
    ])
  );

  // 搜索
  const catList = ['全部'].concat(categoriesOf(data));
  const catChips = catList.map(name =>
    name === category
      ? UI.Button({ text: name, onClick: () => setCategory(name) })
      : UI.OutlinedButton({ content: UI.Text({ text: name }), onClick: () => setCategory(name) })
  );
  blocks.push(
    section('搜索过滤', [
      UI.TextField({
        label: '搜索标题 / 分类 / 内容',
        placeholder: '输入关键字，气泡会实时筛',
        value: query,
        onValueChange: setQuery,
        singleLine: true,
        fillMaxWidth: true,
      }),
      UI.FlowRow({ spacing: 8, runSpacing: 8, fillMaxWidth: true, content: catChips }),
    ])
  );

  // 编辑器
  if (editing) {
    const actionChips = ACTIONS.map(act =>
      act.id === form.action
        ? UI.Button({ text: act.label, onClick: () => setForm({ ...form, action: act.id }) })
        : UI.OutlinedButton({
            content: UI.Text({ text: act.label }),
            onClick: () => setForm({ ...form, action: act.id }),
          })
    );
    const iconChips = ICON_CHOICES.map(name =>
      name === (form.icon || 'ChatBubble')
        ? UI.Button({ text: name, onClick: () => setForm({ ...form, icon: name }) })
        : UI.OutlinedButton({
            content: UI.Text({ text: name }),
            onClick: () => setForm({ ...form, icon: name }),
          })
    );
    blocks.push(
      section(editing === 'new' ? '新增片段' : '编辑片段', [
        UI.TextField({
          label: '标题（气泡上显示这个）',
          value: form.title,
          onValueChange: (value: string) => setForm({ ...form, title: value }),
          singleLine: true,
          fillMaxWidth: true,
        }),
        UI.TextField({
          label: '内容（要复制 / 发送的正文）',
          value: form.content,
          onValueChange: (value: string) => setForm({ ...form, content: value }),
          minLines: 4,
          maxLines: 12,
          fillMaxWidth: true,
        }),
        UI.TextField({
          label: '分类（可留空）',
          value: form.category,
          onValueChange: (value: string) => setForm({ ...form, category: value }),
          singleLine: true,
          fillMaxWidth: true,
        }),
        UI.Text({ text: '点一下做什么', style: 'labelLarge' }),
        UI.FlowRow({ spacing: 8, runSpacing: 8, fillMaxWidth: true, content: actionChips }),
        UI.Text({ text: '图标', style: 'labelLarge' }),
        UI.FlowRow({ spacing: 8, runSpacing: 8, fillMaxWidth: true, content: iconChips }),
        UI.Row({
          spacing: 10,
          verticalAlignment: 'center',
          content: [
            UI.Switch({
              checked: form.pinned,
              onCheckedChange: (value: boolean) => setForm({ ...form, pinned: value }),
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
      ])
    );
  } else {
    blocks.push(section('新增', [UI.Button({ text: '添加一条片段', onClick: startCreate })]));
  }

  // 管理列表
  const listChildren: unknown[] = [];
  if (!bubbles.length) {
    listChildren.push(UI.Text({ text: '没有可管理的片段。', color: cDim }));
  } else {
    bubbles.forEach(item => {
      listChildren.push(
        UI.Card({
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
                  UI.Box({ weight: 1, content: [UI.Text({ text: item.title, style: 'titleSmall' })] }),
                  UI.IconButton({
                    icon: item.pinned ? 'Star' : 'StarOutline',
                    tooltip: item.pinned ? '取消置顶' : '置顶',
                    onClick: () => togglePin(item),
                  }),
                  UI.IconButton({
                    icon: 'KeyboardArrowUp',
                    tooltip: '上移',
                    onClick: () => persist(moveSnippet(data, item.id, 'up'), '上移了一位'),
                  }),
                  UI.IconButton({
                    icon: 'KeyboardArrowDown',
                    tooltip: '下移',
                    onClick: () => persist(moveSnippet(data, item.id, 'down'), '下移了一位'),
                  }),
                ],
              }),
              UI.Text({
                text:
                  ACTION_LABEL[item.action] + (item.category ? ' · ' + item.category : '') +
                  '｜' + String(item.content || '').slice(0, 60).replace(/\n/g, ' '),
                style: 'bodySmall',
                color: cDim,
              }),
              UI.Row({
                spacing: 8,
                content: [
                  UI.TextButton({ text: '用一下', onClick: () => fire(item) }),
                  UI.TextButton({ text: '编辑', onClick: () => startEdit(item) }),
                  UI.TextButton({ text: '删除', onClick: () => deleteItem(item) }),
                ],
              }),
            ],
          }),
        })
      );
    });
  }
  blocks.push(section('管理片段', listChildren));

  // 导入导出
  blocks.push(
    section('导入导出', [
      UI.Text({
        text: '导出是一份带 format/version 的 JSON，可直接分享；导入按标题去重合并，同 id 覆盖。',
        style: 'bodySmall',
        color: cDim,
      }),
      UI.FlowRow({
        spacing: 8,
        runSpacing: 8,
        fillMaxWidth: true,
        content: [
          UI.Button({ text: '导出 JSON', onClick: doExport }),
          UI.OutlinedButton({ content: UI.Text({ text: '导入 JSON' }), onClick: doImport }),
          UI.OutlinedButton({ content: UI.Text({ text: '补回内置片段' }), onClick: restoreBuiltins }),
          UI.OutlinedButton({
            content: UI.Text({ text: '刷新数据' }),
            onClick: () => loadData().then(saved => setData(saved)),
          }),
        ],
      }),
    ])
  );

  blocks.push(
    UI.Text({
      text: '数据存在插件空间目录下的 prompt_bubbles/data.json；呈现方式重启后保持。',
      style: 'bodySmall',
      color: cDim,
    })
  );

  return UI.ScrollArea({
    fillMaxSize: true,
    content: UI.Column({ fillMaxWidth: true, padding: 16, spacing: 14, content: blocks }),
  });
}

export default Page;
export { Page };