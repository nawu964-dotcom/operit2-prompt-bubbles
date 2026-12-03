/**
 * 片段动作执行：复制 / 插入 / 发送。
 *
 * 三个动作都有降级路径：插入通道不可用则回落剪贴板，发送无活动对话则明确报错。
 */
import { Snippet, SnippetAction } from './core';

/** IPC 频道：UI 上下文 → main 上下文暂存待插入文本。 */
export const IPC_PENDING = 'prompt_bubbles.set_pending';

/** 动作执行结果。 */
export interface ActionResult {
  ok: boolean;
  message: string;
}

/** runAction 的可选参数。 */
export interface RunOptions {
  /** 是否显示动作结果提示（设置里可关）。 */
  showToast?: boolean;
}

/** 无障碍树里找到的输入框信息。 */

/**
 * 新建一个对话并切过去。
 * @returns 执行结果
 */
export async function startNewChat(): Promise<ActionResult> {
  try {
    const created = await Tools.Chat.createNew({ setAsCurrentChat: true });
    const id = String((created && created.chatId) || '').trim();
    return { ok: true, message: id ? '已新建对话' : '已新建对话（未拿到 id）' };
  } catch (cause) {
    return { ok: false, message: '新建对话失败：' + (cause instanceof Error ? cause.message : String(cause)) };
  }
}

/**
 * 取当前活动对话 id。
 * @returns 对话 id，取不到返回空串
 */
export async function currentChatId(): Promise<string> {
  try {
    const list = await Tools.Chat.listAll();
    return String((list && list.currentChatId) || '').trim();
  } catch {
    return '';
  }
}

/**
 * 执行一个片段的动作。
 * @param snippet 片段
 * @param chatId 目标对话 id（可省略，省略时自动取当前对话）
 * @returns 执行结果
 */
export async function runAction(snippet: Snippet, chatId?: string, options?: RunOptions): Promise<ActionResult> {
  const action: SnippetAction = snippet && snippet.action ? snippet.action : 'copy';
  void options;
  const text = String((snippet && snippet.content) || '');
  const title = String((snippet && snippet.title) || '');
  if (!text.trim()) return { ok: false, message: '片段内容是空的' };

  if (action === 'copy') {
    await Tools.System.setClipboardText(text);
    return { ok: true, message: '已复制：' + title };
  }

  if (action === 'insert') {
    try {
      await ToolPkg.ipc.call(IPC_PENDING, { text });
      return { ok: true, message: '已暂存，点一下输入框就会填入' };
    } catch {
      await Tools.System.setClipboardText(text);
      return { ok: true, message: '已复制：' + title };
    }
  }
  const target = String(chatId || '').trim() || (await currentChatId());
  if (!target) return { ok: false, message: '没有当前对话，无法直接发送' };

  const request = {
    kind: 'submit',
    chatId: target,
    runtime: 'main',
    input: { text, attachments: [], replyToMessageTimestamp: null },
    turn: { kind: 'execute' },
    notifyReply: false,
  };

  // sendMessage 会等到真实回执才 resolve，这里不阻塞界面
  Promise.resolve()
    .then(() => Tools.Chat.sendMessage(request))
    .catch(() => {
      /* 发送失败不影响界面 */
    });

  return { ok: true, message: '已发送：' + title };
}