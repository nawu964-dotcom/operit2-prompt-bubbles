"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ComposerBar = ComposerBar;
/**
 * 聊天输入框上方的气泡条（registerChatComposerSlot / above_input）。
 *
 * 硬性约束：composer 槽必须返回节点，返回 null 会报
 * "compose render must return a node"；不需要显示时返回零高度 Box。
 */
const core_1 = require("./core");
const storage_1 = require("./storage");
const actions_1 = require("./actions");
const ai_1 = require("./ai");
/** 轮询存档 rev 的间隔（毫秒）。管理页改完数据后气泡条靠它自动刷新。 */
const REV_POLL_MS = 1500;
/** 「刚用过」小圆点的存活窗口（毫秒）。点过 10 分钟内显示。 */
const RECENT_WINDOW_MS = 10 * 60 * 1000;
/** 触控目标最小边长（dp）。 */
const TAP_MIN = 48;
/** notice 浮层向上抬起的距离（dp），让它落在气泡条上方的空隙里。 */
const NOTICE_LIFT = 44;
/**
 * 出错时的最小占位条。
 * @param ctx 渲染上下文
 * @param message 错误信息
 */
function errorStrip(ctx, message) {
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
function ComposerBar(ctx) {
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
        return errorStrip(ctx, cause instanceof Error ? cause.message : String(cause));
    }
}
/**
 * 构建气泡条。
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
    const cSurface = colors.surfaceVariant || '#EEF1F8';
    const cOnSurface = colors.onSurface || '#1B1B1B';
    const [data, setData] = ctx.useState('barData', null);
    const [notice, setNotice] = ctx.useState('barNotice', '');
    const [aiOpen, setAiOpen] = ctx.useState('barAiOpen', false);
    const [aiWant, setAiWant] = ctx.useState('barAiWant', '');
    const [aiBusy, setAiBusy] = ctx.useState('barAiBusy', false);
    const [aiFn, setAiFn] = ctx.useState('barAiFn', '');
    /** 本次生成是否被模型截断（1.3.1）。 */
    const [aiTruncated, setAiTruncated] = ctx.useState('barAiTrunc', false);
    /** 本次生成是否做过自动续写（1.3.1）。 */
    const [aiContinued, setAiContinued] = ctx.useState('barAiCont', false);
    const [aiDraft, setAiDraft] = ctx.useState('barAiDraft', null);
    // 长按二级菜单：记下被长按的片段
    const [menuFor, setMenuFor] = ctx.useState('barMenuFor', null);
    // 组合插入：勾选的片段 id（最多 3 条）
    const [picked, setPicked] = ctx.useState('barPicked', []);
    // 占位符填写：待填的片段 + 变量名 + 已填的值
    const [holders, setHolders] = ctx.useState('barHolders', null);
    const [holderValues, setHolderValues] = ctx.useState('barHolderValues', {});
    /** 本次「对话标题」是否由宿主自动取到（v1.5.0）。非空时不许进占位符记忆。 */
    const [autoTitle, setAutoTitle] = ctx.useState('barAutoTitle', '');
    /** 判断「刚用过」圆点是否到期的当前时刻（v1.5.0）。只在圆点真的到期时被 set 一次。 */
    const [barNow, setBarNow] = ctx.useState('barNow', Date.now());
    // 记录当前已知的 rev，用于轮询比对
    const knownRev = ctx.useRef('barKnownRev', -1);
    ctx.useEffect('composer-bootstrap', () => {
        (0, storage_1.loadData)()
            .then(saved => {
            setData(saved);
            knownRev.current = saved.rev;
        })
            .catch(() => setData((0, core_1.defaultData)()));
        return () => undefined;
    }, []);
    // 轮询 rev：管理页增删改图标/置顶后，气泡条不用重启就同步。
    // 1.2.1 之前 slot 是 keepAlive:true 而 bootstrap 依赖是 []，
    // 所以输入框上方那排永远是启动时的数据。
    ctx.useEffect('composer-rev-poll', () => {
        let stopped = false;
        const tick = () => {
            if (stopped)
                return;
            (0, storage_1.peekRev)()
                .then(rev => {
                if (stopped || rev < 0)
                    return;
                if (knownRev.current < 0) {
                    knownRev.current = rev;
                    return;
                }
                if (rev !== knownRev.current) {
                    knownRev.current = rev;
                    return (0, storage_1.loadData)().then(saved => {
                        if (!stopped)
                            setData(saved);
                    });
                }
                return undefined;
            })
                .catch(() => undefined);
        };
        const timer = setInterval(tick, REV_POLL_MS);
        return () => {
            stopped = true;
            clearInterval(timer);
        };
    }, []);
    // ttl: notice auto clears after 5s
    ctx.useEffect('composer-notice-ttl', () => {
        if (!notice)
            return () => undefined;
        const timer = setTimeout(() => setNotice(''), 5000);
        return () => clearTimeout(timer);
    }, [notice]);
    // v1.5.0「刚用过」圆点到期：只在最早的一条真的到期那一刻 setBarNow 一次，
    // 平时不触发重渲染（不许塞进 rev 轮询，那会让气泡条每 1.5 秒重建、横向滚动位置可能被重置）。
    //
    // v1.5.0 修复：原来 deps 只有 [data]，定时器触发 setBarNow 后 effect 不会重跑，
    // 于是只有「最早到期的那一条」会消失，后面错峰到期的圆点永远挂着
    // （barNow 卡在第一次到期的时刻，showRecentDot 恒为真）。
    // 现在把 barNow 也放进 deps：每到期一次就重算下一个到期点，形成续期链，
    // 仍然只在真正到期时重渲染，不会退化成轮询。
    ctx.useEffect('bar-recent-expire', () => {
        if (!data)
            return () => undefined; // data 初始为 null，必须先判空
        // 只算「还没过期」的那些：过期的已经不显示圆点，
        // 再拿它们算最早到期会永远返回同一个过去的时刻，导致后面错峰到期的圆点永远不消失。
        const pending = data.snippets
            .map(item => Number(item.lastUsedAt))
            .filter(value => Number.isFinite(value) && value > 0)
            .map(value => value + RECENT_WINDOW_MS)
            .filter(expire => expire > barNow);
        // 没有待到期的了（全部已过期或从没用过），不再续期
        if (!pending.length)
            return () => undefined;
        const nextExpire = Math.min(...pending);
        const delay = Math.max(0, nextExpire - Date.now());
        // 到点就把时钟推到「恰好过期」的那一瞬（+1ms），不用 Date.now()：
        // 定时器从设置到真正执行会有几毫秒拖延，那会让「到期判定」与「圆点判定」错开一拍。
        const timer = setTimeout(() => setBarNow(nextExpire + 1), delay);
        return () => clearTimeout(timer);
    }, [data, barNow]);
    // 存档未就绪：零高度占位（不能返回 null）
    if (!data)
        return UI.Box({ fillMaxWidth: true, height: 0 });
    // 呈现方式未开启内嵌：同样零高度
    if (!(0, core_1.wantsComposer)(data.config))
        return UI.Box({ fillMaxWidth: true, height: 0 });
    const toast = data.config.showToast !== false;
    /** 记一次使用并落盘；同一气泡条内严格串行，避免并发 saveData 覆盖 rev。 */
    let touchChain = Promise.resolve();
    function touch(id) {
        touchChain = touchChain
            .then(async () => {
            const latest = await (0, storage_1.loadData)();
            const next = (0, core_1.markUsed)(latest, id);
            setData(next);
            const saved = await (0, storage_1.saveData)(next);
            knownRev.current = saved.rev;
        })
            .catch(() => undefined);
    }
    /**
     * 真正执行一个动作（文案已完成占位符替换）。
     * @param item 片段
     * @param action 动作
     * @param text 实际正文
     */
    function exec(item, action, text) {
        setNotice('');
        const pseudo = { ...item, action };
        (0, actions_1.currentChatId)()
            .then(id => (0, actions_1.runAction)(pseudo, id, text))
            .then(result => {
            if (toast)
                setNotice(result.ok ? result.message : '失败：' + result.message);
            if (result.ok)
                touch(item.id);
        })
            .catch((cause) => {
            if (toast)
                setNotice('失败：' + (cause instanceof Error ? cause.message : String(cause)));
        });
    }
    /**
     * 触发片段：先看有没有需要用户填的占位符。
     * @param item 片段
     * @param action 动作
     */
    function fire(item, action) {
        const act = action || item.action || 'copy';
        // v1.5.0：判定统一走 core.builtinPlaceholder，「对话标题」不再硬编码排除
        const names = (0, core_1.extractPlaceholders)(item.content);
        const needFill = names.filter(n => (0, core_1.builtinPlaceholder)(n) === null);
        if (!needFill.length) {
            setAutoTitle('');
            exec(item, act, (0, core_1.applyPlaceholders)(item.content, {}));
            return;
        }
        // 不含「对话标题」：完全保持 1.4.x 行为，不引入异步
        if (needFill.indexOf('对话标题') < 0) {
            setAutoTitle('');
            setHolderValues((0, core_1.holderPrefill)(item));
            setHolders({ item, names: needFill, action: act });
            return;
        }
        // 唯一需要宿主取值的分支：{{对话标题}} 由 actions.currentChatTitle() 取
        (0, actions_1.currentChatTitle)()
            .then(title => {
            if (!title) {
                // 取不到：回落到让用户手填（禁止填空串、禁止报错）
                setAutoTitle('');
                setHolderValues((0, core_1.holderPrefill)(item));
                setHolders({ item, names: needFill, action: act });
                return;
            }
            setAutoTitle(title);
            const rest = needFill.filter(n => n !== '对话标题');
            if (!rest.length) {
                // 不弹框就直接执行，autoTitle 必须在这里清掉：
                // 否则它会残留到下一次点别的片段，若那次也没走 confirmHolders，
                // 就会让「自动标题不写进占位符记忆」的判断误伤用户手填的值。
                setAutoTitle('');
                exec(item, act, (0, core_1.applyPlaceholders)(item.content, { 对话标题: title }));
                return;
            }
            // holderPrefill 可能带出旧的「对话标题」记忆值，必须用真实标题覆盖
            setHolderValues({ ...(0, core_1.holderPrefill)(item), 对话标题: title });
            setHolders({ item, names: rest, action: act });
        })
            .catch(() => {
            setAutoTitle('');
            setHolderValues((0, core_1.holderPrefill)(item));
            setHolders({ item, names: needFill, action: act });
        });
    }
    /** 把占位符填好的文本送去执行。 */
    function confirmHolders() {
        if (!holders)
            return;
        const text = (0, core_1.applyPlaceholders)(holders.item.content, holderValues);
        const target = holders.item;
        const act = holders.action;
        const filled = { ...holderValues };
        // v1.5.0：自动取到的标题不许进占位符记忆（否则下次预填的是旧标题）
        if (autoTitle)
            delete filled['对话标题'];
        setHolders(null);
        setHolderValues({});
        // v1.4.0：记住这次填的值，下次自动预填
        if (data) {
            const next = (0, core_1.rememberHolderValues)(data, target.id, filled);
            setData(next);
            (0, storage_1.saveData)(next).catch(() => undefined);
        }
        setAutoTitle('');
        exec(target, act, text);
    }
    /** 组合复制：把勾选的 2–3 条拼成一次复制（v1.6.5：插入已下线）。 */
    function copyPicked() {
        if (!data)
            return;
        const list = picked
            .map(id => data.snippets.filter(item => item.id === id)[0])
            .filter((item) => !!item);
        if (!list.length) {
            setNotice('先长按气泡勾选 2–3 条');
            return;
        }
        setPicked([]);
        setNotice('');
        // v1.5.0：先取对话标题，取到非空就注入每一条；取不到保持 {}（占位符原样保留）
        (0, actions_1.currentChatTitle)()
            .then(title => {
            const values = title ? { 对话标题: title } : {};
            return (0, core_1.joinSnippets)(list.map(item => ({ ...item, content: (0, core_1.applyPlaceholders)(item.content, values) })));
        })
            .then(text => (0, actions_1.runAction)({ ...list[0], action: 'copy' }, undefined, text))
            .then(result => setNotice(result.ok ? result.message : '失败：' + result.message))
            .catch((cause) => setNotice('失败：' + (cause instanceof Error ? cause.message : String(cause))));
    }
    /** 勾选 / 取消勾选（组合插入用，最多 3 条）。 */
    function togglePick(id) {
        if (picked.indexOf(id) >= 0) {
            setPicked(picked.filter(item => item !== id));
            return;
        }
        if (picked.length >= 3) {
            setNotice('组合最多 3 条');
            return;
        }
        setPicked(picked.concat([id]));
    }
    const limit = data.config.composerLimit > 0 ? data.config.composerLimit : 8;
    const snippets = (0, core_1.filterSnippets)(data, '', '全部', data.config).slice(0, limit);
    /** 新建对话：气泡条左侧的常驻胶囊。 */
    function newChat() {
        setNotice('');
        (0, actions_1.startNewChat)()
            .then(result => setNotice(result.ok ? result.message : '失败：' + result.message))
            .catch((cause) => setNotice('失败：' + (cause instanceof Error ? cause.message : String(cause))));
    }
    /** 是否开启 AI（设置里关掉后连气泡一起隐藏）。 */
    const aiEnabled = data.config.aiEnabled !== false;
    /** 打开「帮我写」面板。 */
    function openAi() {
        setNotice('');
        setAiDraft(null);
        setAiFn('');
        setAiOpen(true);
    }
    /** 生成提示词。 */
    function generate() {
        const want = String(aiWant || '').trim();
        if (!want || aiBusy)
            return;
        setAiBusy(true);
        setNotice('');
        const ctxLimit = data ? data.config.aiContextLimit || 10 : 10;
        const lenMode = data ? data.config.aiLength || 'normal' : 'normal';
        (0, ai_1.readContext)(ctxLimit)
            .then(async (found) => {
            const user = found.transcript
                ? '当前对话上下文（仅供参考）：\n' + found.transcript + '\n\n我的需求：' + want
                : '我的需求：' + want;
            // 1.3.1：优先走 CHAT 功能位（通常绑不同上游），并按档位生成提示词
            const result = await (0, ai_1.callModelAuto)((0, ai_1.buildSystemWrite)(lenMode), user, ai_1.AI_FUNCTION_TYPES[0]);
            setAiFn(result.functionType || '');
            if (!result.ok) {
                setNotice('生成失败：' + (result.reason || '未知错误') + '（已试：' + (result.tried || []).join(' → ') + '）');
                return;
            }
            const parsed = (0, ai_1.splitTitle)(result.text, want.slice(0, 15));
            setAiDraft(parsed);
            setAiTruncated(!!result.truncated);
            setAiContinued(!!result.continued);
            setAiOpen(false);
        })
            .catch((cause) => {
            setNotice('生成失败：' + (cause instanceof Error ? cause.message : String(cause)));
        })
            .then(() => setAiBusy(false));
    }
    /** 把生成结果送去页面编辑（不自动入库）。 */
    function editDraft() {
        if (!aiDraft)
            return;
        const payload = { title: aiDraft.title, content: aiDraft.content };
        (0, storage_1.writeDraft)(payload)
            .then(ok => {
            if (!ok) {
                setNotice('保存失败，请手动复制');
                return;
            }
            setAiDraft(null);
            setNotice('已存入草稿。点侧边栏「提示词气泡」，页面会自动弹出编辑表单');
        })
            .catch(() => setNotice('保存失败，请手动复制'));
    }
    /** 把生成结果复制到剪贴板。 */
    function copyDraft() {
        if (!aiDraft)
            return;
        const text = aiDraft.content || aiDraft.title;
        Tools.System.setClipboardText(text)
            .then(() => setNotice('已复制到剪贴板'))
            .catch(() => setNotice('复制失败'));
    }
    /** 按钮统一样式：保证 48dp 触控目标。 */
    const tap = ctx.Modifier.defaultMinSize(TAP_MIN, TAP_MIN);
    /** ✨ 帮我写气泡（常驻，可在设置里关掉）。尺寸与 1.2.1 完全一致。 */
    const aiPill = UI.Surface({
        key: 'bar-pill-ai',
        containerColor: cPrimary,
        shape: { type: 'pill' },
        onClick: openAi,
        content: UI.Row({
            verticalAlignment: 'center',
            padding: { start: 10, end: 12, top: 6, bottom: 6 },
            content: [
                UI.Icon({ name: 'AutoAwesome', size: 14, tint: '#FFFFFF' }),
                UI.Spacer({ width: 4 }),
                UI.Text({ text: '帮我写', style: 'labelMedium', color: '#FFFFFF' }),
            ],
        }),
    });
    /** 生成面板。 */
    const aiPanel = aiOpen
        ? UI.Surface({
            key: 'bar-ai-panel',
            containerColor: cSurface,
            content: UI.Column({
                padding: { start: 12, end: 12, top: 10, bottom: 10 },
                spacing: 8,
                content: [
                    UI.Text({ text: '✨ 告诉我你想让它干什么', style: 'labelMedium', color: cOnSurface }),
                    UI.TextField({
                        key: 'bar-ai-input',
                        value: aiWant,
                        placeholder: '例：帮我看代码有什么问题',
                        onValueChange: (value) => setAiWant(value),
                    }),
                    UI.Text({
                        text: '调用功能位：' + (aiFn || '由 Operit 决定') +
                            '（实际模型由 Operit 指派，可能与你当前对话的模型不同）｜参考本对话最近 ' +
                            (data.config.aiContextLimit || 10) + ' 条',
                        style: 'labelSmall',
                        color: cOnSurface,
                    }),
                    UI.FlowRow({
                        spacing: 8,
                        runSpacing: 8,
                        fillMaxWidth: true,
                        content: [
                            UI.Button({
                                text: aiBusy ? '生成中…' : '生成',
                                modifier: tap,
                                onClick: aiBusy ? () => undefined : generate,
                            }),
                            UI.Button({ text: '取消', modifier: tap, onClick: () => setAiOpen(false) }),
                        ],
                    }),
                ],
            }),
        })
        : null;
    /** 生成完的预览卡：可编辑后再入库。 */
    const aiPreview = aiDraft
        ? UI.Surface({
            key: 'bar-ai-preview',
            containerColor: cSurface,
            content: UI.Column({
                padding: { start: 12, end: 12, top: 10, bottom: 10 },
                spacing: 8,
                content: [
                    UI.Text({ text: '标题：' + aiDraft.title, style: 'labelMedium', color: cPrimary }),
                    // 1.3.1：不再截 300 字。原来只显示前 300 字，用户分不清是模型截的还是界面截的。
                    // 改成 ScrollArea 全文可滚，一眼能看出真实长度。
                    UI.ScrollArea({
                        axis: 'vertical',
                        height: 180,
                        content: UI.Text({ text: aiDraft.content, style: 'labelSmall', color: cOnSurface }),
                    }),
                    // 模型侧被掐断时如实告知，并说明实际用了哪个功能位
                    aiTruncated
                        ? UI.Text({
                            text: '⚠ 输出可能被模型截断（实际功能位 ' + (aiFn || '未知') + '），可点「编辑后保存」再手动补全',
                            style: 'labelSmall',
                            color: '#C0392B',
                        })
                        : null,
                    UI.Text({
                        text: '共 ' + aiDraft.content.length + ' 字' + (aiContinued ? '（已自动续写一次）' : ''),
                        style: 'labelSmall',
                        color: colors.onSurfaceVariant || '#666666',
                    }),
                    // 用 FlowRow 而不是 Row：窄屏会自动换行，不会把最后一个按钮截断
                    UI.FlowRow({
                        spacing: 8,
                        runSpacing: 8,
                        fillMaxWidth: true,
                        content: [
                            UI.Button({ text: '复制到剪贴板', modifier: tap, onClick: copyDraft }),
                            UI.Button({ text: '编辑后保存', modifier: tap, onClick: editDraft }),
                            UI.Button({ text: '丢弃', modifier: tap, onClick: () => setAiDraft(null) }),
                        ],
                    }),
                ],
            }),
        })
        : null;
    /** 长按二级菜单：复制 / 插入 / 发送 / 编辑。 */
    const menuPanel = menuFor
        ? UI.Surface({
            key: 'bar-menu',
            containerColor: cSurface,
            content: UI.Column({
                padding: { start: 12, end: 12, top: 10, bottom: 10 },
                spacing: 8,
                content: [
                    UI.Text({ text: '「' + menuFor.title + '」要做什么', style: 'labelMedium', color: cPrimary }),
                    UI.FlowRow({
                        spacing: 8,
                        runSpacing: 8,
                        fillMaxWidth: true,
                        content: [
                            UI.Button({ text: '复制', modifier: tap, onClick: () => { const t = menuFor; setMenuFor(null); fire(t, 'copy'); } }),
                            UI.Button({ text: '发送', modifier: tap, onClick: () => { const t = menuFor; setMenuFor(null); fire(t, 'send'); } }),
                            UI.Button({
                                text: picked.indexOf(menuFor.id) >= 0 ? '取消勾选' : '加入组合',
                                modifier: tap,
                                onClick: () => { const t = menuFor; setMenuFor(null); togglePick(t.id); },
                            }),
                            UI.Button({
                                text: '编辑',
                                modifier: tap,
                                onClick: () => {
                                    const t = menuFor;
                                    setMenuFor(null);
                                    (0, storage_1.writeDraft)({ title: t.title, content: t.content })
                                        .then(ok => setNotice(ok ? '已送去编辑：点侧边栏「提示词气泡」继续' : '送去编辑失败'))
                                        .catch(() => setNotice('送去编辑失败'));
                                },
                            }),
                            UI.Button({
                                text: '另存为新片段',
                                modifier: tap,
                                onClick: () => {
                                    const t = menuFor;
                                    setMenuFor(null);
                                    // v1.6.2：直接新建一条片段并落盘，不再只是写草稿等页面接手。
                                    const created = { ...(0, core_1.emptySnippet)(), id: (0, core_1.makeId)(), title: t.title + '（副本）', content: t.content,
                                        category: t.category, icon: t.icon, action: t.action };
                                    (0, storage_1.loadData)()
                                        .then(latest => (0, storage_1.saveData)((0, core_1.upsertSnippet)(latest, created)))
                                        .then(saved => { setData(saved); setNotice('已另存为新片段：' + created.title); })
                                        .catch(() => setNotice('另存失败'));
                                },
                            }),
                            UI.Button({ text: '关闭', modifier: tap, onClick: () => setMenuFor(null) }),
                        ],
                    }),
                ],
            }),
        })
        : null;
    /** 占位符填写面板。 */
    const holderPanel = holders
        ? UI.Surface({
            key: 'bar-holders',
            containerColor: cSurface,
            content: UI.Column({
                padding: { start: 12, end: 12, top: 10, bottom: 10 },
                spacing: 8,
                content: []
                    .concat([UI.Text({ text: '「' + holders.item.title + '」里有变量要填', style: 'labelMedium', color: cPrimary })], holders.names.map(name => UI.TextField({
                    key: 'bar-holder-' + name,
                    label: name,
                    value: holderValues[name] || '',
                    onValueChange: (value) => setHolderValues({ ...holderValues, [name]: value }),
                    singleLine: true,
                    fillMaxWidth: true,
                })), [
                    UI.FlowRow({
                        spacing: 8,
                        runSpacing: 8,
                        fillMaxWidth: true,
                        content: [
                            UI.Button({ text: '填好了', modifier: tap, onClick: confirmHolders }),
                            UI.Button({ text: '取消', modifier: tap, onClick: () => setHolders(null) }),
                        ],
                    }),
                ]),
            }),
        })
        : null;
    const newChatPill = UI.Surface({
        key: 'bar-pill-newchat',
        containerColor: cSurface,
        shape: { type: 'pill' },
        onClick: newChat,
        content: UI.Row({
            verticalAlignment: 'center',
            padding: { start: 10, end: 12, top: 6, bottom: 6 },
            content: [
                UI.Icon({ name: 'Add', size: 14, tint: cPrimary }),
                UI.Spacer({ width: 4 }),
                UI.Text({ text: '新对话', style: 'labelMedium', color: cPrimary }),
            ],
        }),
    });
    // v1.5.0 修复：圆点最多只亮 3 个（契约 4.2 定的 limit）。
    // 之前逐条判断 lastUsedAt，10 分钟内点过多少条就亮多少个，
    // 而 core.recentUsedIds() 定义了却没人调用，成了死代码。
    const recentTop = (0, core_1.recentUsedIds)(snippets, 3);
    const pills = snippets.map(item => {
        const isPicked = picked.indexOf(item.id) >= 0;
        // v1.4.0：分类色点开关
        const showDot = data.config.showCategoryDot !== false;
        // v1.5.0：点过 10 分钟内的片段在标题右侧显示小圆点（6dp，不撑高胶囊）
        const showRecentDot = data.config.recentDot !== false &&
            recentTop.indexOf(item.id) >= 0 &&
            Number(item.lastUsedAt) > 0 &&
            barNow - Number(item.lastUsedAt) <= RECENT_WINDOW_MS;
        return UI.Surface({
            key: 'bar-pill-' + item.id,
            containerColor: isPicked ? cPrimary : cSurface,
            shape: { type: 'pill' },
            // 单击走 Surface.onClick（1.2.1 已实测可用）；
            // 长按单独挂 tapGestures.onLongPress 出二级菜单，两者互不抢手势。
            // 不加 defaultMinSize：1.2.1 的胶囊高度由 padding 6 + 文字自然决定，
            // 强行 48dp 会把整条气泡栏撑高、下方留大块空白。
            modifier: ctx.Modifier.tapGestures({
                onLongPress: () => setMenuFor(item),
            }),
            onClick: () => fire(item),
            content: UI.Row({
                verticalAlignment: 'center',
                padding: { start: 10, end: 6, top: 6, bottom: 6 },
                content: [
                    // v1.4.0 分类色点：固定 8dp，不改变胶囊高度
                    showDot && String(item.category || '').trim()
                        ? UI.Box({
                            modifier: ctx.Modifier
                                .size(8, 8)
                                .background(isPicked ? '#FFFFFF' : (0, core_1.categoryColor)(item.category), { type: 'circle' }),
                            content: [],
                        })
                        : null,
                    showDot && String(item.category || '').trim() ? UI.Spacer({ width: 5 }) : null,
                    UI.Icon({
                        name: isPicked ? 'Check' : item.icon || 'ChatBubble',
                        size: 14,
                        tint: isPicked ? '#FFFFFF' : item.pinned ? cPrimary : cOnSurface,
                    }),
                    UI.Spacer({ width: 5 }),
                    isPicked
                        ? UI.Text({ text: item.title, style: 'labelMedium', color: '#FFFFFF' })
                        : UI.Text({ text: item.title, style: 'labelMedium' }),
                    // v1.5.0「刚用过」小圆点：追加在标题之后，6dp、不改 padding、不撑高
                    showRecentDot ? UI.Spacer({ width: 4 }) : null,
                    showRecentDot
                        ? UI.Box({
                            modifier: ctx.Modifier
                                .size(6, 6)
                                .background(isPicked ? '#FFFFFF' : cPrimary, { type: 'circle' }),
                            content: [],
                        })
                        : null,
                ],
            }),
        });
    });
    // 1.3.0 曾在这里加过一个常驻「⋯」按钮用来提示「超出条数」，
    // 实测是多余按键（气泡栏本身可横向滑动），已整段删除，不留替代按钮。
    // 条数档位仍在设置页可调，超出部分横向滑动即可看到。
    const rowChildren = [UI.Spacer({ width: 8 })];
    rowChildren.push(UI.ScrollArea({
        axis: 'horizontal',
        weight: 1,
        content: UI.Row({
            spacing: 6,
            verticalAlignment: 'center',
            content: [newChatPill].concat(pills, aiEnabled ? [aiPill] : []),
        }),
    }));
    rowChildren.push(UI.Spacer({ width: 8 }));
    const stack = [];
    // 1.3.0 的问题：notice 和气泡条同处一个 Box（层叠容器，按数组顺序绘制），
    // 气泡条画在后面把提示文字整个盖住，用户只看到半截字。
    // 1.3.1 起 notice 改成「不参与布局」的浮层：
    //   - align(bottomStart) + offset 向上平移，落在气泡条上方的空隙里
    //   - offset 只做视觉平移，不改测量尺寸，所以它出现/消失都不会让输入框上下跳
    //   - 加不透明底 + 胶囊形状，即使短暂重叠也读得清
    const noticeOverlay = notice
        ? UI.Box({
            modifier: ctx.Modifier
                .align('bottomStart')
                .offset(0, -NOTICE_LIFT)
                .zIndex(20),
            content: [
                UI.Surface({
                    containerColor: cPrimary,
                    shape: { type: 'pill' },
                    content: UI.Row({
                        verticalAlignment: 'center',
                        padding: { start: 12, end: 12, top: 5, bottom: 5 },
                        content: [
                            UI.Text({
                                text: notice,
                                style: 'labelSmall',
                                color: '#FFFFFF',
                                maxLines: 1,
                            }),
                        ],
                    }),
                }),
            ],
        })
        : null;
    if (picked.length) {
        stack.push(UI.Row({
            fillMaxWidth: true,
            verticalAlignment: 'center',
            padding: { start: 12, end: 12, top: 4, bottom: 2 },
            content: [
                UI.Box({
                    weight: 1,
                    content: [
                        UI.Text({ text: '已选 ' + picked.length + ' 条，可拼成一次复制', style: 'labelSmall', color: cOnSurface }),
                    ],
                }),
                UI.Button({ text: '组合复制', modifier: tap, onClick: copyPicked }),
                UI.Spacer({ width: 6 }),
                UI.Button({ text: '清空', modifier: tap, onClick: () => setPicked([]) }),
            ],
        }));
    }
    stack.push(UI.Row({
        fillMaxWidth: true,
        verticalAlignment: 'center',
        padding: { top: 6, bottom: 6 },
        content: rowChildren,
    }));
    if (aiEnabled && aiPanel)
        stack.push(aiPanel);
    if (aiEnabled && aiPreview)
        stack.push(aiPreview);
    if (menuPanel)
        stack.push(menuPanel);
    if (holderPanel)
        stack.push(holderPanel);
    // 浮层最后加入，保证画在所有面板之上
    if (noticeOverlay)
        stack.push(noticeOverlay);
    return UI.Box({ fillMaxWidth: true, content: stack });
}
exports.default = ComposerBar;
