"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.IPC_PENDING = void 0;
exports.startNewChat = startNewChat;
exports.currentChatId = currentChatId;
exports.currentChatTitle = currentChatTitle;
exports.runAction = runAction;
/** IPC 频道：UI 上下文 → main 上下文暂存待插入文本。 */
exports.IPC_PENDING = 'prompt_bubbles.set_pending';
/**
 * 新建一个对话并切过去。
 * @returns 执行结果
 */
async function startNewChat() {
    try {
        const created = await Tools.Chat.createNew({ setAsCurrentChat: true });
        const id = String((created && created.chatId) || '').trim();
        return { ok: true, message: id ? '已新建对话' : '已新建对话（未拿到 id）' };
    }
    catch (cause) {
        return { ok: false, message: '新建对话失败：' + (cause instanceof Error ? cause.message : String(cause)) };
    }
}
/**
 * 取当前活动对话 id。
 * @returns 对话 id，取不到返回空串
 */
async function currentChatId() {
    try {
        const list = await Tools.Chat.listAll();
        return String((list && list.currentChatId) || '').trim();
    }
    catch {
        return '';
    }
}
/**
 * 取当前活动对话的标题。
 * 取不到时返回空串，绝不抛错。
 * @returns 对话标题；取不到返回 ''
 */
async function currentChatTitle() {
    try {
        const list = await Tools.Chat.listAll();
        if (!list)
            return '';
        const chats = Array.isArray(list.chats) ? list.chats : [];
        const id = String((list && list.currentChatId) || '').trim();
        if (id) {
            const byId = chats.find(row => row && row.id === id);
            if (byId) {
                const title = typeof byId.title === 'string' ? byId.title.trim() : '';
                return title;
            }
        }
        const current = chats.find(row => row && row.isCurrent === true);
        if (!current)
            return '';
        return typeof current.title === 'string' ? String(current.title).trim() : '';
    }
    catch {
        return '';
    }
}
/**
 * 执行一个片段的动作。
 *
 * 「发送」会等真实回执：失败就返回 ok=false，由调用方显示错误。
 * 1.2.1 之前这里是 fire-and-forget + 空 catch，界面已经提示「已发送」
 * 却没人知道其实失败了——那属于假成功，现在改掉。
 * @param snippet 片段
 * @param chatId 目标对话 id（可省略，省略时自动取当前对话）
 * @param text 实际要用的正文（可省略，默认用片段内容；用于占位符替换后的文本）
 * @returns 执行结果
 */
async function runAction(snippet, chatId, text) {
    const action = snippet && snippet.action ? snippet.action : 'copy';
    const body = text === undefined ? String((snippet && snippet.content) || '') : String(text);
    const title = String((snippet && snippet.title) || '');
    if (!body.trim())
        return { ok: false, message: '片段内容是空的' };
    if (action === 'copy') {
        try {
            await Tools.System.setClipboardText(body);
            return { ok: true, message: '已复制：' + title };
        }
        catch (cause) {
            return { ok: false, message: '复制失败：' + (cause instanceof Error ? cause.message : String(cause)) };
        }
    }
    if (action === 'insert') {
        try {
            await ToolPkg.ipc.call(exports.IPC_PENDING, { text: body });
            return { ok: true, message: '已暂存，60 秒内点一下输入框就会填入' };
        }
        catch {
            try {
                await Tools.System.setClipboardText(body);
                return { ok: true, message: '插入通道不可用，已复制：' + title };
            }
            catch (cause) {
                return { ok: false, message: '插入失败：' + (cause instanceof Error ? cause.message : String(cause)) };
            }
        }
    }
    const target = String(chatId || '').trim() || (await currentChatId());
    if (!target)
        return { ok: false, message: '没有当前对话，无法直接发送' };
    const request = {
        kind: 'submit',
        chatId: target,
        runtime: 'main',
        input: { text: body, attachments: [], replyToMessageTimestamp: null },
        turn: { kind: 'execute' },
        notifyReply: false,
    };
    // 等真实回执，失败如实上报，不再让界面显示假成功
    try {
        await Tools.Chat.sendMessage(request);
        return { ok: true, message: '已发送：' + title };
    }
    catch (cause) {
        return { ok: false, message: '发送失败：' + (cause instanceof Error ? cause.message : String(cause)) };
    }
}
