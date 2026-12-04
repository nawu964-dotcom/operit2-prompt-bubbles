"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerToolPkg = registerToolPkg;
exports.onChatInput = onChatInput;
exports.onAppStart = onAppStart;
exports.onCoreCommand = onCoreCommand;
/**
 * 提示词气泡 · 主入口
 *
 * 注册：页面路由、侧边栏与工具箱入口、聊天输入框上方气泡条、
 *       输入插入钩子、启动钩子、/bubbles 命令。
 */
const ui_page_1 = __importDefault(require("./ui-page"));
const ui_composer_1 = __importDefault(require("./ui-composer"));
const actions_1 = require("./actions");
const storage_1 = require("./storage");
const core_1 = require("./core");
const ai_1 = require("./ai");
const PAGE_ROUTE = 'toolpkg:com.bluefish.prompt_bubbles:ui:page';
const TITLE = { zh: '提示词气泡', en: 'Prompt Bubbles' };
/** 待插入文本：页面点「插入」时经 IPC 写进来，下一次输入变化时消费。 */
let pendingText = '';
/** AI 生成的草稿：页面打开时取走并预填编辑表单，不自动入库。 */
let pendingDraft = null;
/**
 * 注册 IPC 处理器（宿主不支持时静默跳过）。
 * @param channel 频道名
 * @param handler 处理函数
 */
function safeIpc(channel, handler) {
    try {
        ToolPkg.ipc.on(channel, handler);
    }
    catch {
        /* 没有 ipc 的宿主：插入动作会走剪贴板兜底 */
    }
}
/**
 * 插件注册入口，由宿主调用。
 * @returns 是否注册成功
 */
function registerToolPkg() {
    ToolPkg.registerUiRoute({
        id: 'page',
        route: PAGE_ROUTE,
        runtime: 'compose_dsl',
        screen: ui_page_1.default,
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
    try {
        ToolPkg.registerChatComposerSlot({
            id: 'prompt_bubbles_composer',
            slot: 'above_input',
            screen: ui_composer_1.default,
            order: 10,
            keepAlive: true,
        });
    }
    catch (cause) {
        // 重要：不能静默吞掉。此前这里是空 catch，导致气泡条注册失败时
        // 完全没有痕迹，只能看到「开软件气泡条不出现」。现在写进 startup.log。
        const message = cause instanceof Error ? cause.message : String(cause);
        void (0, storage_1.appendLog)(new Date().toISOString() + '  register composer  error  ' + message);
    }
    safeIpc('prompt_bubbles.draft', (payload) => {
        pendingDraft = {
            title: String((payload && payload.title) || ''),
            content: String((payload && payload.content) || ''),
        };
        return { ok: true };
    });
    // 页面取草稿：取一次就清，避免下次打开又弹出来
    safeIpc('prompt_bubbles.take_draft', () => {
        const value = pendingDraft;
        pendingDraft = null;
        return { ok: true, draft: value };
    });
    safeIpc(actions_1.IPC_PENDING, (payload) => {
        pendingText = String((payload && payload.text) || '');
        return { ok: true, length: pendingText.length };
    });
    try {
        ToolPkg.registerChatInputHook({ id: 'prompt_bubbles_insert', function: onChatInput });
    }
    catch {
        /* 不支持输入钩子时插入回落为复制 */
    }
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
    }
    catch {
        /* 生命周期钩子非必需 */
    }
    try {
        ToolPkg.registerCoreCommand({
            id: 'prompt_bubbles_cmd',
            name: 'bubbles',
            title: TITLE,
            description: {
                zh: '提示词气泡维护：selftest 自检、list 列片段、mode 切呈现方式、autolog 看启动日志、aitest 测模型。',
                en: 'Prompt Bubbles maintenance: selftest, list, mode, autolog.',
            },
            usage: '/bubbles [selftest|list|mode <page|composer|both>|newchat|insert <text>|autolog|aitest]',
            args: [
                { name: 'action', required: false, options: ['selftest', 'list', 'mode', 'newchat', 'insert', 'autolog', 'aitest'] },
                { name: 'mode', required: false, options: ['page', 'composer', 'both'] },
            ],
            function: onCoreCommand,
        });
    }
    catch {
        /* 不支持核心命令不影响主体 */
    }
    return true;
}
/**
 * 输入框变化钩子：把暂存片段填入，只消费一次。
 * @param event 钩子事件
 * @returns 替换指令或 null
 */
function onChatInput(event) {
    if (!pendingText)
        return null;
    if (!event || event.eventName !== 'input_changed')
        return null;
    const payload = (event.eventPayload || {});
    if (payload.isProcessing === true)
        return null;
    const typed = String(payload.text || '');
    const text = typed ? typed + '\n' + pendingText : pendingText;
    pendingText = '';
    return { action: 'Replace', text };
}
/**
 * 启动钩子：真正做「自启」该做的事，不只写日志。
 *
 * 旧实现只把配置写进 startup.log 就返回，所以日志里有
 * application_on_create 成功、界面上却什么都没发生——这就是自启失效的根因。
 *
 * 现在的做法：
 * 1. 读取原始存档文本，与 normalizeData 归一化后的结果比对；
 *    若发生迁移（旧值 floating、非法值、字段缺失），把归一化结果回写磁盘。
 *    注意：不能只靠判断 normalizeData 的输出——它读时就会静默修正，
 *    所以必须比对「原始值」与「归一化值」才能知道是否真的需要回写。
 * 2. 预热存档，避免启动后首次渲染再等一次 IO。
 * 3. 把真实动作结果写进日志，供 /bubbles autolog 核对。
 *
 * @param event 钩子事件
 * @returns 结果
 */
async function onAppStart(event) {
    const eventName = (event && event.eventName) || 'unknown';
    const trace = [];
    let migrated = false;
    try {
        const dir = await (0, storage_1.resolveDir)();
        let rawMode = '';
        try {
            const rawText = (await (0, storage_1.readText)(dir + '/data.json')).trim();
            if (rawText) {
                const parsed = JSON.parse(rawText);
                rawMode = String((parsed.config && parsed.config.mode) || '');
            }
        }
        catch {
            rawMode = '';
        }
        const data = await (0, storage_1.loadData)();
        const nextMode = data.config.mode;
        // 原始值与归一化值不一致 -> 发生迁移，回写磁盘
        if (rawMode !== nextMode) {
            await (0, storage_1.saveData)(data);
            migrated = true;
            trace.push('mode迁移:' + (rawMode || '(空)') + '->' + nextMode);
        }
        trace.push('mode=' + nextMode);
        trace.push('snippets=' + data.snippets.length);
        trace.push('composer=' + ((0, core_1.wantsComposer)(data.config) ? 'on' : 'off'));
        trace.push('page=' + ((0, core_1.wantsPage)(data.config) ? 'on' : 'off'));
        await (0, storage_1.appendLog)(new Date().toISOString() + '  ' + eventName + '  ok  ' + trace.join(' ') + (migrated ? '  migrated' : ''));
        return { ok: true, mode: nextMode, migrated };
    }
    catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        trace.push('error=' + message);
        await (0, storage_1.appendLog)(new Date().toISOString() + '  ' + eventName + '  error  ' + trace.join(' '));
        return { ok: false, reason: message };
    }
}
/**
 * /bubbles 命令处理。
 * @param event 命令事件
 * @returns stdout / stderr / json
 */
async function onCoreCommand(event) {
    const payload = (event && event.eventPayload) || {};
    const argv = Array.isArray(payload.args) ? payload.args.map(String) : [];
    const action = (argv[0] || 'selftest').trim() || 'selftest';
    if (action === 'list') {
        const data = await (0, storage_1.loadData)();
        const lines = data.snippets.map((item, index) => index + 1 + '. ' + item.title + '  [' + item.action + (item.pinned ? ' · 置顶' : '') + ']');
        lines.push('呈现方式：' + data.config.mode +
            '（页面 ' + ((0, core_1.wantsPage)(data.config) ? '开' : '关') +
            ' / 内嵌 ' + ((0, core_1.wantsComposer)(data.config) ? '开' : '关') + '）');
        return { stdout: lines.join('\n'), json: { ok: true, mode: data.config.mode, count: data.snippets.length } };
    }
    if (action === 'mode') {
        const want = String(argv[1] || '').trim();
        if (!core_1.MODES.some(m => m.id === want)) {
            return { stderr: '用法：/bubbles mode <page|composer|both>', json: { ok: false } };
        }
        const before = await (0, storage_1.loadData)();
        before.config.mode = want;
        await (0, storage_1.saveData)(before);
        const after = await (0, storage_1.loadData)();
        return {
            stdout: '切换前：' + before.config.mode + '\n' +
                '切换后：' + after.config.mode + '（回读一致：' + (after.config.mode === want) + '）\n' +
                '页面入口=' + ((0, core_1.wantsPage)(after.config) ? '开' : '关') +
                '｜聊天内嵌=' + ((0, core_1.wantsComposer)(after.config) ? '开' : '关'),
            json: { ok: after.config.mode === want, mode: after.config.mode },
        };
    }
    if (action === 'newchat') {
        const result = await (0, actions_1.startNewChat)();
        return { stdout: result.message, json: { ok: result.ok } };
    }
    if (action === 'aitest') {
        const ctx = await (0, ai_1.readContext)(3);
        const fnType = (0, ai_1.pickFunctionType)(ctx.modelName);
        const probe = await (0, ai_1.callModel)('你是提示词工程师。请回答。', '把这句话扩写成一条提示词：帮我看看代码有什么问题', fnType);
        const lines = [];
        lines.push('当前对话：' + (ctx.chatId || '(无)'));
        lines.push('探测模型：' + (ctx.modelName || '(未知)'));
        lines.push('使用功能位：' + fnType);
        lines.push('上下文条数：' + ctx.count);
        lines.push('调用结果：' + (probe.ok ? '成功' : '失败（' + (probe.reason || '') + '）'));
        if (probe.ok) {
            lines.push('——输出——');
            lines.push(probe.text.slice(0, 400));
        }
        void ai_1.SYSTEM_WRITE;
        return { stdout: lines.join('\n'), json: { ok: probe.ok, model: ctx.modelName, functionType: fnType, count: ctx.count } };
    }
    if (action === 'autolog') {
        const data = await (0, storage_1.loadData)();
        const log = await (0, storage_1.readLog)();
        return {
            stdout: '当前呈现方式 = ' + data.config.mode + '\n' +
                (log ? log.trim() : '（还没有记录：启动钩子没被调用）'),
            json: { ok: true, mode: data.config.mode, log },
        };
    }
    // selftest
    const steps = [];
    const record = (name, ok, detail = '') => {
        steps.push({ name, ok: !!ok, detail: String(detail) });
    };
    const data = await (0, storage_1.loadData)();
    record('读存档', Array.isArray(data.snippets), '片段 ' + data.snippets.length + ' 条');
    await (0, storage_1.saveData)(data);
    const again = await (0, storage_1.loadData)();
    record('存档往返', again.snippets.length === data.snippets.length, again.snippets.length + ' 条');
    record('呈现方式', core_1.MODES.some(m => m.id === data.config.mode), data.config.mode);
    const migrated = (0, core_1.normalizeData)({ config: { mode: 'floating' } });
    record('旧 floating 迁移', migrated.config.mode === 'composer', '→ ' + migrated.config.mode);
    record('状态提示开关', data.config.showToast !== false, data.config.showToast !== false ? '开' : '关');
    record('新建对话接口', typeof Tools.Chat.createNew === 'function', typeof Tools.Chat.createNew === 'function' ? '宿主提供' : '宿主未提供');
    const beforeLog = await (0, storage_1.readLog)();
    await onAppStart({ eventName: 'selftest' });
    const afterLog = await (0, storage_1.readLog)();
    const grew = afterLog.length !== beforeLog.length || afterLog.indexOf(beforeLog) !== 0;
    record('启动钩子可写日志', grew, beforeLog.length + ' → ' + afterLog.length + ' 字符');
    const failed = steps.filter(s => !s.ok);
    const lines = steps.map(s => (s.ok ? 'PASS ' : 'FAIL ') + s.name + (s.detail ? '｜' + s.detail : ''));
    lines.push('——');
    lines.push((failed.length ? '有失败 ' : '全部通过 ') + (steps.length - failed.length) + '/' + steps.length);
    return {
        stdout: lines.join('\n'),
        stderr: failed.map(s => s.name + '：' + s.detail).join('\n'),
        json: { ok: failed.length === 0, passed: steps.length - failed.length, total: steps.length, steps },
    };
}
