"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.spaceDir = spaceDir;
exports.resolveDir = resolveDir;
exports.readText = readText;
exports.loadData = loadData;
exports.saveData = saveData;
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
/**
 * 写入存档（写前统一归一化，并让 rev 自增）。
 *
 * rev 是给气泡条轮询用的：管理页任何一次落盘都会让 rev 变大，
 * 气泡条发现 rev 变了就重新 loadData，不需要重启 Operit。
 * @param data 存档
 * @returns 归一化后的存档
 */
async function saveData(data) {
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
    await Tools.Files.write(dir + '/' + DATA_FILE, JSON.stringify(payload, null, 2));
    return payload;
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
        return Number(JSON.parse(text).rev) || 0;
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
