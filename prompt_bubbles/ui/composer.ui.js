/**
 * 聊天输入框上方的气泡条（registerChatComposerSlot: 'above_input'）。
 *
 * 这是「形态 C」：不用开页面、不用悬浮窗权限，气泡就贴在聊天的输入框上方，
 * 边聊边点最顺手。点气泡按片段自己的动作执行（复制 / 插入 / 发送）。
 *
 * 约定：
 *  - 图标只用 Material PascalCase（lucide kebab-case 会让渲染树整体丢失）
 *  - 容器子节点一律走 content 数组
 *  - 收起状态记在存档里，条子高度压到一行
 */
const engine = require('../shared/engine.js');

const ACTION_LABEL = { copy: '复制', insert: '插入', send: '发送' };

function errorStrip(ctx, message) {
  const { UI } = ctx;
  return UI.Row({
    fillMaxWidth: true,
    padding: 8,
    content: [UI.Text({ text: '气泡条出错：' + message, style: 'labelSmall' })],
  });
}

function ComposerBar(ctx) {
  try {
    return build(ctx);
  } catch (cause) {
    try { ctx.reportError(cause); } catch (ignored) { /* 忽略 */ }
    return errorStrip(ctx, (cause && cause.message) || String(cause));
  }
}

function build(ctx) {
  const { UI } = ctx;
  let colors = {};
  try { colors = ctx.MaterialTheme.colorScheme || {}; } catch (ignored) { colors = {}; }
  const cPrimary = colors.primary || '#3F6FD8';
  const cDim = colors.onSurfaceVariant || '#6B6B6B';
  const cSurface = colors.surfaceVariant || '#EEF1F8';
  const cOnSurface = colors.onSurface || '#1B1B1B';

  const dataState = ctx.useState('barData', null);
  const data = dataState[0];
  const setData = dataState[1];

  const noticeState = ctx.useState('barNotice', '');
  const notice = noticeState[0];
  const setNotice = noticeState[1];

  ctx.useEffect('composer-bootstrap', function () {
    engine.loadData().then(function (saved) { setData(saved); }).catch(function () { setData(engine.defaultData()); });
    return function () { /* noop */ };
  }, []);

  // composer 槽必须返回节点，返回 null 会报 "compose render must return a node"。
  // 未加载 / 开关关闭时返回零高度空 Box，视觉上不占位。
  if (!data) return UI.Box({ fillMaxWidth: true, height: 0 });

  function fire(item) {
    setNotice('');
    engine.runAction(item, '').then(function (result) {
      setNotice(result.ok ? result.message : '失败：' + result.message);
    }).catch(function (cause) {
      setNotice('失败：' + String(cause && cause.message ? cause.message : cause));
    });
  }

  // 呈现方式由 config.mode 决定（composer / both 才显示）
  if (!engine.wantsComposer(data.config)) return UI.Box({ fillMaxWidth: true, height: 0 });

  const snippets = engine.filterSnippets(data, '', '全部', data.config).slice(0, 12);
  const pills = snippets.map(function (item) {
    return UI.Surface({
      key: 'bar-pill-' + item.id,
      containerColor: cSurface,
      shape: { type: 'pill' },
      onClick: function () { fire(item); },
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
    });
  });

  const rowChildren = [];
  rowChildren.push(UI.Spacer({ width: 8 }));
  rowChildren.push(UI.ScrollArea({
    axis: 'horizontal',
    weight: 1,
    content: UI.Row({ spacing: 6, verticalAlignment: 'center', content: pills }),
  }));
  if (notice) {
    rowChildren.push(UI.Text({ text: notice, style: 'labelSmall', color: cPrimary, maxLines: 1 }));
  }
  rowChildren.push(UI.Spacer({ width: 8 }));

  return UI.Box({
    fillMaxWidth: true,
    content: [UI.Row({
      fillMaxWidth: true,
      verticalAlignment: 'center',
      padding: { top: 6, bottom: 6 },
      content: rowChildren,
    })],
  });
}

module.exports = ComposerBar;
module.exports.default = ComposerBar;