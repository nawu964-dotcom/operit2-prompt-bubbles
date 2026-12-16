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
const ACTION_LABEL = { copy: '复制', send: '发送' };
/** 触控目标最小边长（dp）。 */
const TAP_MIN = 48;
/** 千分位分隔（不依赖 locale）。 */
function formatCount(n) {
    return String(Math.max(0, Math.floor(Number(n) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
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
    // ===== v1.4.0 新增状态 =====
    /** 正在查看历史版本的片段 id（空串表示没打开）。 */
    const [historyFor, setHistoryFor] = ctx.useState('historyFor', '');
    /** 单条「帮我改」的目标片段 id。 */
    const [rewriteFor, setRewriteFor] = ctx.useState('rewriteFor', '');
    /** 「帮我改」的要求输入。 */
    const [rewriteAsk, setRewriteAsk] = ctx.useState('rewriteAsk', '');
    /** 「帮我改」是否带上对话上下文。 */
    const [rewriteUseCtx, setRewriteUseCtx] = ctx.useState('rewriteUseCtx', false);
    /** 「帮我改」的生成结果（待确认）。 */
    const [rewriteDraft, setRewriteDraft] = ctx.useState('rewriteDraft', null);
    const [rewriteBusy, setRewriteBusy] = ctx.useState('rewriteBusy', false);
    /** 片段链管理：正在编辑的链 id（空串表示没在编辑）。 */
    const [chainEdit, setChainEdit] = ctx.useState('chainEdit', '');
    /** 片段链执行：当前链 id 与步骤下标（不落盘，重启回到未开始）。 */
    const [chainRun, setChainRun] = ctx.useState('chainRun', null);
    /** 链执行时占位符填写值。 */
    const [chainHolderValues, setChainHolderValues] = ctx.useState('chainHolderValues', {});
    /** 快照恢复：预览中的快照编号（0 表示没打开）。 */
    const [snapshotView, setSnapshotView] = ctx.useState('snapshotView', 0);
    /** Markdown 导出预览文本（空串表示没打开）。 */
    const [mdPreview, setMdPreview] = ctx.useState('mdPreview', '');
    /** 二次确认：记住待确认的动作（链 id / snap-N / item-id），空串表示没有。 */
    const [pendingDelete, setPendingDelete] = ctx.useState('pendingDelete', '');
    /** v1.5.0：失效提醒被点过后，把「使用统计」临时挪到「管理片段」之前。 */
    const [statsPinned, setStatsPinned] = ctx.useState('statsPinned', false);
    /** v1.5.0：导入前预览（确认后才落盘）。 */
    const [importPreview, setImportPreview] = ctx.useState('importPreview', null);
    /** 导入冲突策略。 */
    const [importMode, setImportMode] = ctx.useState('importMode', 'overwrite');
    /** 导出包含项；片段、链、配置默认勾选，敏感附属数据默认关闭。 */
    const [exportOptions, setExportOptions] = ctx.useState('exportOptions', { snippets: true, chains: true, config: true, history: false, holders: false, trash: false });
    /** 回收站折叠状态。 */
    const [trashOpen, setTrashOpen] = ctx.useState('trashOpen', false);
    /** 串行持久化队列，避免快速连续写入相互覆盖。 */
    const saveQueue = ctx.useRef('saveQueue', Promise.resolve());
    // ===== v1.4.2 新增状态 =====
    /** 编辑视图退出确认：'exit' 表示正在问「要不要丢弃改动」。 */
    const [pendingExit, setPendingExit] = ctx.useState('pendingExit', '');
    /** 进入编辑时的表单快照（JSON），用来判断有没有未保存改动。 */
    const formBase = ctx.useRef('formBase', '');
    /** editing 的最新值：draft-poll 的 effect 闭包 deps 是空数组，
     * 直接读 editing 会永远拿到初始值，所以用 ref 转一道。 */
    const editingRef = ctx.useRef('editingRef', '');
    // 每次渲染同步一次，供闭包内的定时器读取
    editingRef.current = editing;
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
        let timer = 0;
        /** 真正停掉定时器（v1.4.2：消费成功或进入编辑视图后不再空转）。 */
        const halt = () => {
            stopped = true;
            if (timer)
                clearInterval(timer);
            timer = 0;
        };
        const tick = () => {
            if (stopped || consumed)
                return;
            // v1.4.2：正在编辑就跳过这一轮，不取草稿（否则会把用户手改的内容冲掉）。
            // 注意只跳过、不停表——用户退出编辑视图后还能正常取到新草稿。
            if (editingRef.current)
                return;
            (0, storage_1.takeDraft)()
                .then(draft => {
                if (stopped || consumed)
                    return;
                if (!draft)
                    return;
                consumed = true;
                halt();
                const blank = (0, core_1.emptySnippet)();
                const filled = { ...blank, title: draft.title, content: draft.content };
                formBase.current = JSON.stringify(filled);
                setForm(filled);
                setEditing('new');
                setNotice('AI 已生成，改完再保存');
            })
                .catch(() => undefined);
        };
        tick();
        timer = setInterval(tick, 1500);
        return () => halt();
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
        // 抓取本次点击时的基准和目标；队列执行时以最新落盘数据合并差异。
        const base = data;
        setData(next);
        saveQueue.current = saveQueue.current
            .catch(() => undefined)
            .then(() => (0, storage_1.loadData)())
            .then(latest => {
            const merged = mergeRapidUpdate(latest, base, next);
            return (0, storage_1.saveData)(merged);
        })
            .then(saved => {
            setData(saved);
            if (hint)
                setNotice(hint);
        })
            .catch((cause) => {
            setError('保存失败：' + (cause instanceof Error ? cause.message : String(cause)));
        });
    }
    /**
     * 在最新落盘存档上仅应用本次相对旧页面快照的变化。
     *
     * v1.6.2 修复：
     * 1. 回收站原来整体替换，快速连删两条时后一次会把前一次覆盖掉；
     *    现在按 item.id 做增删差分合并。
     * 2. usedCount 原来直接取本次快照值，快速连点时后一次会把前一次的 +1 吞掉；
     *    现在改成叠加增量，lastUsedAt 取较新值。
     */
    function mergeRapidUpdate(latest, base, requested) {
        const merged = (0, core_1.normalizeData)(latest);
        const before = (0, core_1.normalizeData)(base);
        const after = (0, core_1.normalizeData)(requested);
        const ids = new Set(before.snippets.map(item => item.id).concat(after.snippets.map(item => item.id)));
        ids.forEach(id => {
            const oldItem = before.snippets.find(item => item.id === id);
            const newItem = after.snippets.find(item => item.id === id);
            if (JSON.stringify(oldItem) === JSON.stringify(newItem))
                return;
            const index = merged.snippets.findIndex(item => item.id === id);
            const current = index >= 0 ? merged.snippets[index] : undefined;
            if (!newItem) {
                if (index >= 0)
                    merged.snippets.splice(index, 1);
                return;
            }
            // 使用计数是累加量：在最新值上叠加本次增量，避免连点丢失。
            const counted = {
                ...newItem,
                usedCount: Math.max(0, (current ? current.usedCount : 0) + (newItem.usedCount - (oldItem ? oldItem.usedCount : 0))),
                lastUsedAt: Math.max(current ? current.lastUsedAt : 0, newItem.lastUsedAt),
            };
            if (index >= 0)
                merged.snippets[index] = counted;
            else
                merged.snippets.push(counted);
        });
        if (JSON.stringify(before.chains) !== JSON.stringify(after.chains))
            merged.chains = after.chains;
        if (JSON.stringify(before.config) !== JSON.stringify(after.config))
            merged.config = after.config;
        // v1.6.3：按日使用计数也要差分合并，否则连点丢次数。
        const oldUsage = before.usage || {};
        const newUsage = after.usage || {};
        if (JSON.stringify(oldUsage) !== JSON.stringify(newUsage)) {
            const mergedUsage = { ...(merged.usage || {}) };
            Object.keys(newUsage).forEach(key => {
                const delta = (newUsage[key] || 0) - (oldUsage[key] || 0);
                if (delta !== 0)
                    mergedUsage[key] = Math.max(0, (mergedUsage[key] || 0) + delta);
            });
            merged.usage = mergedUsage;
        }
        // 回收站：按 item.id 合并本次新增 / 移除，不做整体覆盖。
        const oldTrash = before.trash || [];
        const newTrash = after.trash || [];
        if (JSON.stringify(oldTrash) !== JSON.stringify(newTrash)) {
            const oldIds = new Set(oldTrash.map(row => row.item.id));
            const newIds = new Set(newTrash.map(row => row.item.id));
            const mergedTrash = (merged.trash || [])
                .filter(row => !oldIds.has(row.item.id) || newIds.has(row.item.id));
            newTrash.forEach(row => {
                if (oldIds.has(row.item.id))
                    return;
                if (mergedTrash.some(entry => entry.item.id === row.item.id))
                    return;
                mergedTrash.push(row);
            });
            merged.trash = mergedTrash
                .sort((a, b) => a.deletedAt - b.deletedAt)
                .slice(-50);
        }
        return merged;
    }
    /** 记一次使用并通过同一串行队列落盘。 */
    function touch(id) {
        if (!data)
            return;
        persist((0, core_1.markUsed)(data, id));
    }
    // ===== v1.4.0 处理函数 =====
    /** 从历史版本恢复（只填回表单，由用户确认后保存，不自动覆盖）。 */
    function restoreFromHistory(item, historyIndex) {
        const entry = (item.history || [])[historyIndex];
        if (!entry)
            return;
        // 把历史内容填进编辑表单，让用户确认后再保存
        const filled = { ...item, content: entry.content };
        formBase.current = JSON.stringify(filled);
        setForm(filled);
        setEditing(item.id);
        setPendingExit('');
        setHistoryFor('');
        setNotice('已把历史版本填入编辑表单，确认后点「保存」才会生效');
    }
    /** 清空某条片段的占位符记忆。 */
    function clearHolders(item) {
        if (!data)
            return;
        persist((0, core_1.clearHolderValues)(data, item.id), '已清空「' + item.title + '」的占位符记忆');
    }
    /** 开始「帮我改」。 */
    function startRewrite(item) {
        setRewriteFor(item.id);
        setRewriteAsk('');
        setRewriteDraft(null);
        setError('');
        setNotice('');
    }
    /** 执行「帮我改」：生成结果先进预览，绝不自动覆盖。 */
    function runRewrite() {
        if (!data || !rewriteFor || rewriteBusy)
            return;
        const target = data.snippets.find(s => s.id === rewriteFor);
        if (!target)
            return;
        const ask = String(rewriteAsk || '').trim();
        if (!ask) {
            setError('请先写改写要求，例如「缩短到 100 字」「换成更直接的语气」');
            return;
        }
        setRewriteBusy(true);
        setError('');
        const buildUser = (transcript) => (transcript ? '当前对话上下文（仅供参考）：\n' + transcript + '\n\n' : '') +
            '待改写的提示词：\n' + target.content;
        const task = rewriteUseCtx
            ? (0, ai_1.readContext)(data.config.aiContextLimit || 10).then(found => buildUser(found.transcript))
            : Promise.resolve(buildUser(''));
        task
            .then(user => (0, ai_1.callModelAuto)((0, ai_1.buildSystemRewrite)(ask), user, ai_1.AI_FUNCTION_TYPES[0]))
            .then(result => {
            if (!result.ok) {
                const tried = (result.tried || []).join(' → ');
                setError('改写失败：' + (result.reason || '未知') + (tried ? '（已试：' + tried + '）' : ''));
                return;
            }
            setRewriteDraft({ id: target.id, before: target.content, after: result.text });
        })
            .catch((cause) => {
            setError('改写失败：' + (cause instanceof Error ? cause.message : String(cause)));
        })
            .then(() => setRewriteBusy(false));
    }
    /** 采用「帮我改」的结果（此时才写库）。 */
    function acceptRewrite() {
        if (!data || !rewriteDraft)
            return;
        const target = data.snippets.find(s => s.id === rewriteDraft.id);
        if (!target)
            return;
        // 走 upsertSnippet，历史版本会自动记录旧内容
        const next = (0, core_1.upsertSnippet)(data, { ...target, content: rewriteDraft.after });
        persist(next, '已采用改写结果（旧内容已进历史版本）');
        setRewriteDraft(null);
        setRewriteFor('');
        setRewriteAsk('');
    }
    /** 放弃「帮我改」的结果。 */
    function discardRewrite() {
        setRewriteDraft(null);
        setError('');
        setNotice('已放弃，原内容未变');
    }
    /** 新建一条链。 */
    function createChain() {
        if (!data)
            return;
        const chain = (0, core_1.emptyChain)();
        chain.title = '新链 ' + (data.chains.length + 1);
        persist((0, core_1.upsertChain)(data, chain), '已新建链，接着选步骤');
        setChainEdit(chain.id);
    }
    /** 切换某片段是否在某条链里。 */
    function toggleChainStep(chain, snippetId) {
        if (!data)
            return;
        const has = chain.stepIds.indexOf(snippetId) >= 0;
        const stepIds = has
            ? chain.stepIds.filter(id => id !== snippetId)
            : chain.stepIds.concat([snippetId]);
        persist((0, core_1.upsertChain)(data, { ...chain, stepIds }), has ? '已移除步骤' : '已加入步骤');
    }
    /** 删除一条链。 */
    function deleteChain(chain) {
        if (!data)
            return;
        if (pendingDelete !== chain.id) {
            setPendingDelete(chain.id);
            setNotice('再点一次「确认删除」才会删掉「' + chain.title + '」');
            return;
        }
        persist((0, core_1.removeChain)(data, chain.id), '已删除链');
        setPendingDelete('');
        if (chainEdit === chain.id)
            setChainEdit('');
    }
    /** 开始执行一条链。 */
    function startChain(chain) {
        if (!data)
            return;
        const { steps } = (0, core_1.chainSteps)(data, chain.id);
        if (!steps.length) {
            setError('这条链里没有可用步骤（片段可能都被删了）');
            return;
        }
        setChainRun({ id: chain.id, step: 0 });
        setChainHolderValues({});
        setNotice('');
        setError('');
    }
    /** 走链的下一步。 */
    function nextChainStep() {
        if (!chainRun || !data)
            return;
        const { steps } = (0, core_1.chainSteps)(data, chainRun.id);
        const index = chainRun.step + 1;
        if (index >= steps.length) {
            setChainRun(null);
            setNotice('链已走完');
            return;
        }
        setChainRun({ id: chainRun.id, step: index });
        setChainHolderValues({});
    }
    /** 执行链当前这一步。 */
    function runChainStep() {
        if (!chainRun || !data)
            return;
        const { steps } = (0, core_1.chainSteps)(data, chainRun.id);
        const item = steps[chainRun.step];
        if (!item) {
            setError('当前步骤的片段已不存在');
            return;
        }
        const names = (0, core_1.extractPlaceholders)(item.content);
        const needFill = names.filter(n => (0, core_1.builtinPlaceholder)(n) === null);
        if (needFill.length) {
            // 有需要填的占位符：先弹填写区
            setHolders({ item, names });
            setHolderValues((0, core_1.holderPrefill)(item));
            return;
        }
        exec(item, (0, core_1.applyPlaceholders)(item.content, (0, core_1.holderPrefill)(item)));
    }
    /** 打开 Markdown 导出预览。 */
    function previewMarkdown() {
        if (!data)
            return;
        setMdPreview((0, core_1.exportMarkdown)(data));
        setNotice('');
    }
    /** 确认保存 Markdown 导出。 */
    function saveMarkdown() {
        const text = mdPreview;
        if (!text)
            return;
        // 落到插件数据目录，文件名带时间戳
        (0, storage_1.resolveDir)()
            .then(dir => {
            const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
            const path = dir + '/bubbles-' + stamp + '.md';
            return Tools.Files.write(path, text).then(() => path);
        })
            .then(path => {
            setNotice('已导出到：' + path);
            setMdPreview('');
        })
            .catch((cause) => {
            setError('导出失败：' + (cause instanceof Error ? cause.message : String(cause)));
        });
    }
    /** 从快照恢复（覆盖当前存档）。 */
    function restoreSnapshot(index) {
        if (pendingDelete !== 'snap-' + index) {
            setPendingDelete('snap-' + index);
            setNotice('再点一次「确认恢复」才会用快照 ' + index + ' 覆盖当前存档');
            return;
        }
        (0, storage_1.readSnapshot)(index)
            .then(snap => {
            if (!snap) {
                setError('快照 ' + index + ' 读不到或已损坏');
                return;
            }
            persist(snap, '已从快照 ' + index + ' 恢复（' + snap.snippets.length + ' 条片段）');
            setSnapshotView(0);
            setPendingDelete('');
        })
            .catch((cause) => {
            setError('恢复失败：' + (cause instanceof Error ? cause.message : String(cause)));
        });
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
        const names = (0, core_1.extractPlaceholders)(item.content);
        const needFill = names.filter(name => (0, core_1.builtinPlaceholder)(name) === null);
        if (!needFill.length) {
            exec(item, (0, core_1.applyPlaceholders)(item.content, {}));
            return;
        }
        if (needFill.indexOf('对话标题') < 0) {
            setHolderValues({});
            setHolders({ item, names: needFill });
            return;
        }
        // 只有「对话标题」需要宿主取值，其余分支保持同步
        (0, actions_1.currentChatTitle)()
            .then(title => {
            if (!title) {
                // 取不到：回落到让用户手填
                setHolderValues({});
                setHolders({ item, names: needFill });
                return;
            }
            const rest = needFill.filter(name => name !== '对话标题');
            if (!rest.length) {
                exec(item, (0, core_1.applyPlaceholders)(item.content, { 对话标题: title }));
                return;
            }
            setHolderValues({ 对话标题: title });
            setHolders({ item, names: rest });
        })
            .catch(() => {
            setHolderValues({});
            setHolders({ item, names: needFill });
        });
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
    /** 组合复制：把勾选的 2–3 条按顺序拼成一次复制（v1.6.5：插入已下线）。 */
    function copyPicked() {
        if (!data)
            return;
        const list = picked
            .map(id => data.snippets.filter(item => item.id === id)[0])
            .filter((item) => !!item);
        if (!list.length) {
            setError('先勾选 2–3 条再组合复制');
            return;
        }
        setPicked([]);
        setNotice('');
        setError('');
        (0, actions_1.currentChatTitle)()
            .then(title => {
            const values = title ? { 对话标题: title } : {};
            return (0, core_1.joinSnippets)(list.map(item => ({ ...item, content: (0, core_1.applyPlaceholders)(item.content, values) })));
        })
            .then(text => (0, actions_1.runAction)({ ...list[0], action: 'copy' }, undefined, text))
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
    /** v1.5.0 停在这里：停在当前这条待确认处，后续不再发起调用。 */
    function pauseOptimize() {
        optStop.current = true;
        const dropped = optQueue.length; // 含当前待确认那条
        setOptBusy(false);
        setOptQueue([]);
        setOptCurrent(null);
        setNotice('已采用 ' + optDone + ' 条 / 放弃 ' + dropped + ' 条');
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
        const blank = (0, core_1.emptySnippet)();
        formBase.current = JSON.stringify(blank);
        setForm(blank);
        setEditing('new');
        setPendingExit('');
        setError('');
        setNotice('');
    }
    /**
     * 编辑片段。
     * @param item 片段
     */
    function startEdit(item) {
        const filled = { ...item };
        formBase.current = JSON.stringify(filled);
        setForm(filled);
        setEditing(item.id);
        setPendingExit('');
        setError('');
        setNotice('');
    }
    /** 表单是否有未保存改动。 */
    function formDirty() {
        if (!editing)
            return false;
        try {
            return JSON.stringify(form) !== formBase.current;
        }
        catch {
            return true;
        }
    }
    /** 真正退出编辑视图（丢弃改动）。 */
    function discardEdit() {
        setEditing('');
        setForm((0, core_1.emptySnippet)());
        setPendingExit('');
    }
    /** 取消编辑：有改动先二次确认，没改动直接退。 */
    function cancelEdit() {
        if (formDirty()) {
            setPendingExit('exit');
            return;
        }
        discardEdit();
    }
    /** 二次确认里的「丢弃并返回」。 */
    function confirmExit() {
        discardEdit();
    }
    /** 二次确认里的「继续编辑」。 */
    function stayEdit() {
        setPendingExit('');
    }
    /** 提交表单。 */
    function submitForm() {
        const title = String(form.title || '').trim();
        if (!title) {
            setError('标题不能空着，不然气泡上看不出是什么');
            return;
        }
        persist((0, core_1.upsertSnippet)(data, form), '已保存：' + title);
        // 已保存，表单内容就是最新的，直接退出不弹「有改动」确认
        discardEdit();
    }
    /**
     * 删除片段。
     * @param item 片段
     */
    function deleteItem(item) {
        persist((0, core_1.trashSnippet)(data, item.id), '已移入回收站：' + item.title);
        if (editing === item.id)
            discardEdit();
    }
    /**
     * v1.5.0 克隆一条片段：紧跟原片段之后插入「（副本）」，不弹二次确认。
     * @param item 片段
     */
    function cloneItem(item) {
        const next = (0, core_1.cloneSnippet)(data, item.id);
        const created = next.snippets.find(row => row.title === item.title + '（副本）' && row.id !== item.id);
        persist(next, '已克隆：' + (created ? created.title : item.title + '（副本）'));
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
        // v1.5.0：裁剪交给 core 的导出选项，页面不再手工拆 JSON。
        // 勾了「片段」才导片段；链与配置合并成一个开关，两个都勾才带上。
        const source = exportOptions.snippets ? data : { ...data, snippets: [] };
        const content = (0, core_1.exportPayload)(source, {
            includeHistory: exportOptions.history,
            includeHolderValues: exportOptions.holders,
            includeChains: exportOptions.chains,
            includeConfig: exportOptions.config,
            includeTrash: exportOptions.trash,
        });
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
        // v1.5.0 修复：先清掉上一次的预览。否则第二次选文件解析失败时，
        // 屏幕上还挂着上一份文件的预览，用户可能误点「确认导入」把上一份数据写进去。
        setImportPreview(null);
        picker({ picker: 'document', mimeTypes: ['application/json'] })
            .then(picked => {
            const file = picked && picked.files && picked.files[0];
            if (!file || !file.path) {
                setNotice('没有选文件');
                return null;
            }
            return (0, storage_1.readText)(file.path).then(text => {
                // v1.5.0：只算预览、不落盘，确认后才写入
                const preview = previewForImport(text, importMode);
                setImportPreview({ ...preview, payload: text, mode: importMode });
                setError('');
                setNotice('');
                return null;
            });
        })
            .catch((cause) => {
            setImportPreview(null);
            setError('导入失败：' + (cause instanceof Error ? cause.message : String(cause)));
        });
    }
    /** 页面策略直接传给 core，三种策略分别执行。 */
    function previewForImport(text, mode) { return (0, core_1.computeImportPreview)(data, text, mode); }
    function applyImport(text, mode) { return (0, core_1.importPayload)(data, text, mode); }
    /** 确认导入：真的落盘。 */
    function confirmImport() {
        if (!importPreview)
            return;
        const result = applyImport(importPreview.payload, importPreview.mode);
        setImportPreview(null);
        persist(result.data, '已导入：新增 ' + result.added + ' / 覆盖 ' + result.updated + ' / 跳过 ' + result.skipped);
    }
    /** 取消导入：清空预览，不动数据。 */
    function cancelImport() {
        setImportPreview(null);
        setNotice('已取消导入');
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
     * @param key 稳定标识（v1.4.2：重渲染时宿主复用同一节点，避免位置漂移）
     */
    function section(title, children, key) {
        return UI.Card({
            key: key ? 'sec-' + key : undefined,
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
     * 一条不参与布局的提示胶囊。
     * @param text 文字
     * @param bg 底色
     */
    function noticePill(text, bg) {
        return UI.Surface({
            containerColor: bg,
            shape: { type: 'pill' },
            content: UI.Row({
                verticalAlignment: 'center',
                padding: { start: 14, end: 14, top: 7, bottom: 7 },
                content: [
                    UI.Text({
                        text,
                        style: 'labelMedium',
                        color: '#FFFFFF',
                        maxLines: 3,
                    }),
                ],
            }),
        });
    }
    /**
     * 提示浮层（v1.4.2）：align + offset + zIndex，只做视觉平移，
     * 出现与消失都不改变页面内容高度，页面不会因此上下跳。
     */
    function noticeLayer() {
        if (!notice && !error)
            return null;
        const rows = [];
        if (notice)
            rows.push(noticePill(notice, cPrimary));
        if (error)
            rows.push(noticePill(error, cError));
        return UI.Box({
            modifier: ctx.Modifier.align('bottomStart').offset(0, -20).zIndex(20),
            content: [UI.Column({ spacing: 6, content: rows })],
        });
    }
    /**
     * 编辑视图（v1.4.2 A 档）：整页只渲染顶部操作栏 + 表单，
     * ScrollArea 从顶部开始，表单天然就在视口里，不需要滚动定位。
     */
    function buildEditorView() {
        const actionChips = core_1.ACTIONS.map(act => act.id === form.action
            ? UI.Button({ text: act.label, modifier: tap, onClick: () => setForm({ ...form, action: act.id }) })
            : UI.OutlinedButton({
                content: UI.Text({ text: act.label }),
                modifier: tap,
                onClick: () => setForm({ ...form, action: act.id }),
            }));
        const iconChips = core_1.ICON_CHOICES.map(choice => {
            const active = choice.icon === (form.icon || 'ChatBubble');
            const onPick = () => setForm({ ...form, icon: choice.icon });
            // 按钮上只显示中文名，图标靠 Icon 组件画；不把 ChatBubble 这类技术名露给用户
            const inner = UI.Row({
                spacing: 4,
                verticalAlignment: 'center',
                content: [
                    UI.Icon({ name: choice.icon, size: 16, tint: active ? '#FFFFFF' : cOnSurface }),
                    UI.Text({ text: choice.label, style: 'labelMedium', color: active ? '#FFFFFF' : cOnSurface }),
                ],
            });
            return active
                ? UI.Button({ content: inner, modifier: tap, onClick: onPick })
                : UI.OutlinedButton({ content: inner, modifier: tap, onClick: onPick });
        });
        const head = [
            UI.Row({
                fillMaxWidth: true,
                verticalAlignment: 'center',
                content: [
                    UI.IconButton({
                        icon: 'ArrowBack',
                        modifier: ctx.Modifier.defaultMinSize(TAP_MIN, TAP_MIN),
                        onClick: cancelEdit,
                    }),
                    UI.Spacer({ width: 6 }),
                    UI.Box({
                        weight: 1,
                        content: [
                            UI.Text({
                                text: editing === 'new' ? '新增片段' : '编辑片段',
                                style: 'titleMedium',
                            }),
                        ],
                    }),
                    UI.Button({ text: '保存', modifier: tap, onClick: submitForm }),
                    UI.Spacer({ width: 6 }),
                    UI.TextButton({ text: '取消', modifier: tap, onClick: cancelEdit }),
                ],
            }),
        ];
        // 未保存改动的二次确认
        if (pendingExit === 'exit') {
            head.push(UI.Surface({
                containerColor: cSurface,
                shape: { type: 'pill' },
                content: UI.Column({
                    padding: 14,
                    spacing: 10,
                    content: [
                        UI.Text({ text: '表单里还有没保存的改动，返回就丢了。', style: 'bodyMedium', color: cOnSurface }),
                        UI.FlowRow({
                            spacing: 8,
                            runSpacing: 8,
                            fillMaxWidth: true,
                            content: [
                                UI.Button({ text: '丢弃并返回', modifier: tap, onClick: confirmExit }),
                                UI.OutlinedButton({ content: UI.Text({ text: '继续编辑' }), modifier: tap, onClick: stayEdit }),
                            ],
                        }),
                    ],
                }),
            }));
        }
        head.push(UI.TextField({
            label: '标题（气泡上显示这个）',
            value: form.title,
            onValueChange: (value) => setForm({ ...form, title: value }),
            singleLine: true,
            fillMaxWidth: true,
        }), UI.TextField({
            label: '内容（要复制 / 发送的正文）',
            value: form.content,
            onValueChange: (value) => setForm({ ...form, content: value }),
            minLines: 6,
            maxLines: 16,
            fillMaxWidth: true,
        }), UI.Text({
            text: formatCount(form.content.length) + ' 字 · 约 ' + formatCount((0, core_1.estimateTokens)(form.content)) + ' token（估算）',
            style: 'bodySmall',
            color: cDim,
        }), UI.TextField({
            label: '分类（可留空）',
            value: form.category,
            onValueChange: (value) => setForm({ ...form, category: value }),
            singleLine: true,
            fillMaxWidth: true,
        }), UI.Text({ text: '点一下做什么', style: 'labelLarge' }), UI.FlowRow({ spacing: 8, runSpacing: 8, fillMaxWidth: true, content: actionChips }), UI.Text({ text: '图标', style: 'labelLarge' }), UI.FlowRow({ spacing: 8, runSpacing: 8, fillMaxWidth: true, content: iconChips }), UI.Row({
            spacing: 10,
            verticalAlignment: 'center',
            content: [
                UI.Switch({
                    checked: form.pinned,
                    onCheckedChange: (value) => setForm({ ...form, pinned: value }),
                }),
                UI.Text({ text: '置顶这个气泡', style: 'bodyMedium' }),
            ],
        }), UI.TextButton({
            text: '清空占位符记忆',
            modifier: tap,
            onClick: () => {
                const target = data.snippets.find(s => s.id === form.id);
                if (!target) {
                    setNotice('新片段还没有保存，没有记忆可清');
                    return;
                }
                clearHolders(target);
            },
        }));
        return UI.Box({
            fillMaxSize: true,
            content: [
                UI.ScrollArea({
                    fillMaxSize: true,
                    content: UI.Column({ fillMaxWidth: true, padding: 16, spacing: 14, content: head }),
                }),
                noticeLayer(),
            ],
        });
    }
    /**
     * 生成一个胶囊气泡。
     * @param item 片段
     */
    function pill(item) {
        const accent = item.pinned ? cPrimary : cOnSurface;
        const showDot = data.config.showCategoryDot !== false && !!String(item.category || '').trim();
        const dot = showDot
            ? UI.Box({
                // v1.4.0 分类色点：只占一个固定 8dp 方块，不改变胶囊高度
                modifier: ctx.Modifier
                    .size(8, 8)
                    .background((0, core_1.categoryColor)(item.category), { type: 'circle' }),
                content: [],
            })
            : null;
        return UI.Surface({
            key: 'pill-' + item.id,
            containerColor: cSurface,
            shape: { type: 'pill' },
            onClick: () => fire(item),
            content: UI.Row({
                verticalAlignment: 'center',
                padding: { start: 14, end: 10, top: 9, bottom: 9 },
                content: [
                    dot,
                    showDot ? UI.Spacer({ width: 6 }) : null,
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
    // v1.4.2 A 档：编辑期间整页切到编辑视图，列表不渲染，
    // 表单从顶部开始，点「编辑」后立刻就在眼前，也不需要滚动定位。
    if (editing) {
        return buildEditorView();
    }
    const blocks = [];
    // v1.4.1：不常用区块统一收在这里，最后追加到页面底部
    const advanced = [];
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
    // 气泡排（v1.4.0：搜索改为标题 + 正文 + 拼音首字母）
    const searched = (0, core_1.searchSnippets)(data.snippets, query, category);
    const bubbles = (0, core_1.sortSnippets)(searched.items, data.config.keepPinnedFirst, data.config.sortMode);
    const hits = searched.hits;
    const bubbleChildren = [];
    if (!bubbles.length) {
        bubbleChildren.push(UI.Text({
            text: data.snippets.length ? '这组里没匹配到气泡，换个搜索词试试。' : '还没有片段，下面添加第一条。',
            color: cDim,
        }));
    }
    else {
        bubbleChildren.push(UI.FlowRow({ spacing: 8, runSpacing: 8, fillMaxWidth: true, content: bubbles.map(pill) }));
        // 正文命中：显示上下文片段（前后各 20 字）
        const contentHits = bubbles.filter(item => hits[item.id] === 'content');
        if (contentHits.length) {
            bubbleChildren.push(UI.Text({ text: '正文命中：', style: 'bodySmall', color: cPrimary }));
            for (const item of contentHits.slice(0, 5)) {
                bubbleChildren.push(UI.Text({
                    text: '· ' + item.title + '：' + (0, core_1.contentExcerpt)(item.content, query),
                    style: 'bodySmall',
                    color: cDim,
                }));
            }
        }
    }
    bubbleChildren.push(UI.Text({
        text: '共 ' + bubbles.length + ' / ' + data.snippets.length + ' 条气泡' +
            (chatId ? '｜当前对话已就绪' : '｜没有活动对话，发送会不可用'),
        style: 'bodySmall',
        color: cDim,
    }));
    blocks.push(section('点一下就用', bubbleChildren, 'bubbles'));
    // 提示条（v1.4.2）：不再作为参与布局的卡片，改由页面末尾的 noticeLayer() 画成浮层，
    // 出现与消失都不改变内容高度，页面不会因此上下跳。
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
        UI.Row({
            spacing: 10,
            verticalAlignment: 'center',
            content: [
                UI.Switch({
                    checked: data.config.recentDot !== false,
                    onCheckedChange: (value) => persist((0, core_1.updateConfig)(data, { recentDot: value }), value ? '已开启刚用过标记' : '已关闭刚用过标记'),
                }),
                UI.Text({ text: '气泡上标出刚用过的片段', style: 'bodyMedium' }),
            ],
        }),
        UI.Text({ text: '点过 10 分钟内的片段会在气泡右侧显示一个小圆点，不改变气泡高度。', style: 'bodySmall', color: cDim }),
        // 气泡条显示条数：标签、按钮、说明各占独立行，不再塞进同一个 FlowRow
        UI.Text({ text: '气泡条显示条数', style: 'bodyMedium' }),
        UI.FlowRow({
            spacing: 8,
            runSpacing: 8,
            fillMaxWidth: true,
            content: core_1.COMPOSER_LIMITS.map(value => value === (data.config.composerLimit || 8)
                ? UI.Button({
                    text: String(value),
                    modifier: tap,
                    onClick: () => persist((0, core_1.updateConfig)(data, { composerLimit: value }), '气泡条显示 ' + value + ' 条'),
                })
                : UI.OutlinedButton({
                    content: UI.Text({ text: String(value) }),
                    modifier: tap,
                    onClick: () => persist((0, core_1.updateConfig)(data, { composerLimit: value }), '气泡条显示 ' + value + ' 条'),
                })),
        }),
        UI.Text({
            text: '当前 ' + (data.config.composerLimit || 8) + '，超出部分在气泡条上横向滑动查看',
            style: 'bodySmall',
            color: cDim,
        }),
        // 排序方式：标签、按钮、说明各占独立行
        UI.Text({ text: '气泡条排序', style: 'bodyMedium' }),
        UI.FlowRow({
            spacing: 8,
            runSpacing: 8,
            fillMaxWidth: true,
            content: [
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
            ],
        }),
        UI.Text({
            text: '「最近使用」按点过的先后排，可与置顶优先叠加',
            style: 'bodySmall',
            color: cDim,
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
    ], 'mode'));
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
                            UI.Button({ text: '停在这里', onClick: pauseOptimize }),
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
    ], 'ai'));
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
                    UI.Button({ text: '组合复制', modifier: tap, onClick: copyPicked }),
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
            label: '搜标题 / 正文 / 拼音首字母',
            placeholder: '输入关键字，气泡会实时筛（jjd 可匹配「交接文档」）',
            value: query,
            onValueChange: setQuery,
            singleLine: true,
            fillMaxWidth: true,
        }),
        UI.FlowRow({ spacing: 8, runSpacing: 8, fillMaxWidth: true, content: catChips }),
    ], 'search'));
    // 编辑器（v1.4.2：不再内联在页面中部，改为整页编辑视图）
    if (!editing) {
        blocks.push(section('新增', [UI.Button({ text: '添加一条片段', modifier: tap, onClick: startCreate })]));
    }
    // 管理列表
    // v1.5.0：使用统计要在「管理片段」标题下先放一行失效提醒，所以先算好 report
    const report = (0, core_1.usageReport)(data);
    const unknownById = {};
    data.snippets.forEach(item => { unknownById[item.id] = (0, core_1.unknownPlaceholders)(item.content); });
    const listChildren = [];
    // v1.5.0 修复：这行原本是裸 Text 加 clickable，没有任何可点的视觉暗示，
    // 用户根本不知道它能点。改用 TextButton并在文案里写明动作；
    // 不加 tap（48dp），否则这一行小字会变成一个很重的大按钮，与原观感不符。
    const staleLine = report.neverUsed.length || report.stale.length
        ? UI.TextButton({
            text: report.neverUsed.length + ' 条从未用过 · ' + report.stale.length + ' 条超过 30 天没用 · ' +
                (statsPinned ? '收起统计' : '点一下看统计'),
            onClick: () => setStatsPinned(!statsPinned),
        })
        : null;
    if (staleLine)
        listChildren.unshift(staleLine);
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
                        unknownById[item.id] && unknownById[item.id].length
                            ? UI.Text({ text: '⚠ 未定义占位符：' + unknownById[item.id].join('、'), style: 'bodySmall', color: cError })
                            : null,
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
                                UI.TextButton({ text: '克隆', modifier: tap, onClick: () => cloneItem(item) }),
                                UI.TextButton({ text: '帮我改', modifier: tap, onClick: () => startRewrite(item) }),
                                UI.TextButton({
                                    text: '历史' + (item.history && item.history.length ? ' ' + item.history.length : ''),
                                    modifier: tap,
                                    onClick: () => setHistoryFor(historyFor === item.id ? '' : item.id),
                                }),
                                UI.TextButton({ text: '删除', modifier: tap, onClick: () => deleteItem(item) }),
                            ],
                        }),
                        // 历史版本面板（v1.4.0）：点一条填回编辑表单，不自动覆盖
                        historyFor === item.id
                            ? UI.Column({
                                spacing: 6,
                                content: (item.history && item.history.length
                                    ? item.history.map((entry, index) => UI.Row({
                                        spacing: 8,
                                        verticalAlignment: 'center',
                                        content: [
                                            UI.Text({
                                                text: '#' + (index + 1) + '  ' +
                                                    (entry.savedAt ? new Date(entry.savedAt).toLocaleString() : '时间未知') +
                                                    '  ' + entry.content.length + ' 字',
                                                style: 'bodySmall',
                                                color: cDim,
                                            }),
                                            UI.TextButton({
                                                text: '恢复此版本',
                                                modifier: tap,
                                                onClick: () => restoreFromHistory(item, index),
                                            }),
                                        ],
                                    }))
                                    : [UI.Text({ text: '还没有历史版本（编辑保存过才会有）', style: 'bodySmall', color: cDim })]),
                            })
                            : null,
                    ],
                }),
            }));
        });
    }
    const trashItems = (data.trash || []);
    listChildren.push(UI.Column({ spacing: 6, content: [
            UI.TextButton({ text: '回收站（' + trashItems.length + '）' + (trashOpen ? '　收起' : '　展开'), modifier: tap, onClick: () => setTrashOpen(!trashOpen) }),
            trashOpen ? UI.Column({ spacing: 6, content: trashItems.length ? trashItems.flatMap(row => [
                    UI.Row({ spacing: 8, verticalAlignment: 'center', content: [
                            UI.Text({ text: row.item.title + ' · ' + (row.deletedAt > 0 ? new Date(row.deletedAt).toLocaleDateString() : '时间未知'), style: 'bodySmall', color: cDim }),
                            UI.TextButton({ text: '恢复', modifier: tap, onClick: () => persist((0, core_1.restoreTrashedSnippet)(data, row.item.id), '已恢复：' + row.item.title) }),
                            UI.TextButton({ text: '永久删除', modifier: tap, onClick: () => { if (pendingDelete !== 'purge:' + row.item.id) {
                                    setPendingDelete('purge:' + row.item.id);
                                    setNotice('再点一次「永久删除」确认');
                                    return;
                                } const next = (0, core_1.normalizeData)(data); next.trash = (next.trash || []).filter(entry => entry.item.id !== row.item.id); setPendingDelete(''); persist(next, '已永久删除：' + row.item.title); } }),
                        ] }),
                ]) : [UI.Text({ text: '回收站为空', style: 'bodySmall', color: cDim })] }) : null,
            trashOpen && trashItems.length ? UI.Row({ spacing: 8, content: [
                    UI.TextButton({ text: '清理超过 30 天', modifier: tap, onClick: () => { const next = (0, core_1.purgeTrash)(data); const left = (next.trash || []).length; persist(next, left === trashItems.length ? '没有超过 30 天的条目' : '已清理 ' + (trashItems.length - left) + ' 条过期项'); } }),
                    UI.TextButton({ text: '清空回收站', modifier: tap, onClick: () => { if (pendingDelete !== 'purge:all') {
                            setPendingDelete('purge:all');
                            setNotice('再点一次「清空回收站」确认');
                            return;
                        } setPendingDelete(''); persist((0, core_1.emptyTrash)(data), '已清空回收站'); } }),
                ] }) : null,
        ] }));
    // ===== v1.4.0 新区块 =====
    // 「帮我改」面板
    if (rewriteFor) {
        const target = data.snippets.find(s => s.id === rewriteFor);
        const rewriteChildren = [];
        if (target) {
            rewriteChildren.push(UI.Text({ text: '目标片段：' + target.title, style: 'bodyMedium', color: cPrimary }));
            rewriteChildren.push(UI.Text({
                text: '原文（' + target.content.length + ' 字）：' + String(target.content).slice(0, 80).replace(/\n/g, ' '),
                style: 'bodySmall',
                color: cDim,
            }));
            rewriteChildren.push(UI.TextField({
                value: rewriteAsk,
                onValueChange: (v) => setRewriteAsk(v),
                placeholder: '改写要求，例如：缩短到 100 字 / 换成更直接的语气 / 加上输出格式要求',
            }));
            rewriteChildren.push(UI.Row({
                spacing: 8,
                verticalAlignment: 'center',
                content: [
                    UI.Checkbox({
                        checked: rewriteUseCtx,
                        onCheckedChange: (v) => setRewriteUseCtx(v),
                    }),
                    UI.Text({ text: '带上当前对话最近 N 条作参考', style: 'bodySmall', color: cOnSurface }),
                ],
            }));
            rewriteChildren.push(UI.FlowRow({
                spacing: 8,
                runSpacing: 8,
                fillMaxWidth: true,
                content: [
                    UI.Button({
                        text: rewriteBusy ? '改写中…' : '开始改写',
                        modifier: tap,
                        onClick: rewriteBusy ? () => undefined : runRewrite,
                    }),
                    UI.Button({
                        text: '关闭',
                        modifier: tap,
                        onClick: () => {
                            setRewriteFor('');
                            setRewriteDraft(null);
                        },
                    }),
                ],
            }));
            if (rewriteDraft) {
                rewriteChildren.push(UI.Text({ text: '—— 改写结果（确认后才入库）——', style: 'bodySmall', color: cPrimary }));
                rewriteChildren.push(UI.ScrollArea({
                    axis: 'vertical',
                    height: 160,
                    content: UI.Text({ text: rewriteDraft.after, style: 'bodySmall', color: cOnSurface }),
                }));
                rewriteChildren.push(UI.FlowRow({
                    spacing: 8,
                    runSpacing: 8,
                    fillMaxWidth: true,
                    content: [
                        UI.Button({ text: '采用', modifier: tap, onClick: acceptRewrite }),
                        UI.Button({ text: '放弃', modifier: tap, onClick: discardRewrite }),
                    ],
                }));
            }
            rewriteChildren.push(UI.Text({
                text: '改写会联网：需求与片段正文会经 Operit 发送给你已配置的模型。',
                style: 'bodySmall',
                color: cDim,
            }));
        }
        blocks.push(section('帮我改', rewriteChildren, 'rewrite'));
    }
    // 片段链
    const chainChildren = [];
    if (chainRun) {
        const chain = data.chains.find(c => c.id === chainRun.id);
        const { steps, missing } = (0, core_1.chainSteps)(data, chainRun.id);
        const current = steps[chainRun.step];
        if (chain) {
            chainChildren.push(UI.Text({
                text: '正在走「' + chain.title + '」 第 ' + (chainRun.step + 1) + '/' + steps.length + ' 步',
                style: 'bodyMedium',
                color: cPrimary,
            }));
            if (missing.length) {
                chainChildren.push(UI.Text({
                    text: '⚠ 有 ' + missing.length + ' 个步骤的片段已被删除，已自动跳过',
                    style: 'bodySmall',
                    color: cError,
                }));
            }
            if (current) {
                chainChildren.push(UI.Text({ text: '当前步骤：' + current.title, style: 'bodySmall', color: cOnSurface }));
                chainChildren.push(UI.ScrollArea({
                    axis: 'vertical',
                    height: 120,
                    content: UI.Text({ text: current.content, style: 'bodySmall', color: cDim }),
                }));
            }
            chainChildren.push(UI.FlowRow({
                spacing: 8,
                runSpacing: 8,
                fillMaxWidth: true,
                content: [
                    UI.Button({ text: '执行这一步', modifier: tap, onClick: runChainStep }),
                    UI.Button({ text: '下一步', modifier: tap, onClick: nextChainStep }),
                    UI.Button({
                        text: '结束',
                        modifier: tap,
                        onClick: () => {
                            setChainRun(null);
                            setNotice('已结束链');
                        },
                    }),
                ],
            }));
        }
        void chainHolderValues;
    }
    else {
        chainChildren.push(UI.FlowRow({
            spacing: 8,
            runSpacing: 8,
            fillMaxWidth: true,
            content: [UI.Button({ text: '新建链', modifier: tap, onClick: createChain })],
        }));
        if (!data.chains.length) {
            chainChildren.push(UI.Text({ text: '还没有链。把几条片段串起来，点一下分步走。', style: 'bodySmall', color: cDim }));
        }
        for (const chain of data.chains) {
            const { steps, missing } = (0, core_1.chainSteps)(data, chain.id);
            chainChildren.push(UI.Column({
                spacing: 6,
                content: [
                    UI.Row({
                        spacing: 8,
                        verticalAlignment: 'center',
                        content: [
                            UI.Text({ text: chain.title + '（' + steps.length + ' 步）', style: 'bodyMedium', color: cOnSurface }),
                            missing.length
                                ? UI.Text({ text: '⚠ ' + missing.length + ' 步已失效', style: 'bodySmall', color: cError })
                                : UI.Text({ text: '', style: 'bodySmall', color: cDim }),
                        ],
                    }),
                    UI.FlowRow({
                        spacing: 8,
                        runSpacing: 8,
                        fillMaxWidth: true,
                        content: [
                            UI.TextButton({ text: '开始', modifier: tap, onClick: () => startChain(chain) }),
                            UI.TextButton({
                                text: chainEdit === chain.id ? '收起步骤' : '选步骤',
                                modifier: tap,
                                onClick: () => setChainEdit(chainEdit === chain.id ? '' : chain.id),
                            }),
                            UI.TextButton({
                                text: pendingDelete === chain.id ? '确认删除' : '删除',
                                modifier: tap,
                                onClick: () => deleteChain(chain),
                            }),
                        ],
                    }),
                    chainEdit === chain.id
                        ? UI.Column({
                            spacing: 4,
                            content: data.snippets.map(item => UI.Row({
                                spacing: 8,
                                verticalAlignment: 'center',
                                content: [
                                    UI.Checkbox({
                                        checked: chain.stepIds.indexOf(item.id) >= 0,
                                        onCheckedChange: () => toggleChainStep(chain, item.id),
                                    }),
                                    UI.Text({
                                        text: '第 ' + (chain.stepIds.indexOf(item.id) >= 0 ? chain.stepIds.indexOf(item.id) + 1 : '-') +
                                            ' 步 · ' + item.title,
                                        style: 'bodySmall',
                                        color: cOnSurface,
                                    }),
                                ],
                            })),
                        })
                        : null,
                ],
            }));
        }
    }
    advanced.push(section('片段链（分步工作流）', chainChildren, 'chains'));
    // 使用统计与清理建议（report 已在「管理片段」之前算好并复用）
    const statChildren = [
        UI.Text({
            text: '共 ' + report.total + ' 条片段 ｜ ' + report.categories + ' 个分类 ｜ 累计点击 ' + report.totalUses + ' 次',
            style: 'bodySmall',
            color: cPrimary,
        }),
        ...(0, core_1.usageByDayFromData)(data, 7).map(row => {
            const max = Math.max(1, ...(0, core_1.usageByDayFromData)(data, 7).map(day => day.count));
            const bar = '█'.repeat(Math.max(0, Math.round((row.count / max) * 12))) || '·';
            return UI.Text({ text: row.date.slice(5) + '  ' + bar + '  ' + row.count, style: 'bodySmall', color: cDim });
        }),
        UI.Text({ text: '从未用过（建议删）：' + report.neverUsed.length + ' 条', style: 'bodySmall', color: cOnSurface }),
        ...report.neverUsed.slice(0, 5).map(item => UI.Row({
            spacing: 8,
            verticalAlignment: 'center',
            content: [
                UI.Text({ text: '· ' + item.title, style: 'bodySmall', color: cDim }),
                UI.TextButton({
                    text: pendingDelete === item.id ? '确认删除' : '删除',
                    modifier: tap,
                    onClick: () => {
                        if (pendingDelete !== item.id) {
                            setPendingDelete(item.id);
                            setNotice('再点一次「确认删除」才会删掉「' + item.title + '」');
                            return;
                        }
                        setPendingDelete('');
                        deleteItem(item);
                    },
                }),
            ],
        })),
        UI.Text({ text: '超过 30 天没用（建议归档）：' + report.stale.length + ' 条', style: 'bodySmall', color: cOnSurface }),
        ...report.stale.slice(0, 5).map(item => UI.Text({ text: '· ' + item.title + '（上次 ' + new Date(item.lastUsedAt).toLocaleDateString() + '）', style: 'bodySmall', color: cDim })),
        UI.Text({ text: '高频使用（建议置顶）：' + report.frequent.length + ' 条', style: 'bodySmall', color: cOnSurface }),
        ...report.frequent.map(item => UI.Row({
            spacing: 8,
            verticalAlignment: 'center',
            content: [
                UI.Text({ text: '· ' + item.title + '（' + item.usedCount + ' 次）', style: 'bodySmall', color: cDim }),
                item.pinned
                    ? UI.Text({ text: '已置顶', style: 'bodySmall', color: cPrimary })
                    : UI.TextButton({ text: '置顶', modifier: tap, onClick: () => togglePin(item) }),
            ],
        })),
        UI.Text({ text: '统计纯本地计算，不发任何请求。', style: 'bodySmall', color: cDim }),
    ];
    const statsBlock = section('使用统计', statChildren, 'stats');
    advanced.push(statsBlock);
    // 快照备份
    const snapChildren = [
        UI.Text({ text: '每次保存前会自动留一份快照，最多 5 份（data.json.1 最新）。', style: 'bodySmall', color: cDim }),
    ];
    if (snapshotView > 0) {
        snapChildren.push(UI.TextButton({
            text: pendingDelete === 'snap-' + snapshotView ? '确认恢复' : '用快照 ' + snapshotView + ' 覆盖当前存档',
            modifier: tap,
            onClick: () => restoreSnapshot(snapshotView),
        }));
        snapChildren.push(UI.TextButton({ text: '取消', modifier: tap, onClick: () => setSnapshotView(0) }));
    }
    else {
        snapChildren.push(UI.Button({
            text: '查看可用快照',
            modifier: tap,
            onClick: () => {
                (0, storage_1.listSnapshots)()
                    .then(rows => {
                    setSnapshotView(rows.length ? 1 : -1);
                    setNotice(rows.length ? '找到 ' + rows.length + ' 份快照' : '还没有快照');
                })
                    .catch((cause) => {
                    setError('读取快照失败：' + (cause instanceof Error ? cause.message : String(cause)));
                });
            },
        }));
        snapChildren.push(UI.TextButton({
            text: pendingDelete === 'snap-1' ? '确认恢复快照 1' : '恢复最新快照 1',
            modifier: tap,
            onClick: () => restoreSnapshot(1),
        }));
    }
    advanced.push(section('快照备份', snapChildren, 'snap'));
    // Markdown 导出
    const mdChildren = [];
    if (mdPreview) {
        mdChildren.push(UI.Text({ text: '预览（' + mdPreview.length + ' 字符）', style: 'bodySmall', color: cPrimary }));
        mdChildren.push(UI.ScrollArea({
            axis: 'vertical',
            height: 200,
            content: UI.Text({ text: mdPreview, style: 'bodySmall', color: cOnSurface }),
        }));
        mdChildren.push(UI.FlowRow({
            spacing: 8,
            runSpacing: 8,
            fillMaxWidth: true,
            content: [
                UI.Button({ text: '确认导出', modifier: tap, onClick: saveMarkdown }),
                UI.Button({ text: '取消', modifier: tap, onClick: () => setMdPreview('') }),
            ],
        }));
    }
    else {
        mdChildren.push(UI.Button({ text: '导出 Markdown 清单', modifier: tap, onClick: previewMarkdown }));
        mdChildren.push(UI.Text({ text: '按分类分组，人能直接读的版本。导出前会先给你预览。', style: 'bodySmall', color: cDim }));
    }
    advanced.push(section('导出 Markdown', mdChildren, 'md'));
    // 分类色点开关
    advanced.push(section('分类色点', [
        UI.Row({
            spacing: 10,
            verticalAlignment: 'center',
            content: [
                UI.Switch({
                    checked: data.config.showCategoryDot !== false,
                    onCheckedChange: (value) => persist((0, core_1.updateConfig)(data, { showCategoryDot: value }), value ? '已显示分类色点' : '已隐藏分类色点'),
                }),
                UI.Text({ text: '在气泡左侧显示分类色点', style: 'bodySmall', color: cOnSurface }),
            ],
        }),
        UI.Text({ text: '色点不改变气泡高度与尺寸。', style: 'bodySmall', color: cDim }),
    ], 'dot'));
    const manageBlock = section('管理片段', listChildren, 'manage');
    blocks.push(manageBlock);
    // 导入导出
    const ioChildren = [
        UI.Text({
            text: '导出是一份带 format/version 的 JSON，可直接分享。',
            style: 'bodySmall',
            color: cDim,
        }),
        ...([
            { key: 'snippets', label: '片段', defaultValue: true },
            { key: 'chains', label: '链', defaultValue: true },
            { key: 'config', label: '配置', defaultValue: true },
            { key: 'history', label: '历史版本', defaultValue: false },
            { key: 'holders', label: '占位符记忆', defaultValue: false },
            { key: 'trash', label: '回收站', defaultValue: false },
        ].map(option => UI.Row({ spacing: 10, verticalAlignment: 'center', content: [
                UI.Checkbox({ checked: exportOptions[option.key], onCheckedChange: (value) => setExportOptions({ ...exportOptions, [option.key]: value }) }),
                UI.Text({ text: option.label, style: 'bodySmall', color: cOnSurface }),
            ] }))),
        UI.Text({ text: '导入冲突策略', style: 'labelMedium', color: cOnSurface }),
        UI.FlowRow({ spacing: 8, runSpacing: 8, fillMaxWidth: true, content: ['overwrite', 'keepBoth', 'skip'].map(mode => mode === importMode
                ? UI.Button({ text: mode === 'overwrite' ? '覆盖' : mode === 'keepBoth' ? '保留两份' : '跳过', modifier: tap, onClick: () => setImportMode(mode) })
                : UI.OutlinedButton({ content: UI.Text({ text: mode === 'overwrite' ? '覆盖' : mode === 'keepBoth' ? '保留两份' : '跳过' }), modifier: tap, onClick: () => setImportMode(mode) })) }),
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
    ];
    // v1.5.0：导入预览（两步导入，确认后才写入）
    if (importPreview) {
        const rows = [];
        rows.push(UI.Text({ text: '新增 ' + importPreview.added.length + ' 条', style: 'bodySmall', color: cOnSurface }));
        for (const title of importPreview.added) {
            rows.push(UI.Text({ text: '· ' + title, style: 'bodySmall', color: cDim }));
        }
        rows.push(UI.Text({ text: '覆盖 ' + importPreview.updated.length + ' 条', style: 'bodySmall', color: cOnSurface }));
        for (const row of importPreview.updated) {
            rows.push(UI.Text({ text: '· ' + row.title, style: 'bodySmall', color: cDim }));
            rows.push(UI.Text({ text: '原：' + row.before, style: 'bodySmall', color: cDim }));
            rows.push(UI.Text({ text: '新：' + row.after, style: 'bodySmall', color: cOnSurface }));
        }
        rows.push(UI.Text({
            text: '跳过 ' + importPreview.skipped.length + ' 条（标题重复）',
            style: 'bodySmall',
            color: cOnSurface,
        }));
        for (const title of importPreview.skipped) {
            rows.push(UI.Text({ text: '· ' + title, style: 'bodySmall', color: cDim }));
        }
        if (!importPreview.added.length && !importPreview.updated.length && !importPreview.skipped.length) {
            rows.push(UI.Text({ text: '没有变化', style: 'bodySmall', color: cDim }));
        }
        ioChildren.push(UI.Text({ text: '导入预览（确认后才会写入）', style: 'labelMedium', color: cPrimary }));
        ioChildren.push(UI.ScrollArea({
            axis: 'vertical',
            height: 200,
            content: UI.Column({ spacing: 6, content: rows }),
        }));
        ioChildren.push(UI.FlowRow({
            spacing: 8,
            runSpacing: 8,
            fillMaxWidth: true,
            content: [
                UI.Button({ text: '确认导入', modifier: tap, onClick: confirmImport }),
                UI.Button({ text: '取消', modifier: tap, onClick: cancelImport }),
            ],
        }));
    }
    blocks.push(section('导入导出', ioChildren, 'io'));
    // 不常用区块统一放到底部；点过失效提醒行后，把「使用统计」临时挪到「管理片段」之前
    // 注意：statsBlock 本来就在 advanced 里，这里必须「移动」而不是再插一份，
    // 否则「使用统计」会渲染两次（契约骨架会重复，按契约意图「挪到前面」实现）。
    if (statsPinned) {
        const manageIndex = blocks.findIndex(item => item === manageBlock);
        for (const item of advanced) {
            if (item === statsBlock)
                continue;
            blocks.push(item);
        }
        if (manageIndex >= 0)
            blocks.splice(manageIndex, 0, statsBlock);
        else
            blocks.push(statsBlock);
    }
    else {
        for (const item of advanced)
            blocks.push(item);
    }
    blocks.push(UI.Text({
        text: '数据存在插件空间目录下的 prompt_bubbles/data.json；呈现方式重启后保持。',
        style: 'bodySmall',
        color: cDim,
    }));
    // 列表视图：ScrollArea + 不参与布局的提示浮层
    // v1.4.2：容器与内容列都挂稳定 key，重渲染时宿主复用同一个滚动容器，
    // 滚动位置不会因为一次 setState 就跳回顶部。
    return UI.Box({
        key: 'page-root',
        fillMaxSize: true,
        content: [
            UI.ScrollArea({
                key: 'page-scroll',
                fillMaxSize: true,
                content: UI.Column({ key: 'page-column', fillMaxWidth: true, padding: 16, spacing: 14, content: blocks }),
            }),
            noticeLayer(),
        ],
    });
}
exports.default = Page;
