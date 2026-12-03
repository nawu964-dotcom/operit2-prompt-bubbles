/**
 * 聊天输入框上方的气泡条（registerChatComposerSlot / above_input）。
 *
 * 硬性约束：composer 槽必须返回节点，返回 null 会报
 * "compose render must return a node"；不需要显示时返回零高度 Box。
 */
import { BubblesData, defaultData, filterSnippets, wantsComposer } from './core';
import { loadData } from './storage';
import { runAction } from './actions';
import { ComposeContext } from './host';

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
  const cDim = colors.onSurfaceVariant || '#6B6B6B';
  const cSurface = colors.surfaceVariant || '#EEF1F8';
  const cOnSurface = colors.onSurface || '#1B1B1B';

  const [data, setData] = ctx.useState<BubblesData | null>('barData', null);
  const [notice, setNotice] = ctx.useState<string>('barNotice', '');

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
    runAction(item, '')
      .then(result => setNotice(result.ok ? result.message : '失败：' + result.message))
      .catch((cause: unknown) => setNotice('失败：' + (cause instanceof Error ? cause.message : String(cause))));
  }

  const limit = data.config.composerLimit > 0 ? data.config.composerLimit : 8;
  const snippets = filterSnippets(data, '', '全部', data.config).slice(0, limit);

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
          UI.Spacer({ width: 5 }),
          UI.Icon({ name: 'Mic', size: 11, tint: cDim }),
        ],
      }),
    })
  );

  const rowChildren: unknown[] = [UI.Spacer({ width: 8 })];
  rowChildren.push(
    UI.ScrollArea({
      axis: 'horizontal',
      weight: 1,
      content: UI.Row({ spacing: 6, verticalAlignment: 'center', content: pills }),
    })
  );
  if (notice) {
    rowChildren.push(UI.Text({ text: notice, style: 'labelSmall', color: cPrimary, maxLines: 1 }));
  }
  rowChildren.push(UI.Spacer({ width: 8 }));

  return UI.Box({
    fillMaxWidth: true,
    content: [
      UI.Row({
        fillMaxWidth: true,
        verticalAlignment: 'center',
        padding: { top: 6, bottom: 6 },
        content: rowChildren,
      }),
    ],
  });
}

export default ComposerBar;
export { ComposerBar };