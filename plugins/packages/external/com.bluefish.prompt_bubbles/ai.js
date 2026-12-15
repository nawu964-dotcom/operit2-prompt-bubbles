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
exports.SYSTEM_OPTIMIZE = exports.LENGTH_MODES = exports.AI_FUNCTION_TYPES = void 0;
exports.isNetworkFailure = isNetworkFailure;
exports.readContext = readContext;
exports.pickFunctionType = pickFunctionType;
exports.looksTruncated = looksTruncated;
exports.callModel = callModel;
exports.continueOnce = continueOnce;
exports.callModelAuto = callModelAuto;
exports.buildSystemWrite = buildSystemWrite;
exports.buildSystemRewrite = buildSystemRewrite;
exports.splitTitle = splitTitle;
/** 允许用来跑 AI 生成的功能位，按偏好排序。
 *
 * 1.3.1 起把 CHAT 放进候选：宿主没有「指定 modelId」的入口，只能按功能位选模型；
 * 而 TITLE_GENERATION / SUMMARY / TRANSLATION 常被绑到同一个小模型，回落到谁都一样被截。
 * 但注意：CHAT 也可能绑在挂掉的网关上，所以顺序不是关键，**失败原因**才是——
 * 见 isRetryable：网络类错误立刻换下一个功能位，不重试同一个。
 */
exports.AI_FUNCTION_TYPES = ['CHAT', 'TITLE_GENERATION', 'SUMMARY', 'TRANSLATION'];
/**
 * 判断失败是否是「provider 连不上」这类网络错误。
 * 这类错误说明该功能位绑的 provider 整体不可用，换功能位才有意义；
 * 而「模型返回为空」「工具调用」这类说明模型被用上了，只是输出不合要求。
 * @param reason 失败原因
 * @returns 是否属于网络/连接类失败
 */
function isNetworkFailure(reason) {
    const text = String(reason || '').toLowerCase();
    return (text.indexOf('connection refused') >= 0 ||
        text.indexOf('connect error') >= 0 ||
        text.indexOf('connection failed') >= 0 ||
        text.indexOf('tcp connect') >= 0 ||
        text.indexOf('timeout') >= 0 ||
        text.indexOf('超时') >= 0 ||
        text.indexOf('econnrefused') >= 0 ||
        text.indexOf('network') >= 0);
}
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
 * 判断一段文本是否明显被截断。
 * 模型被 max_tokens 掐断时，正文通常停在半句、没有收尾标点。
 * @param text 模型输出
 * @param finishReason 宿主返回的结束原因
 * @returns 是否疑似截断
 */
function looksTruncated(text, finishReason) {
    if (String(finishReason || '').toLowerCase() === 'length')
        return true;
    const tail = String(text || '').trim();
    if (!tail)
        return false;
    // 收尾标点齐全 → 认为完整
    if (/[。！？!?…」』】）)"'`]$/.test(tail))
        return false;
    // 以代码块围栏收尾 → 完整
    if (/```$/.test(tail))
        return false;
    // 其余情况（停在半句）判为截断
    return true;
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
        // 1.3.0 只判了 tool_call，length 被当成功放过去，用户看到的就是半截内容。
        const truncated = looksTruncated(text, reason);
        return { ok: true, text, functionType: used, truncated };
    }
    catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        return { ok: false, text: '', reason: message, functionType: used };
    }
}
/**
 * 截断时续写一次。
 * 把已输出内容作为 ASSISTANT 轮喂回去，让模型接着写，避免从头重复。
 * 只续一次，防止无限循环烧额度。
 * @param system 系统提示词
 * @param user 原始需求
 * @param partial 已拿到的半截正文
 * @param functionType 用哪个功能位续
 * @returns 拼接后的完整正文；失败时返回原半截
 */
async function continueOnce(system, user, partial, functionType) {
    try {
        const raw = await withTimeout(Tools.Chat.call({
            functionType,
            turns: [
                { kind: 'SYSTEM', content: system },
                { kind: 'USER', content: user },
                { kind: 'ASSISTANT', content: partial },
                {
                    kind: 'USER',
                    content: '上面这条回答被长度限制截断了。请紧接最后一句继续写下去，不要重复已输出的内容，不要加任何前缀或解释。',
                },
            ],
            recordTokenUsage: false,
        }), CALL_TIMEOUT_MS);
        const reason = String((raw && raw.finishReason) || '');
        if (reason === 'tool_call')
            return { text: partial, ok: false };
        const more = String((raw && raw.text) || '').trim();
        if (!more)
            return { text: partial, ok: false };
        // 拼接口：模型若重复了半句开头，去掉重叠部分
        const tail = partial.slice(-40);
        let addition = more;
        for (let len = Math.min(tail.length, more.length); len > 8; len -= 1) {
            if (more.slice(0, len) === tail.slice(-len)) {
                addition = more.slice(len);
                break;
            }
        }
        return { text: (partial + addition).trim(), ok: true };
    }
    catch (cause) {
        return { text: partial, ok: false };
    }
}
/**
 * 依次尝试多个功能位，第一个成功即返回。
 *
 * 1.3.0 的缺陷：三个功能位在多数机器上指向同一个小模型，回落到谁都一样被截。
 * 1.3.1 起把 CHAT 放进候选（通常绑不同上游），并在检测到截断时自动续写一次。
 * @param system 系统提示词
 * @param user 用户内容
 * @param prefer 优先尝试的功能位
 * @returns 生成结果，带实际成功的 functionType 与已尝试列表 tried
 */
async function callModelAuto(system, user, prefer) {
    const first = pickFunctionType(prefer);
    const order = [first].concat(exports.AI_FUNCTION_TYPES.filter(name => name !== first));
    const tried = [];
    const failures = [];
    let lastReason = '没有可用的功能位';
    let networkDown = 0;
    for (const fnType of order) {
        tried.push(fnType);
        const result = await callModel(system, user, fnType);
        if (result.ok) {
            let text = result.text;
            let continued = false;
            let truncated = !!result.truncated;
            if (truncated) {
                const cont = await continueOnce(system, user, text, fnType);
                if (cont.ok) {
                    text = cont.text;
                    continued = true;
                    truncated = looksTruncated(text, '');
                }
            }
            return { ok: true, text, functionType: fnType, tried, truncated, continued };
        }
        lastReason = result.reason || '未知错误';
        failures.push(fnType + '：' + lastReason);
        // 网络类失败：该功能位绑的 provider 整体不可用，继续换下一个即可
        if (isNetworkFailure(lastReason)) {
            networkDown += 1;
            if (networkDown >= 2)
                break;
        }
    }
    // 全部失败时，把每个功能位的失败原因都带上——只报最后一个会误导（1.3.0 就是只报最后一个）
    const summary = networkDown === order.length
        ? '所有功能位绑定的模型服务都连不上（' + lastReason + '），请检查 Operit 的模型 provider 是否在运行'
        : lastReason;
    return {
        ok: false,
        text: '',
        reason: summary,
        functionType: first,
        tried,
        // 附加信息：逐个功能位的失败原因
        ...{ failures },
    };
}
/** 生成长度档位（只改提示词措辞，宿主的 Chat.call 没有 maxTokens 参数）。 */
exports.LENGTH_MODES = ['short', 'normal', 'detail'];
/** 各档位的正文字数上限说明。 */
const LENGTH_HINT = {
    short: '正文控制在 120 字以内，只写最关键的骨架。',
    normal: '正文控制在 300 字以内。',
    detail: '正文控制在 600 字以内。',
};
/**
 * 「帮我写」的系统提示词。
 * 1.3.1 改成「先骨架、再细节」：小模型在有限 token 内写不完四段式，
 * 一上来就要求角色+任务+约束+格式全写，必然被掐断在半句。
 * @param mode 长度档位
 * @returns 系统提示词
 */
function buildSystemWrite(mode = 'normal') {
    const hint = LENGTH_HINT[mode] || LENGTH_HINT.normal;
    return [
        '你是提示词工程师。把用户的一句话需求，写成一条可直接复用的提示词片段。',
        '输出格式（严格照此）：',
        '第一行必须是：标题：<不超过 15 字>',
        '第二行开始，按下面四行各写一句，每句一行：',
        '  角色：<一句话>',
        '  任务：<一句话>',
        '  约束：<一句话>',
        '  输出：<一句话，说明要什么格式的结果>',
        hint,
        '硬性禁止：不要用 ##、**、- 这类 Markdown 符号，不要加「扩写后的提示词」这类标题，',
        '不要解释你的思路，不要加客套话。只输出上面规定的行。',
    ].join('\n');
}
// 1.3.1 起不再导出固定常量：不同档位要不同措辞，统一走 buildSystemWrite(mode)。
/**
 * 「帮我改」的系统提示词（v1.4.0）。
 * 与「批量优化」的区别：这里接受用户的定向改写要求，不是无差别润色。
 * @param request 用户写的改写要求
 * @returns 系统提示词
 */
function buildSystemRewrite(request) {
    const ask = String(request || '').trim() || '让表达更清晰、更可执行';
    return [
        '你是提示词编辑。请按用户的要求改写下面这条提示词。',
        '用户的改写要求：' + ask,
        '硬性要求：',
        '1. 只输出改写后的正文，不要解释、不要加「改写后：」之类的前缀。',
        '2. 不要用 ##、**、- 这类 Markdown 符号。',
        '3. 不要添加原文没有的需求，除非用户的要求明确要加。',
        '4. 正文不超过 600 字。',
    ].join('\n');
}
exports.SYSTEM_OPTIMIZE = [
    '你是提示词编辑。把用户给的一条提示词改得更清晰、更可执行。',
    '要求：',
    '1. 保留原意，不要添加原文没有的需求。',
    '2. 去掉空话和重复，补上明确的输出格式要求。',
    '3. 只输出改写后的正文，不要解释、不要加「优化后：」之类的前缀。',
    '4. 正文不超过 300 字。',
].join('\n');
/**
 * 把「标题：xxx」结构拆开。
 * @param text 模型输出
 * @param fallback 无标题时的兜底
 * @returns 标题与正文
 */
function splitTitle(text, fallback) {
    // 1.3.1：模型常无视「不要用 Markdown」的要求，先做一层结构清洗——
    // 去掉 ## 标题行、去掉行首的 ** 包裹，避免整段带符号进界面。
    const raw = String(text || '')
        .replace(/^\s*#{1,6}\s*.*$/gm, line => line.replace(/^\s*#{1,6}\s*/, ''))
        .replace(/^\s*[-*]\s+/gm, '')
        .replace(/\*\*/g, '');
    const lines = raw.split('\n');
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
