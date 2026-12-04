/**
 * 聊天输入框上方的气泡条（registerChatComposerSlot / above_input）。
 *
 * 硬性约束：composer 槽必须返回节点，返回 null 会报
 * "compose render must return a node"；不需要显示时返回零高度 Box。
 */
import { BubblesData, defaultData, filterSnippets, wantsComposer , upsertSnippet, emptySnippet } from './core';
import { loadData, saveData, writeDraft } from './storage';
import { runAction, startNewChat } from './actions';
import { ComposeContext } from './host';
import { readContext, callModel, pickFunctionType, splitTitle, SYSTEM_WRITE } from './ai';

/**
 * 出错时的最小占位条。
 * @param ctx 渲染上下文
 * @param message 错误信息
 */
function errorStrip(ctx: ComposeContext, message: string) {
  const { UI } = ctx;
  return UI.Row({
    fillMaxWidth: true,
    padding: 8,
    content: [UI.Text({ text: '气泡条出错：' + message, style: 'labelSmall' })],
  });
}

/**
 * 气泡条屏幕入口。
 * @param ctx 渲染上下文
 */
function ComposerBar(ctx: ComposeContext): unknown {
  try {
    return build(ctx);
  } catch (cause) {
    try {
      ctx.reportError?.(cause);
    } catch {
      /* 忽略 */
    }
    return errorStrip(ctx, cause instanceof Error ? cause.message : String(cause));
  }
}

/**
 * 构建气泡条。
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
  const cSurface = colors.surfaceVariant || '#EEF1F8';
  const cOnSurface = colors.onSurface || '#1B1B1B';

  const [data, setData] = ctx.useState<BubblesData | null>('barData', null);
  const [notice, setNotice] = ctx.useState<string>('barNotice', '');
  const [aiOpen, setAiOpen] = ctx.useState<boolean>('barAiOpen', false);
  const [aiWant, setAiWant] = ctx.useState<string>('barAiWant', '');
  const [aiBusy, setAiBusy] = ctx.useState<boolean>('barAiBusy', false);
  const [aiModel, setAiModel] = ctx.useState<string>('barAiModel', '');
  const [aiDraft, setAiDraft] = ctx.useState<{ title: string; content: string } | null>('barAiDraft', null);

  ctx.useEffect(
    'composer-bootstrap',
    () => {
      loadData()
        .then(saved => setData(saved))
        .catch(() => setData(defaultData()));
      return () => undefined;
    },
    []
  );

  // ttl: notice auto clears after 5s
  ctx.useEffect(
    'composer-notice-ttl',
    () => {
      if (!notice) return () => undefined;
      const timer = setTimeout(() => setNotice(''), 5000);
      return () => clearTimeout(timer);
    },
    [notice]
  );

  // 存档未就绪：零高度占位（不能返回 null）
  if (!data) return UI.Box({ fillMaxWidth: true, height: 0 });

  // 呈现方式未开启内嵌：同样零高度
  if (!wantsComposer(data.config)) return UI.Box({ fillMaxWidth: true, height: 0 });

  /**
   * 执行片段动作并给出提示。
   * @param item 片段
   */
  function fire(item: ReturnType<typeof filterSnippets>[number]): void {
    setNotice('');
    const toast = data ? data.config.showToast !== false : true;
    runAction(item, '', { showToast: toast })
      .then(result => { if (toast) setNotice(result.ok ? result.message : '失败：' + result.message); })
      .catch((cause: unknown) => { if (toast) setNotice('失败：' + (cause instanceof Error ? cause.message : String(cause))); });
  }

  const limit = data.config.composerLimit > 0 ? data.config.composerLimit : 8;
  const snippets = filterSnippets(data, '', '全部', data.config).slice(0, limit);

  /** 新建对话：气泡条左侧的常驻胶囊。 */
  function newChat(): void {
    setNotice('');
    startNewChat()
      .then(result => setNotice(result.ok ? result.message : '失败：' + result.message))
      .catch((cause: unknown) => setNotice('失败：' + (cause instanceof Error ? cause.message : String(cause))));
  }

  /** 是否开启 AI（设置里关掉后连气泡一起隐藏）。 */
  const aiEnabled = data.config.aiEnabled !== false;

  /** 打开「帮我写」面板，顺手探一下当前对话的模型。 */
  function openAi(): void {
    setNotice('');
    setAiDraft(null);
    setAiOpen(true);
    readContext(3)
      .then(found => setAiModel(found.modelName || ''))
      .catch(() => setAiModel(''));
  }

  /** 生成提示词。 */
  function generate(): void {
    const want = String(aiWant || '').trim();
    if (!want || aiBusy) return;
    setAiBusy(true);
    setNotice('');
    const ctxLimit = data ? data.config.aiContextLimit || 10 : 10;
    readContext(ctxLimit)
      .then(async found => {
        const fnType = pickFunctionType(found.modelName);
        const user = found.transcript
          ? '当前对话上下文（仅供参考）：\n' + found.transcript + '\n\n我的需求：' + want
          : '我的需求：' + want;
        const result = await callModel(SYSTEM_WRITE, user, fnType);
        setAiModel(found.modelName || '');
        if (!result.ok) {
          setNotice('生成失败：' + (result.reason || '未知错误'));
          return;
        }
        const parsed = splitTitle(result.text, want.slice(0, 15));
        setAiDraft(parsed);
        setAiOpen(false);
      })
      .catch((cause: unknown) => {
        setNotice('生成失败：' + (cause instanceof Error ? cause.message : String(cause)));
      })
      .then(() => setAiBusy(false));
  }

  /** 把生成结果送去页面编辑（不自动入库）。 */
  function editDraft(): void {
    if (!aiDraft) return;
    const payload = { title: aiDraft.title, content: aiDraft.content };
    writeDraft(payload)
      .then(ok => {
        if (!ok) {
          setNotice('保存失败，请手动复制');
          return;
        }
        setAiDraft(null);
        setNotice('已存入草稿。点侧边栏「提示词气泡」，页面会自动弹出编辑表单');
      })
      .catch(() => setNotice('保存失败，请手动复制'));
  }

  /** 把生成结果复制到剪贴板。 */
  function copyDraft(): void {
    if (!aiDraft) return;
    const text = aiDraft.content || aiDraft.title;
    Tools.System.setClipboardText(text)
      .then(() => setNotice('已复制到剪贴板'))
      .catch(() => setNotice('复制失败'));
  }

  /**
   * 直接存成一条气泡片段（不过页面）。
   */
  function saveDraft(): void {
    if (!aiDraft) return;
    loadData()
      .then(current => {
        const blank = emptySnippet();
        const next = upsertSnippet(current, {
          ...blank,
          title: aiDraft.title,
          content: aiDraft.content,
          category: 'AI 生成',
        });
        return saveData(next).then(() => next);
      })
      .then(next => {
        setData(next);
        setAiDraft(null);
        setNotice('已存入气泡：' + next.snippets.length + ' 条');
      })
      .catch((cause: unknown) => {
        setNotice('保存失败：' + (cause instanceof Error ? cause.message : String(cause)));
      });
  }

  /** ✨ 帮我写气泡（常驻，可在设置里关掉）。 */
  const aiPill = UI.Surface({
    key: 'bar-pill-ai',
    containerColor: cPrimary,
    shape: { type: 'pill' },
    onClick: openAi,
    content: UI.Row({
      verticalAlignment: 'center',
      padding: { start: 10, end: 12, top: 6, bottom: 6 },
      content: [
        UI.Icon({ name: 'AutoAwesome', size: 14, tint: '#FFFFFF' }),
        UI.Spacer({ width: 4 }),
        UI.Text({ text: '帮我写', style: 'labelMedium', color: '#FFFFFF' }),
      ],
    }),
  });

  /** 生成面板。 */
  const aiPanel = aiOpen
    ? UI.Surface({
        key: 'bar-ai-panel',
        containerColor: cSurface,
        content: UI.Column({
          padding: { start: 12, end: 12, top: 10, bottom: 10 },
          spacing: 8,
          content: [
            UI.Text({ text: '✨ 告诉我你想让它干什么', style: 'labelMedium', color: cOnSurface }),
            UI.TextField({
              key: 'bar-ai-input',
              value: aiWant,
              placeholder: '例：帮我看代码有什么问题',
              onValueChange: (value: string) => setAiWant(value),
            }),
            UI.Text({
              text:
                '使用模型：' +
                (aiModel || '本机已配置的功能模型') +
                '｜参考本对话最近 ' +
                (data.config.aiContextLimit || 10) +
                ' 条',
              style: 'labelSmall',
              color: cOnSurface,
            }),
            UI.Row({
              spacing: 8,
              verticalAlignment: 'center',
              content: [
                UI.Button({ text: aiBusy ? '生成中…' : '生成', onClick: aiBusy ? () => undefined : generate }),
                UI.Button({ text: '取消', onClick: () => setAiOpen(false) }),
              ],
            }),
          ],
        }),
      })
    : null;

  /** 生成完的预览卡：可编辑后再入库。 */
  const aiPreview = aiDraft
    ? UI.Surface({
        key: 'bar-ai-preview',
        containerColor: cSurface,
        content: UI.Column({
          padding: { start: 12, end: 12, top: 10, bottom: 10 },
          spacing: 8,
          content: [
            UI.Text({ text: '标题：' + aiDraft.title, style: 'labelMedium', color: cPrimary }),
            UI.Text({ text: aiDraft.content.slice(0, 300), style: 'labelSmall', color: cOnSurface }),
            UI.Row({
              spacing: 8,
              content: [
                UI.Button({ text: '保存到侧边栏', onClick: saveDraft }),
                UI.Button({ text: '复制到剪贴板', onClick: copyDraft }),
                UI.Button({ text: '编辑后保存', onClick: editDraft }),
              ],
            }),
            UI.Row({
              spacing: 8,
              content: [UI.Button({ text: '丢弃', onClick: () => setAiDraft(null) })],
            }),
          ],
        }),
      })
    : null;

  const newChatPill = UI.Surface({
    key: 'bar-pill-newchat',
    containerColor: cSurface,
    shape: { type: 'pill' },
    onClick: newChat,
    content: UI.Row({
      verticalAlignment: 'center',
      padding: { start: 10, end: 12, top: 6, bottom: 6 },
      content: [
        UI.Icon({ name: 'Add', size: 14, tint: cPrimary }),
        UI.Spacer({ width: 4 }),
        UI.Text({ text: '新对话', style: 'labelMedium', color: cPrimary }),
      ],
    }),
  });

  const pills = snippets.map(item =>
    UI.Surface({
      key: 'bar-pill-' + item.id,
      containerColor: cSurface,
      shape: { type: 'pill' },
      onClick: () => fire(item),
      content: UI.Row({
        verticalAlignment: 'center',
        padding: { start: 10, end: 6, top: 6, bottom: 6 },
        content: [
          UI.Icon({ name: item.icon || 'ChatBubble', size: 14, tint: item.pinned ? cPrimary : cOnSurface }),
          UI.Spacer({ width: 5 }),
          UI.Text({ text: item.title, style: 'labelMedium' }),
        ],
      }),
    })
  );

  const rowChildren: unknown[] = [UI.Spacer({ width: 8 })];
  rowChildren.push(
    UI.ScrollArea({
      axis: 'horizontal',
      weight: 1,
      content: UI.Row({ spacing: 6, verticalAlignment: 'center', content: ([newChatPill] as unknown[]).concat(pills, aiEnabled ? [aiPill] : []) }),
    })
  );
  if (notice) {
    rowChildren.push(UI.Text({ text: notice, style: 'labelSmall', color: cPrimary, maxLines: 1 }));
  }
  rowChildren.push(UI.Spacer({ width: 8 }));

  const stack: unknown[] = [
    UI.Row({
      fillMaxWidth: true,
      verticalAlignment: 'center',
      padding: { top: 6, bottom: 6 },
      content: rowChildren,
    }),
  ];
  if (aiEnabled && aiPanel) stack.push(aiPanel);
  if (aiEnabled && aiPreview) stack.push(aiPreview);
  return UI.Box({ fillMaxWidth: true, content: stack });
}

export default ComposerBar;
export { ComposerBar };