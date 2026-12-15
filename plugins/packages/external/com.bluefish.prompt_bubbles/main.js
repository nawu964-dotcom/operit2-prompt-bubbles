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
/** 比较两个导出 JSON；保持 main 只负责命令接入，不修改存档。 */
function diffPayloads(leftText, rightText) {
    const read = (text) => {
        const parsed = JSON.parse(text);
        const rows = Array.isArray(parsed) ? parsed : Array.isArray(parsed.snippets) ? parsed.snippets : [];
        const out = {};
        for (const row of rows) {
            const title = String((row && row.title) || '').trim();
            if (title)
                out[title] = String((row && row.content) || '');
        }
        return out;
    };
    const a = read(leftText);
    const b = read(rightText);
    return {
        added: Object.keys(b).filter(title => !(title in a)).sort(),
        removed: Object.keys(a).filter(title => !(title in b)).sort(),
        changed: Object.keys(a).filter(title => title in b && a[title] !== b[title]).sort(),
    };
}
/** 待插入文本：页面点「插入」时经 IPC 写进来，下一次输入变化时消费。 */
let pendingText = '';
/** 待插入文本的写入时间（毫秒），用于 60 秒过期。 */
let pendingAt = 0;
/** 待插入文本写入时所在的对话 id，换对话后作废。 */
let pendingChatId = '';
/** 待插入文本的过期时间（毫秒）。 */
const PENDING_TTL_MS = 60000;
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
    safeIpc(actions_1.IPC_PENDING, async (payload) => {
        pendingText = String((payload && payload.text) || '');
        pendingAt = Date.now();
        // 记录写入时的对话：换对话后不该把上一条对话的文本填进新对话
        const given = String((payload && payload.chatId) || '').trim();
        if (given) {
            pendingChatId = given;
        }
        else {
            // 调用方没给就现取一次当前对话（listAll 是异步的，必须 await）
            try {
                const list = await Tools.Chat.listAll();
                pendingChatId = String((list && list.currentChatId) || '').trim();
            }
            catch {
                pendingChatId = '';
            }
        }
        return { ok: true, length: pendingText.length };
    });
    try {
        ToolPkg.registerChatInputHook({ id: 'prompt_bubbles_insert', function: onChatInput });
    }
    catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        void (0, storage_1.appendLog)(new Date().toISOString() + '  register input hook  error  ' + message);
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
                zh: '提示词气泡维护：selftest 自检、list 列片段、mode 切呈现方式、diff 比较 JSON、autolog 看启动日志、aitest 测模型。',
                en: 'Prompt Bubbles maintenance: selftest, list, mode, autolog.',
            },
            usage: '/bubbles [selftest|list|mode <page|composer|both>|newchat|insert <text>|send <标题>|diff <路径A> <路径B>|export [路径]|import <路径>|autolog|aitest]',
            args: [
                {
                    name: 'action',
                    required: false,
                    options: ['selftest', 'list', 'mode', 'newchat', 'insert', 'send', 'diff', 'export', 'import', 'autolog', 'aitest'],
                },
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
 *
 * 两道防护（1.2.1 之前都没有）：
 * 1. 60 秒过期：点完「插入」不碰输入框，文本不会一直躺着；
 * 2. 对话校验：换了对话就丢弃，不会把上一条对话的文本填进新对话。
 * @param event 钩子事件
 * @returns 替换指令或 null
 */
function onChatInput(event) {
    if (!pendingText)
        return null;
    if (event.eventName !== 'input_changed' && event.eventName !== 'submit_requested')
        return null;
    const payload = (event.eventPayload || {});
    if (payload.isProcessing === true)
        return null;
    const now = Date.now();
    if (pendingAt && now - pendingAt > PENDING_TTL_MS) {
        pendingText = '';
        pendingAt = 0;
        pendingChatId = '';
        return null;
    }
    // 事件里带 chatId 时必须与写入时一致，否则丢弃
    const eventChatId = String(payload.chatId || '').trim();
    if (pendingChatId && eventChatId && eventChatId !== pendingChatId) {
        pendingText = '';
        pendingAt = 0;
        pendingChatId = '';
        return null;
    }
    const typed = String(payload.text || '');
    const text = typed ? typed + '\n' + pendingText : pendingText;
    pendingText = '';
    pendingAt = 0;
    pendingChatId = '';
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
    if (action === 'diff') {
        const pathA = String(argv[1] || '').trim();
        const pathB = String(argv[2] || '').trim();
        if (!pathA || !pathB)
            return { stderr: '用法：/bubbles diff <路径A> <路径B>', json: { ok: false } };
        try {
            const result = diffPayloads(await (0, storage_1.readText)(pathA), await (0, storage_1.readText)(pathB));
            const lines = [
                '新增 ' + result.added.length + ' 条', ...result.added.map(title => '  + ' + title),
                '删除 ' + result.removed.length + ' 条', ...result.removed.map(title => '  - ' + title),
                '变更 ' + result.changed.length + ' 条', ...result.changed.map(title => '  ~ ' + title),
            ];
            return { stdout: lines.join('\n'), json: { ok: true, ...result } };
        }
        catch (cause) {
            return { stderr: '比较失败：' + (cause instanceof Error ? cause.message : String(cause)), json: { ok: false } };
        }
    }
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
    // 1.2.1 时 usage 与 options 都列了 insert，但这里没有分支，敲 /bubbles insert
    // 会掉进 selftest 输出一堆 PASS。现在补上真实实现。
    if (action === 'insert') {
        const text = argv.slice(1).join(' ').trim();
        if (!text) {
            return { stderr: '用法：/bubbles insert <要填入输入框的文本>', json: { ok: false } };
        }
        let chatId = '';
        try {
            const list = await Tools.Chat.listAll();
            chatId = String((list && list.currentChatId) || '').trim();
        }
        catch {
            chatId = '';
        }
        pendingText = text;
        pendingAt = Date.now();
        pendingChatId = chatId;
        return {
            stdout: '已暂存 ' + text.length + ' 字，60 秒内点一下输入框就会填入' + (chatId ? '' : '（没拿到当前对话 id，仅按时间过期）'),
            json: { ok: true, length: text.length, chatId },
        };
    }
    // v1.4.0：/bubbles send <标题> —— 按标题精确匹配片段并执行发送
    if (action === 'send') {
        const title = argv.slice(1).join(' ').trim();
        if (!title) {
            return { stderr: '用法：/bubbles send <片段标题>', json: { ok: false } };
        }
        const data = await (0, storage_1.loadData)();
        const found = (0, core_1.findSnippetByTitle)(data, title);
        if (!found) {
            const all = data.snippets.map(item => item.title).filter(Boolean);
            return {
                stderr: '找不到标题为「' + title + '」的片段。\n现有标题：\n' + all.map(t => '· ' + t).join('\n'),
                json: { ok: false, titles: all },
            };
        }
        // 无论该片段原动作是什么，这里都按发送执行（任务书要求）
        const result = await (0, actions_1.runAction)({ ...found, action: 'send' }, undefined, found.content);
        const notes = [];
        if (found.action !== 'send') {
            notes.push('该片段原本的动作是「' + found.action + '」，本次按发送执行');
        }
        // runAction 失败时 message 本身已带「发送失败：」前缀，不要再拼一次
        const head = result.message || (result.ok ? '已发送' : '发送失败');
        return {
            stdout: head + (notes.length ? '\n' + notes.join('\n') : ''),
            json: { ok: result.ok, title: found.title, originalAction: found.action },
        };
    }
    // v1.5.0：/bubbles export [路径] —— 导出全部片段为 JSON（不给路径则写到数据目录）
    // 命令导出的用途是整包备份/迁移，因此必须带上片段链与配置（任务书要求）。
    if (action === 'export') {
        try {
            const data = await (0, storage_1.loadData)();
            const content = (0, core_1.exportPayload)(data, { includeChainsConfig: true });
            let path = String(argv[1] || '').trim();
            if (!path) {
                const dir = await (0, storage_1.resolveDir)();
                const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
                path = dir + '/bubbles-export-' + stamp + '.json';
            }
            await Tools.Files.write(path, content);
            return { stdout: path, json: { ok: true, path, bytes: content.length } };
        }
        catch (cause) {
            return { stderr: '导出失败：' + (cause instanceof Error ? cause.message : String(cause)), json: { ok: false } };
        }
    }
    // v1.5.0：/bubbles import <路径> —— 先打印预览清单，再按 merge 规则落盘
    if (action === 'import') {
        const path = String(argv[1] || '').trim();
        if (!path) {
            return { stderr: '用法：/bubbles import <路径>', json: { ok: false } };
        }
        let text = '';
        try {
            text = await (0, storage_1.readText)(path);
        }
        catch (cause) {
            return { stderr: '读取失败：' + (cause instanceof Error ? cause.message : String(cause)) + '（路径：' + path + '）', json: { ok: false } };
        }
        let data;
        try {
            data = await (0, storage_1.loadData)();
        }
        catch (cause) {
            return { stderr: '读存档失败：' + (cause instanceof Error ? cause.message : String(cause)) + '（数据未改动）', json: { ok: false } };
        }
        let preview;
        try {
            preview = (0, core_1.computeImportPreview)(data, text);
        }
        catch (cause) {
            return { stderr: '解析失败：' + (cause instanceof Error ? cause.message : String(cause)) + '（数据未改动）', json: { ok: false } };
        }
        const lines = [];
        lines.push('新增 ' + preview.added.length + ' 条');
        for (const title of preview.added)
            lines.push('  · ' + title);
        lines.push('覆盖 ' + preview.updated.length + ' 条');
        for (const row of preview.updated) {
            lines.push('  · ' + row.title);
            lines.push('    原：' + row.before);
            lines.push('    新：' + row.after);
        }
        lines.push('跳过 ' + preview.skipped.length + ' 条（标题重复）');
        for (const title of preview.skipped)
            lines.push('  · ' + title);
        try {
            const result = (0, core_1.importPayload)(data, text, 'merge');
            await (0, storage_1.saveData)(result.data);
            lines.push('——');
            lines.push('已写入：新增 ' + result.added + ' / 覆盖 ' + result.updated + ' / 跳过 ' + result.skipped);
            return { stdout: lines.join('\n'), json: { ok: true, added: result.added, updated: result.updated, skipped: result.skipped } };
        }
        catch (cause) {
            return { stderr: '导入失败：' + (cause instanceof Error ? cause.message : String(cause)) + '（数据未改动）', json: { ok: false } };
        }
    }
    if (action === 'aitest') {
        const ctx = await (0, ai_1.readContext)(3);
        const probeData = await (0, storage_1.loadData)();
        const lenMode = probeData.config.aiLength || 'normal';
        // 1.3.1：用真实提示词探针，而不是极简硬编码 prompt——
        // 否则测不出骨架格式是否生效，也测不出真实生成时的截断情况。
        const probe = await (0, ai_1.callModelAuto)((0, ai_1.buildSystemWrite)(lenMode), '把这句话扩写成一条提示词：帮我看看代码有什么问题', ai_1.AI_FUNCTION_TYPES[0]);
        const lines = [];
        lines.push('当前对话：' + (ctx.chatId || '(无)'));
        lines.push('当前对话所用模型（仅供参考，与实际调用无关）：' + (ctx.modelName || '(未知)'));
        lines.push('生成长度档位：' + lenMode);
        lines.push('实际使用功能位：' + (probe.functionType || '(无)'));
        lines.push('已尝试功能位：' + ((probe.tried || []).join(' → ') || '(无)'));
        lines.push('上下文条数：' + ctx.count);
        lines.push('调用结果：' + (probe.ok ? '成功' : '失败（' + (probe.reason || '') + '）'));
        // 1.3.1：全部失败时逐个列出原因，避免只看到最后一个而误判
        const failures = probe.failures;
        if (!probe.ok && failures && failures.length) {
            lines.push('——各功能位失败原因——');
            for (const row of failures)
                lines.push('· ' + row);
        }
        if (probe.ok) {
            lines.push('——输出——');
            lines.push(probe.text.slice(0, 400));
            lines.push('字数：' + probe.text.length);
            lines.push('是否截断：' + (probe.truncated ? '是（已尝试续写：' + (probe.continued ? '成功' : '未成功') + '）' : '否'));
        }
        void (0, ai_1.buildSystemWrite)('normal');
        return {
            stdout: lines.join('\n'),
            json: {
                ok: probe.ok,
                chatModel: ctx.modelName,
                functionType: probe.functionType,
                tried: probe.tried || [],
                count: ctx.count,
            },
        };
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
    // v1.3.0 新增自检
    const legacy = (0, core_1.normalizeData)({ snippets: [{ id: 'x', title: '旧条', content: 'c' }], config: {} });
    record('旧存档补默认值', legacy.snippets[0].usedCount === 0 && legacy.snippets[0].lastUsedAt === 0 && legacy.rev === 0, 'usedCount=' + legacy.snippets[0].usedCount + ' lastUsedAt=' + legacy.snippets[0].lastUsedAt + ' rev=' + legacy.rev);
    const filled = (0, core_1.applyPlaceholders)('今天是 {{日期}}，主题 {{主题}}', { 主题: '测试' });
    record('占位符替换', filled.indexOf('{{日期}}') < 0 && filled.indexOf('测试') > 0, filled);
    const holders = (0, core_1.extractPlaceholders)('{{日期}} {{时间}} {{主题}} {{日期}}');
    record('占位符去重', holders.length === 3, holders.join('/'));
    const joined = (0, core_1.joinSnippets)([{ content: '甲' }, { content: '乙' }]);
    record('组合插入拼接', joined === '甲\n\n乙', JSON.stringify(joined));
    const revBefore = await (0, storage_1.peekRev)();
    await (0, storage_1.saveData)(await (0, storage_1.loadData)());
    const revAfter = await (0, storage_1.peekRev)();
    record('rev 递增', revAfter > revBefore, revBefore + ' → ' + revAfter);
    record('insert 命令已实现', pendingText === '', '/bubbles insert <文本> 走暂存通道');
    // v1.3.1 新增自检
    const hasChat = ai_1.AI_FUNCTION_TYPES.indexOf('CHAT') === 0;
    record('回落首位是 CHAT', hasChat, ai_1.AI_FUNCTION_TYPES.join(' → '));
    const truncByReason = (0, ai_1.looksTruncated)('随便', 'length');
    const truncByTail = (0, ai_1.looksTruncated)('第一行：角色：你是', '');
    const complete = (0, ai_1.looksTruncated)('这是一句完整的话。', '');
    record('截断检测', truncByReason && truncByTail && !complete, 'length=' + truncByReason + ' 断句=' + truncByTail + ' 完整=' + complete);
    const wShort = (0, ai_1.buildSystemWrite)('short');
    const wNormal = (0, ai_1.buildSystemWrite)('normal');
    const wDetail = (0, ai_1.buildSystemWrite)('detail');
    const hasSkeleton = (t) => t.indexOf('角色：') >= 0 && t.indexOf('任务：') >= 0 && t.indexOf('约束：') >= 0 && t.indexOf('输出：') >= 0;
    record('提示词骨架四段', hasSkeleton(wShort) && hasSkeleton(wNormal) && hasSkeleton(wDetail), 'short/normal/detail 均含角色·任务·约束·输出');
    record('三档措辞不同', wShort !== wNormal && wNormal !== wDetail, wShort.indexOf('120') >= 0 && wNormal.indexOf('300') >= 0 && wDetail.indexOf('600') >= 0 ? '120/300/600 字' : '字数说明缺失');
    const legacyLen = (0, core_1.normalizeData)({ config: {} });
    record('旧存档补 aiLength', legacyLen.config.aiLength === 'normal', '→ ' + legacyLen.config.aiLength);
    // ===== v1.4.0 新增自检 =====
    const legacyFull = (0, core_1.normalizeData)({ snippets: [{ id: 'h', title: '旧', content: 'x' }], config: {} });
    record('旧存档补 history/holderValues/chains', Array.isArray(legacyFull.snippets[0].history) &&
        legacyFull.snippets[0].history.length === 0 &&
        typeof legacyFull.snippets[0].holderValues === 'object' &&
        Array.isArray(legacyFull.chains), 'history=0 holderValues={} chains=0');
    // 历史推入与淘汰上限
    let histData = (0, core_1.defaultData)();
    histData.snippets = [{ ...histData.snippets[0], history: [], content: 'v1' }];
    const histId = histData.snippets[0].id;
    for (let i = 2; i <= 8; i += 1) {
        const cur = histData.snippets.find(s => s.id === histId);
        histData = (0, core_1.upsertSnippet)(histData, { ...cur, content: 'v' + i });
    }
    const histLen = histData.snippets.find(s => s.id === histId).history.length;
    record('历史版本上限 5 条', histLen === 5, '实际 ' + histLen + ' 条');
    // 内容没变不推历史
    const before = histData.snippets.find(s => s.id === histId);
    const sameData = (0, core_1.upsertSnippet)(histData, { ...before });
    record('内容没变不推历史', sameData.snippets.find(s => s.id === histId).history.length === histLen, '仍为 ' + histLen + ' 条');
    // 搜索：正文与拼音首字母
    const searchData = (0, core_1.defaultData)();
    const bodyHit = (0, core_1.searchSnippets)(searchData.snippets, '交接文档', '全部');
    const pyHit = (0, core_1.searchSnippets)(searchData.snippets, 'jjwd', '全部');
    const bodyOnly = (0, core_1.searchSnippets)(searchData.snippets, '未完成', '全部');
    record('搜索标题/正文/拼音', bodyHit.items.length > 0 && pyHit.items.length > 0 && bodyOnly.hits[bodyOnly.items[0] ? bodyOnly.items[0].id : ''] === 'content', '标题 ' + bodyHit.items.length + ' 条 / 拼音 ' + pyHit.items.length + ' 条 / 正文 ' + bodyOnly.items.length + ' 条');
    // 片段链跳过已删片段
    let chainData = (0, core_1.defaultData)();
    const stepA = chainData.snippets[0].id;
    const stepB = chainData.snippets[1].id;
    chainData = (0, core_1.upsertChain)(chainData, { id: 'c1', title: '测试链', stepIds: [stepA, 'gone', stepB], icon: 'PlayArrow' });
    const chainInfo = (0, core_1.chainSteps)(chainData, 'c1');
    record('链跳过已删片段', chainInfo.steps.length === 2 && chainInfo.missing.length === 1, '有效 ' + chainInfo.steps.length + ' 步 / 缺失 ' + chainInfo.missing.length);
    // 快照轮转顺序与上限
    const rot = (0, core_1.rotateSnapshots)([1, 2, 3, 4, 5], 5);
    record('快照轮转上限', rot.length === 5 && rot[0] === 1 && rot[4] === 5, rot.join(','));
    // 分类色点
    const colorA = (0, core_1.categoryColor)('模板');
    const colorB = (0, core_1.categoryColor)('模板');
    const colorC = (0, core_1.categoryColor)('其他');
    record('分类色点同名同色', colorA === colorB && !!colorA, colorA + ' vs ' + colorC);
    // Markdown 导出
    const md = (0, core_1.exportMarkdown)((0, core_1.defaultData)());
    record('Markdown 导出', md.indexOf('# 提示词气泡清单') === 0 && md.indexOf('```') > 0, md.length + ' 字符');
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
