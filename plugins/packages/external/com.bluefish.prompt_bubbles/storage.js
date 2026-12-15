"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.spaceDir = spaceDir;
exports.resolveDir = resolveDir;
exports.readText = readText;
exports.loadData = loadData;
exports.saveData = saveData;
exports.snapshotPath = snapshotPath;
exports.listSnapshots = listSnapshots;
exports.readSnapshot = readSnapshot;
exports.peekRev = peekRev;
exports.appendLog = appendLog;
exports.readLog = readLog;
exports.writeDraft = writeDraft;
exports.takeDraft = takeDraft;
/**
 * 存档读写：JSON 文件落在插件空间目录下。
 *
 * 踩过的坑：Tools.Files.read 返回的是 FileContentData 对象（{path, content, size}），
 * 不能直接 String() 当正文，必须走 readText() 统一兜住。
 */
const core_1 = require("./core");
const DIR_NAME = 'prompt_bubbles';
const DATA_FILE = 'data.json';
let cachedDir = '';
/**
 * 解析插件数据目录（优先空间目录，回落到本地目录）。
 * @returns 目录绝对路径
 */
function spaceDir() {
    try {
        const value = ToolPkg.getSpaceDataDir();
        if (typeof value === 'string' && value.trim())
            return value.replace(/[\\/]+$/, '');
    }
    catch {
        /* 继续回落 */
    }
    try {
        const value = ToolPkg.getLocalDataDir();
        if (typeof value === 'string' && value.trim())
            return value.replace(/[\\/]+$/, '');
    }
    catch {
        /* 继续回落 */
    }
    return '';
}
/**
 * 确保插件数据目录存在，返回其路径。
 * @returns 目录绝对路径
 */
async function resolveDir() {
    if (cachedDir)
        return cachedDir;
    const base = spaceDir();
    if (!base)
        throw new Error('拿不到插件数据目录');
    const dir = base + '/' + DIR_NAME;
    try {
        await Tools.Files.mkdir(dir, true);
    }
    catch {
        /* 已存在 */
    }
    cachedDir = dir;
    return dir;
}
/**
 * 读文本文件，同时兼容字符串返回与 FileContentData。
 * @param path 文件路径
 * @returns 文件正文
 */
async function readText(path) {
    const raw = await Tools.Files.read(path);
    if (raw === null || raw === undefined)
        return '';
    if (typeof raw === 'string')
        return raw;
    const obj = raw;
    if (typeof obj.content === 'string')
        return obj.content;
    if (typeof obj.text === 'string')
        return obj.text;
    const text = String(raw);
    const firstBreak = text.indexOf('\n');
    if (firstBreak > 0 && text.indexOf('{') > firstBreak)
        return text.slice(firstBreak + 1);
    return text;
}
/**
 * 读取存档；损坏或不存在时回落到内置默认值。
 * @returns 归一化后的存档
 */
async function loadData() {
    try {
        const dir = await resolveDir();
        const text = (await readText(dir + '/' + DATA_FILE)).trim();
        if (!text)
            return (0, core_1.defaultData)();
        return (0, core_1.normalizeData)(JSON.parse(text));
    }
    catch {
        return (0, core_1.defaultData)();
    }
}
async function saveData(data, options = {}) {
    const dir = await resolveDir();
    const payload = (0, core_1.normalizeData)(data);
    // 先读回磁盘上的 rev，取两者较大值再 +1，避免并发写入时 rev 回退
    let onDisk = 0;
    try {
        const text = (await readText(dir + '/' + DATA_FILE)).trim();
        if (text)
            onDisk = Number(JSON.parse(text).rev) || 0;
    }
    catch {
        onDisk = 0;
    }
    payload.rev = Math.max(payload.rev, onDisk) + 1;
    // v1.4.0：写前先轮转一份快照。失败绝不阻塞正常保存。
    if (options.snapshot !== false)
        await rotateSnapshot(dir);
    await Tools.Files.write(dir + '/' + DATA_FILE, JSON.stringify(payload, null, 2));
    return payload;
}
/** 快照文件名前缀。 */
const SNAPSHOT_PREFIX = 'data.json.';
/**
 * 快照文件名。
 * @param n 编号 1..MAX_SNAPSHOTS
 */
function snapshotPath(dir, n) {
    return dir + '/' + SNAPSHOT_PREFIX + n;
}
/**
 * 写入前轮转快照：data.json → data.json.1，旧的 .1 → .2，以此类推，满 5 份丢最旧。
 * 任何异常都吞掉，绝不影响正常保存。
 * @param dir 数据目录
 */
async function rotateSnapshot(dir) {
    try {
        let current = '';
        try {
            current = String((await readText(dir + '/' + DATA_FILE)) || '').trim();
        }
        catch {
            current = '';
        }
        if (!current)
            return; // 还没有存档，不用留快照
        try {
            if (current === String((await readText(snapshotPath(dir, 1)) || '')).trim())
                return;
        }
        catch { /* latest unreadable */ }
        // 从最旧往新挪，避免覆盖。每份单独容错：读不到就当这份不存在。
        for (let n = core_1.MAX_SNAPSHOTS - 1; n >= 1; n -= 1) {
            const from = snapshotPath(dir, n);
            const to = snapshotPath(dir, n + 1);
            let text = '';
            try {
                text = String((await readText(from)) || '').trim();
            }
            catch {
                text = '';
            }
            if (!text || text === current)
                continue;
            try {
                await Tools.Files.write(to, text);
            }
            catch {
                /* 单份失败不影响其它 */
            }
        }
        // 现有存档成为最新一份
        try {
            await Tools.Files.write(snapshotPath(dir, 1), current);
        }
        catch {
            /* 快照失败不阻塞保存 */
        }
    }
    catch {
        /* 轮转失败不得阻塞保存 */
    }
}
/**
 * 列出可用快照。
 * @returns 快照列表（编号、时间、片段数），按编号升序（1 最新）
 */
async function listSnapshots() {
    const dir = await resolveDir();
    const out = [];
    for (let n = 1; n <= core_1.MAX_SNAPSHOTS; n += 1) {
        try {
            const text = String((await readText(snapshotPath(dir, n))) || '').trim();
            if (!text)
                continue;
            const parsed = JSON.parse(text);
            const snippets = Array.isArray(parsed.snippets) ? parsed.snippets : [];
            // 用 rev 当时间基准不可靠，这里用文件大小 + 片段数描述即可
            out.push({ index: n, savedAt: 0, count: snippets.length, size: text.length });
        }
        catch {
            /* 跳过坏快照 */
        }
    }
    return out;
}
/**
 * 读取某份快照的完整存档。
 * @param n 编号
 * @returns 存档；不存在或损坏返回 null
 */
async function readSnapshot(n) {
    try {
        const dir = await resolveDir();
        const text = String((await readText(snapshotPath(dir, n))) || '').trim();
        if (!text)
            return null;
        return (0, core_1.normalizeData)(JSON.parse(text));
    }
    catch {
        return null;
    }
}
/**
 * 只读 rev，不解析整份存档（气泡条每秒轮询用，尽量便宜）。
 * @returns 当前 rev；读不到返回 -1
 */
async function peekRev() {
    try {
        const dir = await resolveDir();
        const text = (await readText(dir + '/' + DATA_FILE)).trim();
        if (!text)
            return -1;
        const match = text.match(/\"rev\"\s*:\s*(\d+)/);
        return match ? Number(match[1]) : -1;
    }
    catch {
        return -1;
    }
}
/**
 * 追加一条启动日志（只保留最近 limit 条）。
 * @param line 日志正文
 * @param fileName 文件名，默认 startup.log
 * @param limit 保留条数
 * @returns 是否写入成功
 */
async function appendLog(line, fileName = 'startup.log', limit = 30) {
    try {
        const dir = await resolveDir();
        const path = dir + '/' + fileName;
        let old = '';
        try {
            old = String((await readText(path)) || '');
        }
        catch {
            old = '';
        }
        const rows = old ? old.split('\n').filter(Boolean) : [];
        rows.push(line);
        while (rows.length > limit)
            rows.shift();
        await Tools.Files.write(path, rows.join('\n') + '\n');
        return true;
    }
    catch {
        return false;
    }
}
/**
 * 读取启动日志。
 * @param fileName 文件名
 * @returns 日志正文（不存在则空串）
 */
async function readLog(fileName = 'startup.log') {
    try {
        const dir = await resolveDir();
        return String((await readText(dir + '/' + fileName)) || '');
    }
    catch {
        return '';
    }
}
/** 草稿文件名：气泡条写，页面读。 */
const DRAFT_FILE = 'ai_draft.json';
/**
 * 写一份 AI 草稿到磁盘。
 *
 * 为什么不用 IPC：宿主的 ipc 是单向通道，页面无法反向提问主模块，
 * 且主模块的内存暂存不跨渲染进程可靠。用文件作为中转最稳。
 * @param draft 草稿
 * @returns 是否写入成功
 */
async function writeDraft(draft) {
    try {
        const dir = await resolveDir();
        await Tools.Files.write(dir + '/' + DRAFT_FILE, JSON.stringify(draft, null, 2));
        return true;
    }
    catch {
        return false;
    }
}
/**
 * 取走草稿：读完就删，避免下次打开又弹出来。
 * @returns 草稿；没有时返回 null
 */
async function takeDraft() {
    try {
        const dir = await resolveDir();
        const text = String((await readText(dir + '/' + DRAFT_FILE)) || '').trim();
        if (!text)
            return null;
        const parsed = JSON.parse(text);
        const title = String((parsed && parsed.title) || '').trim();
        const content = String((parsed && parsed.content) || '').trim();
        // 读完就清掉
        try {
            await Tools.Files.write(dir + '/' + DRAFT_FILE, '');
        }
        catch {
            /* 清不掉也不影响本次使用 */
        }
        if (!title && !content)
            return null;
        return { title, content };
    }
    catch {
        return null;
    }
}
