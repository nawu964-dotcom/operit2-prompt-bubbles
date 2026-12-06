"use strict";
/**
 * AI 辅助：调用宿主已配置的功能模型，做「帮我写」与「批量优化」。
 *
 * 关键约束（已从宿主 SDK 与官方插件源码核实）：
 * 1. Tools.Chat.call 只接受 functionType，无法直接指定 modelId。
 *    所以「使用本窗口模型」是近似实现：读对话消息里的 modelName，
 *    选一个绑定了同款模型的 functionType 去调。
 * 2. turns[].kind 必须是大写：SYSTEM / USER / ASSISTANT。
 * 3. 返回 result.text 是干净文本；finishReason === 'tool_call' 要当失败处理。
 * 4. recordTokenUsage 传 false，避免污染用户的用量统计。
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.SYSTEM_OPTIMIZE = exports.SYSTEM_WRITE = exports.AI_FUNCTION_TYPES = void 0;
exports.readContext = readContext;
exports.pickFunctionType = pickFunctionType;
exports.callModel = callModel;
exports.callModelAuto = callModelAuto;
exports.splitTitle = splitTitle;
/** 允许用来跑 AI 生成的功能位，按偏好排序。 */
exports.AI_FUNCTION_TYPES = ['TITLE_GENERATION', 'SUMMARY', 'TRANSLATION'];
/** 单次生成的超时时间（毫秒）。 */
const CALL_TIMEOUT_MS = 20000;
/** 喂给模型的最大上下文字数。 */
const MAX_CONTEXT_CHARS = 6000;
/** 每条消息截断长度。 */
const MAX_MESSAGE_CHARS = 500;
/**
 * 从当前对话读取上下文，同时探测它用的模型。
 * @param limit 取最近多少条
 * @returns 上下文；无对话时 chatId 为空
 */
async function readContext(limit = 10) {
    const empty = { chatId: '', modelName: '', provider: '', transcript: '', count: 0 };
    try {
        const list = await Tools.Chat.listAll();
        const chatId = (list && list.currentChatId) || '';
        if (!chatId)
            return empty;
        const page = await Tools.Chat.getMessages(chatId, { limit, order: 'desc' });
        const rows = (page && page.messages) || [];
        if (!rows.length)
            return { ...empty, chatId };
        // getMessages 是倒序，反转成时间正序
        const ordered = rows.slice().reverse();
        const lines = [];
        for (const item of ordered) {
            const sender = String((item && item.sender) || 'unknown');
            if (sender === 'system')
                continue;
            const body = String((item && item.content) || '').replace(/\s+/g, ' ').trim();
            if (!body)
                continue;
            const clipped = body.length > MAX_MESSAGE_CHARS ? body.slice(0, MAX_MESSAGE_CHARS) + '…' : body;
            lines.push('[' + sender + '] ' + clipped);
        }
        let transcript = lines.join('\n');
        if (transcript.length > MAX_CONTEXT_CHARS) {
            transcript = transcript.slice(transcript.length - MAX_CONTEXT_CHARS);
        }
        // 探测模型：取最后一条带 modelName 的消息
        let modelName = '';
        let provider = '';
        for (let i = rows.length - 1; i >= 0; i -= 1) {
            const item = rows[i];
            if (item && item.modelName) {
                modelName = String(item.modelName);
                provider = String(item.provider || '');
                break;
            }
        }
        return { chatId, modelName, provider, transcript, count: lines.length };
    }
    catch {
        return empty;
    }
}
/**
 * 按偏好顺序挑一个功能位去试。
 *
 * 宿主没有「列功能位绑定」的公开接口，也没有「指定 modelId」的入口，
 * 所以这里只能按固定优先级回落，界面如实显示实际成功的功能位。
 * @param prefer 优先尝试的功能位
 * @returns 实际使用的功能位
 */
function pickFunctionType(prefer) {
    return exports.AI_FUNCTION_TYPES.indexOf(prefer) >= 0 ? prefer : exports.AI_FUNCTION_TYPES[0];
}
/** 把 Promise 包一层超时。 */
function withTimeout(task, ms) {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('模型响应超时（' + Math.round(ms / 1000) + ' 秒）')), ms);
        task.then(value => {
            clearTimeout(timer);
            resolve(value);
        }, cause => {
            clearTimeout(timer);
            reject(cause);
        });
    });
}
/**
 * 调用模型。
 * @param system 系统提示词
 * @param user 用户内容
 * @param functionType 功能位
 * @returns 生成结果
 */
async function callModel(system, user, functionType) {
    const used = exports.AI_FUNCTION_TYPES.indexOf(functionType) >= 0 ? functionType : exports.AI_FUNCTION_TYPES[0];
    try {
        const raw = await withTimeout(Tools.Chat.call({
            functionType: used,
            turns: [
                { kind: 'SYSTEM', content: system },
                { kind: 'USER', content: user },
            ],
            recordTokenUsage: false,
        }), CALL_TIMEOUT_MS);
        const reason = String((raw && raw.finishReason) || '');
        if (reason === 'tool_call') {
            return { ok: false, text: '', reason: '模型返回了工具调用，不是文本', functionType: used };
        }
        const text = String((raw && raw.text) || '').trim();
        if (!text) {
            return { ok: false, text: '', reason: '模型返回为空', functionType: used };
        }
        return { ok: true, text, functionType: used };
    }
    catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        return { ok: false, text: '', reason: message, functionType: used };
    }
}
/**
 * 依次尝试多个功能位，第一个成功即返回。
 *
 * 为什么不直接用 TITLE_GENERATION：那个功能位常被配成小 max_tokens 的小模型，
 * 拿它跑 300 字正文容易被截断；而且一旦它没配好就一次失败、没有备选。
 * @param system 系统提示词
 * @param user 用户内容
 * @param prefer 优先尝试的功能位
 * @returns 生成结果，带实际成功的 functionType 与已尝试列表 tried
 */
async function callModelAuto(system, user, prefer) {
    const first = pickFunctionType(prefer);
    const order = [first].concat(exports.AI_FUNCTION_TYPES.filter(name => name !== first));
    const tried = [];
    let lastReason = '没有可用的功能位';
    for (const fnType of order) {
        tried.push(fnType);
        const result = await callModel(system, user, fnType);
        if (result.ok) {
            return { ...result, functionType: fnType, tried };
        }
        lastReason = result.reason || '未知错误';
    }
    return { ok: false, text: '', reason: lastReason, functionType: first, tried };
}
/** 「帮我写」的系统提示词。 */
exports.SYSTEM_WRITE = [
    '你是提示词工程师。把用户的一句话需求，扩写成一条可直接复用的提示词片段。',
    '要求：',
    '1. 第一行写简短标题（不超过 15 字），以「标题：」开头。',
    '2. 从第二行开始写提示词正文。',
    '3. 正文要明确：角色、任务、约束、输出格式。',
    '4. 正文不超过 300 字，不要解释你的思路，不要加客套话。',
].join('\n');
/** 「批量优化」的系统提示词。 */
exports.SYSTEM_OPTIMIZE = [
    '你是提示词编辑。把用户给的一条提示词改得更清晰、更可执行。',
    '要求：',
    '1. 保留原意，不要添加原文没有的需求。',
    '2. 去掉空话和重复，补上明确的输出格式要求。',
    '3. 只输出改写后的正文，不要解释、不要加「优化后：」之类的前缀。',
].join('\n');
/**
 * 把「标题：xxx」结构拆开。
 * @param text 模型输出
 * @param fallback 无标题时的兜底
 * @returns 标题与正文
 */
function splitTitle(text, fallback) {
    const lines = String(text || '').split('\n');
    let title = '';
    let start = 0;
    const first = (lines[0] || '').trim();
    // 兼容模型爱用的三种写法：
    //   标题：xxx      标题: xxx      **标题：** xxx
    // 结尾的 ** 要一并吃掉，否则标题会带着 "** " 前缀进界面。
    const matched = first.match(/^\**\s*标题\s*[:：]\s*\**\s*(.+?)\s*\**$/);
    if (matched) {
        title = matched[1].trim();
        start = 1;
    }
    let content = lines.slice(start).join('\n').trim();
    if (!content)
        content = String(text || '').trim();
    const cleaned = title.replace(/^\**\s*/, '').replace(/\s*\**$/, '').replace(/^[《「【\[]|[》」】\]]$/g, '').trim();
    return {
        title: (cleaned || fallback).slice(0, 30),
        content: content.slice(0, 4000),
    };
}
