"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Page = Page;
/**
 * 管理页面：预览气泡排 + 搜索过滤 + 增删改 + 导入导出。
 *
 * 硬性约束：图标只用 Material PascalCase；容器子节点一律走 content 数组。
 */
const core_1 = require("./core");
const storage_1 = require("./storage");
const actions_1 = require("./actions");
const ai_1 = require("./ai");
const ACTION_LABEL = { copy: '复制', insert: '插入', send: '发送' };
/** 触控目标最小边长（dp）。 */
const TAP_MIN = 48;
/**
 * 出错兜底界面。
 * @param ctx 渲染上下文
 * @param message 错误信息
 */
function errorScreen(ctx, message) {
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
function Page(ctx) {
    try {
        return build(ctx);
    }
    catch (cause) {
        try {
            ctx.reportError?.(cause);
        }
        catch {
            /* 忽略 */
        }
        return errorScreen(ctx, cause instanceof Error ? cause.stack || cause.message : String(cause));
    }
}
/**
 * 构建页面。
 * @param ctx 渲染上下文
 */
function build(ctx) {
    const { UI } = ctx;
    let colors = {};
    try {
        colors = (ctx.MaterialTheme && ctx.MaterialTheme.colorScheme) || {};
    }
    catch {
        colors = {};
    }
    const cPrimary = colors.primary || '#3F6FD8';
    const cDim = colors.onSurfaceVariant || '#6B6B6B';
    const cError = colors.error || '#C5392F';
    const cSurface = colors.surfaceVariant || '#EEF1F8';
    const cOnSurface = colors.onSurface || '#1B1B1B';
    /** 按钮统一样式：保证 48dp 触控目标。 */
    const tap = ctx.Modifier.defaultMinSize(TAP_MIN, TAP_MIN);
    const [data, setData] = ctx.useState('data', (0, core_1.defaultData)());
    const [, setLoaded] = ctx.useState('loaded', false);
    const [query, setQuery] = ctx.useState('query', '');
    const [category, setCategory] = ctx.useState('category', '全部');
    const [editing, setEditing] = ctx.useState('editing', '');
    const [form, setForm] = ctx.useState('form', (0, core_1.emptySnippet)());
    const [notice, setNotice] = ctx.useState('notice', '');
    const [error, setError] = ctx.useState('error', '');
    const [chatId, setChatId] = ctx.useState('chatId', '');
    const [optBusy, setOptBusy] = ctx.useState('optBusy', false);
    const [optQueue, setOptQueue] = ctx.useState('optQueue', []);
    const [optCurrent, setOptCurrent] = ctx.useState('optCurrent', null);
    const [optDone, setOptDone] = ctx.useState('optDone', 0);
    // 批量优化：整批只读一次上下文并复用；停止标记供页面卸载时取消后续调用
    const optStop = ctx.useRef('optStop', false);
    const optCtx = ctx.useRef('optCtx', '');
    // 组合插入：勾选的片段 id（最多 3 条）
    const [picked, setPicked] = ctx.useState('picked', []);
    // 占位符填写
    const [holders, setHolders] = ctx.useState('holders', null);
    const [holderValues, setHolderValues] = ctx.useState('holderValues', {});
    // ttl: notice / error auto clear after 5s
    ctx.useEffect('notice-ttl', () => {
        if (!notice && !error)
            return () => undefined;
        const timer = setTimeout(() => {
            setNotice('');
            setError('');
        }, 5000);
        return () => clearTimeout(timer);
    }, [notice, error]);
    ctx.useEffect('bootstrap', () => {
        (0, storage_1.loadData)()
            .then(saved => {
            setData(saved);
            setLoaded(true);
        })
            .catch(() => setLoaded(true));
        (0, actions_1.currentChatId)()
            .then(id => setChatId(id))
            .catch(() => setChatId(''));
        return () => undefined;
    }, []);
    // 气泡条把 AI 生成的草稿写成文件，页面取走并预填编辑表单。
    // 用文件而不用 IPC：宿主 ipc 是单向的，主模块无法主动回答页面。
    ctx.useEffect('draft-poll', () => {
        let stopped = false;
        // 防护：只应用一次。不然万一清空草稿失败，
        // 轮询会每 1.5 秒重置一次表单，把用户的编辑冲掉。
        let consumed = false;
        const tick = () => {
            if (stopped || consumed)
                return;
            (0, storage_1.takeDraft)()
                .then(draft => {
                if (!draft)
                    return;
                consumed = true;
                const blank = (0, core_1.emptySnippet)();
                setForm({ ...blank, title: draft.title, content: draft.content });
                setEditing('new');
                setNotice('AI 已生成，改完再保存');
            })
                .catch(() => undefined);
        };
        tick();
        const timer = setInterval(tick, 1500);
        return () => {
            stopped = true;
            clearInterval(timer);
        };
    }, []);
    // 页面卸载时取消批量优化的后续调用
    ctx.useEffect('opt-unmount', () => {
        optStop.current = true;
        return () => {
            optStop.current = true;
        };
    }, []);
    /**
     * 写存档并给一句提示。
     * @param next 新存档
     * @param hint 提示语
     */
    function persist(next, hint) {
        setData(next);
        (0, storage_1.saveData)(next)
            .then(() => {
            if (hint)
                setNotice(hint);
        })
            .catch((cause) => {
            setError('保存失败：' + (cause instanceof Error ? cause.message : String(cause)));
        });
    }
    /** 记一次使用并落盘。 */
    function touch(id) {
        if (!data)
            return;
        const next = (0, core_1.markUsed)(data, id);
        setData(next);
        (0, storage_1.saveData)(next).catch(() => undefined);
    }
    /**
     * 真正执行一个动作。
     * @param item 片段
     * @param text 实际正文
     */
    function exec(item, text) {
        setNotice('');
        setError('');
        (0, actions_1.currentChatId)()
            .then(id => {
            setChatId(id);
            return (0, actions_1.runAction)(item, id, text);
        })
            .then(result => {
            if (result.ok) {
                setNotice(result.message);
                touch(item.id);
            }
            else {
                setError(result.message);
            }
        })
            .catch((cause) => {
            setError(cause instanceof Error ? cause.message : String(cause));
        });
    }
    /**
     * 执行一个片段：先看有没有需要用户填的占位符。
     * @param item 片段
     */
    function fire(item) {
        const names = (0, core_1.extractPlaceholders)(item.content).filter(name => name !== '日期' && name !== '时间');
        if (!names.length) {
            exec(item, (0, core_1.applyPlaceholders)(item.content, {}));
            return;
        }
        setHolderValues({});
        setHolders({ item, names });
    }
    /** 把填好占位符的文本送去执行。 */
    function confirmHolders() {
        if (!holders)
            return;
        const text = (0, core_1.applyPlaceholders)(holders.item.content, holderValues);
        const target = holders.item;
        setHolders(null);
        setHolderValues({});
        exec(target, text);
    }
    /** 勾选 / 取消勾选（组合插入用，最多 3 条）。 */
    function togglePick(id) {
        if (picked.indexOf(id) >= 0) {
            setPicked(picked.filter(item => item !== id));
            return;
        }
        if (picked.length >= 3) {
            setError('组合插入最多 3 条');
            return;
        }
        setPicked(picked.concat([id]));
    }
    /** 组合插入：把勾选的 2–3 条按顺序拼成一次插入。 */
    function insertPicked() {
        if (!data)
            return;
        const list = picked
            .map(id => data.snippets.filter(item => item.id === id)[0])
            .filter((item) => !!item);
        if (!list.length) {
            setError('先勾选 2–3 条再组合插入');
            return;
        }
        const text = (0, core_1.joinSnippets)(list.map(item => ({ ...item, content: (0, core_1.applyPlaceholders)(item.content, {}) })));
        setPicked([]);
        setNotice('');
        setError('');
        (0, actions_1.currentChatId)()
            .then(id => (0, actions_1.runAction)({ ...list[0], action: 'insert' }, id, text))
            .then(result => {
            if (result.ok)
                setNotice(result.message);
            else
                setError(result.message);
        })
            .catch((cause) => setError(cause instanceof Error ? cause.message : String(cause)));
    }
    /**
     * 开始批量优化：把全部片段加入队列，逐条处理。
     */
    function startOptimize() {
        if (!data || optBusy)
            return;
        const ids = data.snippets.map(item => item.id);
        if (!ids.length) {
            setError('没有可优化的片段');
            return;
        }
        setError('');
        setNotice('');
        setOptDone(0);
        setOptCurrent(null);
        setOptQueue(ids);
        setOptBusy(true);
        optStop.current = false;
        // 整批只读一次上下文，后面每条复用，省掉 N 次 readContext
        optCtx.current = '';
        (0, ai_1.readContext)(3)
            .then(found => {
            optCtx.current = found.transcript || '';
            void runNextOptimize(ids, 0, 0);
        })
            .catch(() => {
            optCtx.current = '';
            void runNextOptimize(ids, 0, 0);
        });
    }
    /** 停止批量优化：不再发起后续调用。 */
    function stopOptimize() {
        optStop.current = true;
        setOptBusy(false);
        setOptQueue([]);
        setOptCurrent(null);
        setNotice('已停止批量优化，已采用 ' + optDone + ' 条');
    }
    /**
     * 处理队列中的下一条。
     * @param ids 全部片段 id
     * @param index 当前下标
     * @param accepted 已采用条数
     */
    async function runNextOptimize(ids, index, accepted) {
        if (optStop.current)
            return;
        if (index >= ids.length) {
            setOptBusy(false);
            setOptQueue([]);
            setOptCurrent(null);
            // 1.2.1 之前这里写的是 index（队列总数），不是实际采用数
            setNotice('批量优化已走完，已采用 ' + accepted + ' 条中的确认项');
            return;
        }
        const target = data ? data.snippets.find(item => item.id === ids[index]) : undefined;
        if (!target) {
            await runNextOptimize(ids, index + 1, accepted);
            return;
        }
        const transcript = optCtx.current;
        const user = transcript
            ? '当前对话上下文（仅供参考）：\n' + transcript + '\n\n待优化的提示词：\n' + target.content
            : target.content;
        const result = await (0, ai_1.callModelAuto)(ai_1.SYSTEM_OPTIMIZE, user, ai_1.AI_FUNCTION_TYPES[0]);
        if (optStop.current)
            return;
        if (!result.ok) {
            setError('第 ' + (index + 1) + ' 条失败：' + (result.reason || '未知'));
            setOptBusy(false);
            setOptQueue([]);
            return;
        }
        setOptCurrent({ id: target.id, before: target.content, after: result.text });
    }
    /**
     * 采用当前优化结果。
     */
    function acceptOptimize() {
        if (!optCurrent || !data)
            return;
        const target = data.snippets.find(item => item.id === optCurrent.id);
        if (target) {
            const next = (0, core_1.upsertSnippet)(data, { ...target, content: optCurrent.after });
            persist(next, '已采用：' + target.title);
            setOptDone(optDone + 1);
        }
        nextOptimize(optDone + 1);
    }
    /**
     * 跳过当前一条。
     */
    function skipOptimize() {
        nextOptimize(optDone);
    }
    /**
     * 前进一步。
     * @param accepted 已采用条数
     */
    function nextOptimize(accepted) {
        const rest = optQueue.slice(1);
        setOptCurrent(null);
        setOptQueue(rest);
        if (!rest.length) {
            setOptBusy(false);
            setNotice('批量优化已结束，已采用 ' + accepted + ' 条');
            return;
        }
        const ids = data ? data.snippets.map(item => item.id) : [];
        const nextId = rest[0];
        const at = ids.indexOf(nextId);
        void runNextOptimize(ids, at >= 0 ? at : 0, accepted);
    }
    /** 新建片段。 */
    function startCreate() {
        setEditing('new');
        setForm((0, core_1.emptySnippet)());
        setError('');
        setNotice('');
    }
    /**
     * 编辑片段。
     * @param item 片段
     */
    function startEdit(item) {
        setEditing(item.id);
        setForm({ ...item });
        setError('');
        setNotice('');
    }
    /** 取消编辑。 */
    function cancelEdit() {
        setEditing('');
        setForm((0, core_1.emptySnippet)());
    }
    /** 提交表单。 */
    function submitForm() {
        const title = String(form.title || '').trim();
        if (!title) {
            setError('标题不能空着，不然气泡上看不出是什么');
            return;
        }
        persist((0, core_1.upsertSnippet)(data, form), '已保存：' + title);
        cancelEdit();
    }
    /**
     * 删除片段。
     * @param item 片段
     */
    function deleteItem(item) {
        persist((0, core_1.removeSnippet)(data, item.id), '已删除：' + item.title);
        if (editing === item.id)
            cancelEdit();
    }
    /**
     * 上移 / 下移。
     *
     * 置顶优先开启时只能同组内移动（跨组移动视觉上不生效），
     * 移到组边界时给出提示，而不是假装移动了。
     * @param item 片段
     * @param direction 方向
     */
    function moveItem(item, direction) {
        const result = (0, core_1.moveSnippet)(data, item.id, direction, data.config.keepPinnedFirst);
        if (!result.moved) {
            const atEdge = direction === 'up' ? '已经是这一组的第一条' : '已经是这一组的最后一条';
            setNotice(data.config.keepPinnedFirst
                ? '置顶优先开着：' + (item.pinned ? '置顶' : '非置顶') + '组内' + atEdge + '。想跨组请先改置顶状态'
                : atEdge);
            return;
        }
        persist(result.data, direction === 'up' ? '上移了一位' : '下移了一位');
    }
    /**
     * 切换置顶。
     * @param item 片段
     */
    function togglePin(item) {
        persist((0, core_1.setPinned)(data, item.id, !item.pinned), item.pinned ? '已取消置顶' : '已置顶');
    }
    /**
     * 切换呈现方式。
     * @param mode 方式 id
     */
    function switchMode(mode) {
        const picked = core_1.MODES.filter(item => item.id === mode)[0];
        if (!picked)
            return;
        setError('');
        persist((0, core_1.updateConfig)(data, { mode: picked.id }), '已切到「' + picked.label + '」');
    }
    /** 导出 JSON。 */
    /** 一键新建对话并切过去。 */
    function newChat() {
        setNotice('');
        setError('');
        (0, actions_1.startNewChat)()
            .then(result => {
            if (result.ok) {
                setNotice(result.message);
                (0, actions_1.currentChatId)()
                    .then(id => setChatId(id))
                    .catch(() => setChatId(''));
            }
            else {
                setError(result.message);
            }
        })
            .catch((cause) => setError(cause instanceof Error ? cause.message : String(cause)));
    }
    function doExport() {
        const content = (0, core_1.exportPayload)(data);
        const saver = ctx.saveFile;
        if (!saver) {
            Tools.System.setClipboardText(content)
                .then(() => setNotice('宿主不支持保存文件，已复制 JSON 到剪贴板'))
                .catch(() => setError('导出失败：无法保存文件，剪贴板也不可用'));
            return;
        }
        saver({
            suggestedName: 'prompt-bubbles.json',
            content,
            mimeType: 'application/json',
            extensions: ['json'],
        })
            .then(saved => {
            if (saved && saved.cancelled)
                setNotice('取消导出了');
            else
                setNotice('已导出：' + ((saved && saved.path) || 'prompt-bubbles.json'));
        })
            .catch((cause) => setError('导出失败：' + (cause instanceof Error ? cause.message : String(cause))));
    }
    /** 导入 JSON。 */
    function doImport() {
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
            return (0, storage_1.readText)(file.path).then(text => {
                const result = (0, core_1.importPayload)(data, text, 'merge');
                setData(result.data);
                const parts = [];
                if (result.added)
                    parts.push('新增 ' + result.added);
                if (result.updated)
                    parts.push('覆盖 ' + result.updated);
                if (result.skipped)
                    parts.push('跳过 ' + result.skipped + '（标题重复）');
                const summary = parts.length ? parts.join(' / ') : '没有变化';
                return (0, storage_1.saveData)(result.data).then(() => setNotice('已导入：' + summary));
            });
        })
            .catch((cause) => setError('导入失败：' + (cause instanceof Error ? cause.message : String(cause))));
    }
    /** 补回内置片段。 */
    function restoreBuiltins() {
        const next = (0, core_1.normalizeData)(data);
        let added = 0;
        (0, core_1.builtinSnippets)().forEach(item => {
            if (next.snippets.some(row => row.title === item.title))
                return;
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
    function section(title, children) {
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
    function pill(item) {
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
    const blocks = [];
    // 标题
    blocks.push(UI.Row({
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
    }));
    // 气泡排
    const bubbles = (0, core_1.filterSnippets)(data, query, category, data.config);
    const bubbleChildren = [];
    if (!bubbles.length) {
        bubbleChildren.push(UI.Text({
            text: data.snippets.length ? '这组里没匹配到气泡，换个搜索词试试。' : '还没有片段，下面添加第一条。',
            color: cDim,
        }));
    }
    else {
        bubbleChildren.push(UI.FlowRow({ spacing: 8, runSpacing: 8, fillMaxWidth: true, content: bubbles.map(pill) }));
    }
    bubbleChildren.push(UI.Text({
        text: '共 ' + bubbles.length + ' / ' + data.snippets.length + ' 条气泡' +
            (chatId ? '｜当前对话已就绪' : '｜没有活动对话，发送会不可用'),
        style: 'bodySmall',
        color: cDim,
    }));
    blocks.push(section('点一下就用', bubbleChildren));
    // 提示条
    if (notice) {
        blocks.push(UI.Card({
            fillMaxWidth: true,
            content: UI.Column({ padding: 12, content: [UI.Text({ text: notice, color: cPrimary, style: 'bodyMedium' })] }),
        }));
    }
    if (error) {
        blocks.push(UI.Card({
            fillMaxWidth: true,
            content: UI.Column({ padding: 12, content: [UI.Text({ text: error, color: cError, style: 'bodyMedium' })] }),
        }));
    }
    // 呈现方式
    const modeButtons = core_1.MODES.map(mode => {
        const active = data.config.mode === mode.id;
        const onPick = () => switchMode(mode.id);
        return active
            ? UI.Button({ text: mode.label, onClick: onPick })
            : UI.OutlinedButton({ content: UI.Text({ text: mode.label }), onClick: onPick });
    });
    blocks.push(section('呈现方式', [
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
                    onCheckedChange: (value) => persist((0, core_1.updateConfig)(data, { keepPinnedFirst: value }), value ? '置顶优先' : '按手工顺序排'),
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
                    onCheckedChange: (value) => persist((0, core_1.updateConfig)(data, { showToast: value }), value ? '已开启状态提示' : '已关闭状态提示'),
                }),
                UI.Text({ text: '点气泡后显示状态提示', style: 'bodyMedium' }),
            ],
        }),
        UI.Text({
            text: '开着：点气泡后在气泡条上方显示一条状态提示，五秒后自动消失。关掉则不弹任何提示。',
            style: 'bodySmall',
            color: cDim,
        }),
        // 气泡条显示条数：1.2.1 之前 composerLimit 完全没有 UI 入口
        UI.FlowRow({
            spacing: 8,
            runSpacing: 8,
            fillMaxWidth: true,
            content: [].concat([UI.Text({ text: '气泡条显示条数', style: 'bodyMedium' })], core_1.COMPOSER_LIMITS.map(value => value === (data.config.composerLimit || 8)
                ? UI.Button({
                    text: String(value),
                    modifier: tap,
                    onClick: () => persist((0, core_1.updateConfig)(data, { composerLimit: value }), '气泡条显示 ' + value + ' 条'),
                })
                : UI.OutlinedButton({
                    content: UI.Text({ text: String(value) }),
                    modifier: tap,
                    onClick: () => persist((0, core_1.updateConfig)(data, { composerLimit: value }), '气泡条显示 ' + value + ' 条'),
                })), [
                UI.Text({
                    text: '当前 ' + (data.config.composerLimit || 8) + '，超出部分在气泡条上横向滑动查看',
                    style: 'bodySmall',
                    color: cDim,
                }),
            ]),
        }),
        // 排序方式：可与置顶优先叠加
        UI.FlowRow({
            spacing: 8,
            runSpacing: 8,
            fillMaxWidth: true,
            content: [
                UI.Text({ text: '气泡条排序', style: 'bodyMedium' }),
                data.config.sortMode === 'recent'
                    ? UI.Button({
                        text: '最近使用',
                        modifier: tap,
                        onClick: () => persist((0, core_1.updateConfig)(data, { sortMode: 'recent' }), '按最近使用排序'),
                    })
                    : UI.OutlinedButton({
                        content: UI.Text({ text: '最近使用' }),
                        modifier: tap,
                        onClick: () => persist((0, core_1.updateConfig)(data, { sortMode: 'recent' }), '按最近使用排序'),
                    }),
                data.config.sortMode === 'manual'
                    ? UI.Button({
                        text: '手工顺序',
                        modifier: tap,
                        onClick: () => persist((0, core_1.updateConfig)(data, { sortMode: 'manual' }), '按手工顺序排序'),
                    })
                    : UI.OutlinedButton({
                        content: UI.Text({ text: '手工顺序' }),
                        modifier: tap,
                        onClick: () => persist((0, core_1.updateConfig)(data, { sortMode: 'manual' }), '按手工顺序排序'),
                    }),
                UI.Text({
                    text: '「最近使用」按点过的先后排，可与置顶优先叠加',
                    style: 'bodySmall',
                    color: cDim,
                }),
            ],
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
            text: '当前：页面 ' + ((0, core_1.wantsPage)(data.config) ? '开' : '关') +
                '｜聊天内嵌 ' + ((0, core_1.wantsComposer)(data.config) ? '开' : '关'),
            style: 'bodySmall',
            color: cPrimary,
        }),
    ]));
    // AI 辅助
    blocks.push(section('✨ AI 辅助', [
        UI.Row({
            spacing: 10,
            verticalAlignment: 'center',
            content: [
                UI.Switch({
                    checked: data.config.aiEnabled !== false,
                    onCheckedChange: (value) => persist((0, core_1.updateConfig)(data, { aiEnabled: value }), value ? '已开启 AI' : '已关闭 AI'),
                }),
                UI.Text({ text: '启用 AI（气泡条上的「帮我写」）', style: 'bodyMedium' }),
            ],
        }),
        UI.Text({
            text: '关掉后，气泡条上的「帮我写」按钮和下方的批量优化一起隐藏。开启时会把你选定的当前对话最近 N 条消息' +
                '连同你的需求，经 Operit 发送给你已配置的模型——这是联网请求，内容会离开本机。' +
                '插件自身不收集、不上传任何其他数据；片段与设置只存在本机。',
            style: 'bodySmall',
            color: cDim,
        }),
        UI.Row({
            spacing: 10,
            verticalAlignment: 'center',
            content: [
                UI.Text({ text: '参考对话条数', style: 'bodyMedium' }),
                UI.Button({ text: '5', modifier: tap, onClick: () => persist((0, core_1.updateConfig)(data, { aiContextLimit: 5 }), '参考 5 条') }),
                UI.Button({ text: '10', modifier: tap, onClick: () => persist((0, core_1.updateConfig)(data, { aiContextLimit: 10 }), '参考 10 条') }),
                UI.Button({ text: '20', modifier: tap, onClick: () => persist((0, core_1.updateConfig)(data, { aiContextLimit: 20 }), '参考 20 条') }),
                UI.Text({ text: '当前 ' + (data.config.aiContextLimit || 10), style: 'bodySmall', color: cPrimary }),
            ],
        }),
        // 1.3.1：生成长度档位。只改提示词措辞——宿主的 Chat.call 没有 maxTokens 参数，
        // 真正掐断你的是功能位绑定模型的输出上限，不是这里。
        UI.Row({
            spacing: 10,
            verticalAlignment: 'center',
            content: [
                UI.Text({ text: '生成长度', style: 'bodyMedium' }),
                UI.Button({ text: '短', modifier: tap, onClick: () => persist((0, core_1.updateConfig)(data, { aiLength: 'short' }), '生成长度：短') }),
                UI.Button({ text: '标准', modifier: tap, onClick: () => persist((0, core_1.updateConfig)(data, { aiLength: 'normal' }), '生成长度：标准') }),
                UI.Button({ text: '详细', modifier: tap, onClick: () => persist((0, core_1.updateConfig)(data, { aiLength: 'detail' }), '生成长度：详细') }),
                UI.Text({
                    text: '当前 ' + (data.config.aiLength === 'short' ? '短' : data.config.aiLength === 'detail' ? '详细' : '标准'),
                    style: 'bodySmall',
                    color: cPrimary,
                }),
            ],
        }),
        UI.Text({
            text: '输出长度最终由「功能位」绑定的模型决定；被截断时插件会自动续写一次并如实提示。',
            style: 'bodySmall',
            color: cDim,
        }),
        UI.FlowRow({
            spacing: 8,
            runSpacing: 8,
            fillMaxWidth: true,
            content: [
                UI.Button({
                    text: optBusy ? '优化中…' : '批量优化全部片段',
                    modifier: tap,
                    onClick: optBusy ? () => undefined : startOptimize,
                }),
                optBusy ? UI.Button({ text: '停止', modifier: tap, onClick: stopOptimize }) : null,
            ],
        }),
        optCurrent
            ? UI.Column({
                spacing: 6,
                content: [
                    UI.Text({ text: '待确认（剩余 ' + optQueue.length + ' 条）', style: 'labelMedium', color: cPrimary }),
                    UI.Text({ text: '修改前：' + optCurrent.before.slice(0, 160), style: 'bodySmall', color: cDim }),
                    UI.Text({ text: '修改后：' + optCurrent.after.slice(0, 160), style: 'bodySmall', color: cOnSurface }),
                    UI.Row({
                        spacing: 8,
                        content: [
                            UI.Button({ text: '采用', onClick: acceptOptimize }),
                            UI.Button({ text: '保留原样', onClick: skipOptimize }),
                        ],
                    }),
                ],
            })
            : null,
        optDone > 0 ? UI.Text({ text: '已采用 ' + optDone + ' 条', style: 'labelSmall', color: cPrimary }) : null,
        UI.Text({
            text: '逐条对比确认，不会自动覆盖。每条约消耗一次模型调用。',
            style: 'bodySmall',
            color: cDim,
        }),
    ]));
    // 组合插入条：勾选 2–3 条拼成一次插入
    if (picked.length) {
        blocks.push(section('组合插入', [
            UI.Text({
                text: '已选 ' + picked.length + ' 条（最多 3 条）。按勾选顺序用空行拼成一段，一次插入。',
                style: 'bodySmall',
                color: cDim,
            }),
            UI.FlowRow({
                spacing: 8,
                runSpacing: 8,
                fillMaxWidth: true,
                content: [
                    UI.Button({ text: '组合插入', modifier: tap, onClick: insertPicked }),
                    UI.OutlinedButton({
                        content: UI.Text({ text: '清空选择' }),
                        modifier: tap,
                        onClick: () => setPicked([]),
                    }),
                ],
            }),
        ]));
    }
    // 占位符填写面板
    if (holders) {
        blocks.push(section('「' + holders.item.title + '」里有变量要填', []
            .concat(holders.names.map(name => UI.TextField({
            key: 'holder-' + name,
            label: name,
            value: holderValues[name] || '',
            onValueChange: (value) => setHolderValues({ ...holderValues, [name]: value }),
            singleLine: true,
            fillMaxWidth: true,
        })), [
            UI.Text({
                text: '{{日期}} {{时间}} 这类内置变量会自动填，不用管。留空则保留原样。',
                style: 'bodySmall',
                color: cDim,
            }),
            UI.FlowRow({
                spacing: 8,
                runSpacing: 8,
                fillMaxWidth: true,
                content: [
                    UI.Button({ text: '填好了', modifier: tap, onClick: confirmHolders }),
                    UI.OutlinedButton({
                        content: UI.Text({ text: '取消' }),
                        modifier: tap,
                        onClick: () => setHolders(null),
                    }),
                ],
            }),
        ])));
    }
    // 搜索
    const catList = ['全部'].concat((0, core_1.categoriesOf)(data));
    const catChips = catList.map(name => name === category
        ? UI.Button({ text: name, onClick: () => setCategory(name) })
        : UI.OutlinedButton({ content: UI.Text({ text: name }), onClick: () => setCategory(name) }));
    blocks.push(section('搜索过滤', [
        UI.TextField({
            label: '搜索标题 / 分类 / 内容',
            placeholder: '输入关键字，气泡会实时筛',
            value: query,
            onValueChange: setQuery,
            singleLine: true,
            fillMaxWidth: true,
        }),
        UI.FlowRow({ spacing: 8, runSpacing: 8, fillMaxWidth: true, content: catChips }),
    ]));
    // 编辑器
    if (editing) {
        const actionChips = core_1.ACTIONS.map(act => act.id === form.action
            ? UI.Button({ text: act.label, onClick: () => setForm({ ...form, action: act.id }) })
            : UI.OutlinedButton({
                content: UI.Text({ text: act.label }),
                onClick: () => setForm({ ...form, action: act.id }),
            }));
        const iconChips = core_1.ICON_CHOICES.map(choice => {
            const active = choice.icon === (form.icon || 'ChatBubble');
            const onPick = () => setForm({ ...form, icon: choice.icon });
            // 按钮上只显示中文名，图标靠 Icon 组件画；不再把 ChatBubble 这类技术名露给用户
            const inner = UI.Row({
                spacing: 4,
                verticalAlignment: 'center',
                content: [
                    UI.Icon({ name: choice.icon, size: 16, tint: active ? '#FFFFFF' : cOnSurface }),
                    active
                        ? UI.Text({ text: choice.label, style: 'labelMedium', color: '#FFFFFF' })
                        : UI.Text({ text: choice.label, style: 'labelMedium' }),
                ],
            });
            return active
                ? UI.Button({ content: inner, modifier: tap, onClick: onPick })
                : UI.OutlinedButton({ content: inner, modifier: tap, onClick: onPick });
        });
        blocks.push(section(editing === 'new' ? '新增片段' : '编辑片段', [
            UI.TextField({
                label: '标题（气泡上显示这个）',
                value: form.title,
                onValueChange: (value) => setForm({ ...form, title: value }),
                singleLine: true,
                fillMaxWidth: true,
            }),
            UI.TextField({
                label: '内容（要复制 / 发送的正文）',
                value: form.content,
                onValueChange: (value) => setForm({ ...form, content: value }),
                minLines: 4,
                maxLines: 12,
                fillMaxWidth: true,
            }),
            UI.TextField({
                label: '分类（可留空）',
                value: form.category,
                onValueChange: (value) => setForm({ ...form, category: value }),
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
                        onCheckedChange: (value) => setForm({ ...form, pinned: value }),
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
        ]));
    }
    else {
        blocks.push(section('新增', [UI.Button({ text: '添加一条片段', onClick: startCreate })]));
    }
    // 管理列表
    const listChildren = [];
    if (!bubbles.length) {
        listChildren.push(UI.Text({ text: '没有可管理的片段。', color: cDim }));
    }
    else {
        bubbles.forEach(item => {
            listChildren.push(UI.Card({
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
                                    modifier: tap,
                                    onClick: () => togglePin(item),
                                }),
                                UI.IconButton({
                                    icon: 'KeyboardArrowUp',
                                    tooltip: '上移',
                                    modifier: tap,
                                    onClick: () => moveItem(item, 'up'),
                                }),
                                UI.IconButton({
                                    icon: 'KeyboardArrowDown',
                                    tooltip: '下移',
                                    modifier: tap,
                                    onClick: () => moveItem(item, 'down'),
                                }),
                            ],
                        }),
                        UI.Text({
                            text: ACTION_LABEL[item.action] + (item.category ? ' · ' + item.category : '') +
                                '｜用过 ' + item.usedCount + ' 次' +
                                '｜' + String(item.content || '').slice(0, 60).replace(/\n/g, ' '),
                            style: 'bodySmall',
                            color: cDim,
                        }),
                        UI.Row({
                            spacing: 8,
                            verticalAlignment: 'center',
                            content: [
                                UI.Checkbox({
                                    checked: picked.indexOf(item.id) >= 0,
                                    onCheckedChange: () => togglePick(item.id),
                                }),
                                UI.Text({ text: '加入组合', style: 'bodySmall', color: cDim }),
                            ],
                        }),
                        UI.FlowRow({
                            spacing: 8,
                            runSpacing: 8,
                            fillMaxWidth: true,
                            content: [
                                UI.TextButton({ text: '用一下', modifier: tap, onClick: () => fire(item) }),
                                UI.TextButton({ text: '编辑', modifier: tap, onClick: () => startEdit(item) }),
                                UI.TextButton({ text: '删除', modifier: tap, onClick: () => deleteItem(item) }),
                            ],
                        }),
                    ],
                }),
            }));
        });
    }
    blocks.push(section('管理片段', listChildren));
    // 导入导出
    blocks.push(section('导入导出', [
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
                    onClick: () => (0, storage_1.loadData)().then(saved => setData(saved)),
                }),
            ],
        }),
    ]));
    blocks.push(UI.Text({
        text: '数据存在插件空间目录下的 prompt_bubbles/data.json；呈现方式重启后保持。',
        style: 'bodySmall',
        color: cDim,
    }));
    return UI.ScrollArea({
        fillMaxSize: true,
        content: UI.Column({ fillMaxWidth: true, padding: 16, spacing: 14, content: blocks }),
    });
}
exports.default = Page;
