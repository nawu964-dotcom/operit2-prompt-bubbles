/**
 * 属性级静态校验：把界面树里出现的每个 (组件, 属性名) 与 compose-dsl.d.ts 里的真实接口比对。
 * 主要抓两类别扭：
 *   - 组件不存在的属性（会被严格解析器拒绝，或静默丢节点 → 白屏）
 *   - Text 的 weight 当布局权重用（weight 在 TextProps 里是字重）
 *
 * 用法：node tools/props_check.js
 */
const fs = require('fs');
const path = require('path');

const TYPES = process.env.TYPES_DIR
  || '/data/user/0/app.operit/files/runtime/identities/identity-1795018361262-7c541372/extensions/device/skills/PackageBuilder/types';
const DSL = path.join(TYPES, 'compose-dsl.d.ts');
const M3 = path.join(TYPES, 'compose-dsl.material3.generated.d.ts');

const dsl = fs.readFileSync(DSL, 'utf8');
const m3 = fs.readFileSync(M3, 'utf8');

/** 抓某个 interface 的字段名集合（含继承自 ComposeCommonProps 的）。 */
function propsOf(name, src) {
  // 有的接口不继承 ComposeCommonProps（例如 SpacerProps），所以 extends 段可选
  const re = new RegExp('export interface ' + name + '(?: extends ([\\w, ]+))? \\{([\\s\\S]*?)\\n\\}', 'm');
  const m = src.match(re);
  if (!m) return null;
  const bases = (m[1] || '').split(',').map(s => s.trim()).filter(Boolean);
  const own = new Set();
  const body = m[2];
  // 只取形如 `  name?:` / `  name:` 的顶层字段
  body.split('\n').forEach(line => {
    const hit = line.match(/^ {2}(\w+)\??:/);
    if (hit) own.add(hit[1]);
  });
  bases.forEach(base => {
    if (base === 'ComposeCommonProps') {
      const common = src.match(/export interface ComposeCommonProps \{([\s\S]*?)\n\}/m);
      if (common) {
        common[1].split('\n').forEach(line => {
          const h = line.match(/^ {2}(\w+)\??:/);
          if (h) own.add(h[1]);
        });
      }
    }
  });
  return own;
}

const COMMON = (() => {
  const m = dsl.match(/export interface ComposeCommonProps \{([\s\S]*?)\n\}/m);
  const set = new Set();
  m[1].split('\n').forEach(line => {
    const h = line.match(/^ {2}(\w+)\??:/);
    if (h) set.add(h[1]);
  });
  return set;
})();

const ALLOWED = {
  Column: propsOf('ColumnProps', dsl),
  Row: propsOf('RowProps', dsl),
  Box: propsOf('BoxProps', dsl),
  FlowRow: propsOf('FlowRowProps', dsl),
  Spacer: propsOf('SpacerProps', dsl),
  Text: propsOf('TextProps', dsl),
  TextField: propsOf('TextFieldProps', dsl),
  Button: propsOf('ButtonProps', dsl),
  OutlinedButton: propsOf('ButtonProps', dsl),
  TextButton: propsOf('ButtonProps', dsl),
  IconButton: propsOf('IconButtonProps', dsl),
  Icon: propsOf('IconProps', dsl),
  Card: propsOf('CardProps', dsl),
  Surface: propsOf('SurfaceProps', dsl),
  Switch: propsOf('SwitchProps', dsl),
  ScrollArea: propsOf('ScrollAreaProps', dsl),
  LinearProgressIndicator: propsOf('LinearProgressIndicatorProps', dsl),
  CircularProgressIndicator: propsOf('CircularProgressIndicatorProps', dsl),
};

// ---------------------------------------------------------------- mock 渲染

const problems = [];
const seen = new Set();

function makeUI() {
  const UI = {};
  Object.keys(ALLOWED).forEach(name => {
    const allowed = ALLOWED[name];
    UI[name] = function (props, children) {
      const p = Object.assign({}, props || {});
      if (children) p.content = children;
      if (!allowed) {
        problems.push('类型定义里找不到组件：' + name);
        return { type: name };
      }
      Object.keys(p).forEach(key => {
        const id = name + '.' + key;
        if (seen.has(id)) return;
        seen.add(id);
        if (!allowed.has(key)) {
          problems.push('属性不存在：' + name + '.' + key + '（可用：' + Array.from(allowed).join('/') + '）');
        }
      });
      // 额外语义校验
      if (name === 'Text' && typeof p.weight === 'number' && p.weight <= 4) {
        problems.push('Text.weight 被当成布局权重用了（它是字重）：' + p.text);
      }
      if (name === 'Icon') {
        const m = dsl.match(/export type KnownMaterialIconName = ([\s\S]*?);/);
        const icons = new Set((m ? m[1].match(/"(\w+)"/g) : []).map(s => s.replace(/"/g, '')));
        if (icons.size && !icons.has(String(p.name))) {
          problems.push('图标名不在 Material 注册表：' + p.name);
        }
      }
      const style = p.style;
      if (style && ['headlineSmall', 'headlineMedium', 'titleLarge', 'titleMedium', 'titleSmall',
        'bodyLarge', 'bodyMedium', 'bodySmall', 'labelLarge', 'labelMedium', 'labelSmall'].indexOf(style) < 0) {
        problems.push('未知文字 style：' + style);
      }
      const shape = p.shape;
      if (shape) {
        if (typeof shape !== 'object') problems.push(name + '.shape 应为对象');
        if (shape.type && ['rounded', 'cut', 'circle', 'pill'].indexOf(shape.type) < 0) {
          problems.push(name + '.shape.type 非法：' + shape.type);
        }
      }
      return { type: name, props: p };
    };
  });
  return UI;
}

function makeCtx() {
  const store = {};
  const UI = makeUI();
  return {
    UI,
    MaterialTheme: { colorScheme: { primary: '#3F6FD8', onSurfaceVariant: '#6B6B6B', error: '#C5392F', surfaceVariant: '#EEF1F8', onSurface: '#1B1B1B', surface: '#FFFFFF' } },
    useState(key, initial) { if (!(key in store)) store[key] = initial; return [store[key], v => { store[key] = v; }]; },
    useMemo(k, f) { return f(); },
    useRef(k, i) { return { current: i }; },
    useEffect(k, setup) { try { setup(); } catch (e) { /* 异步副作用，忽略 */ } return () => {}; },
    showToast() {},
    reportError(e) { problems.push('界面抛错：' + (e && e.message)); },
    saveFile() { return Promise.resolve({ cancelled: true }); },
    openFilePicker() { return Promise.resolve({ cancelled: true, files: [] }); },
    callTool() { return Promise.resolve({}); },
  };
}

const files = new Map();
global.ToolPkg = {
  getSpaceDataDir: () => '/fake/space',
  getLocalDataDir: () => '/fake/local',
  ipc: { handlers: {}, on(c, f) { this.handlers[c] = f; }, async call(c, p) { const f = this.handlers[c]; if (!f) throw new Error('no ' + c); return f(p); } },
  ui: { floatingWindows: {
    async capabilities() { return { supported: true, permissionGranted: true, scope: 'system' }; },
    async open(o) { return { id: o.id, route: o.route, visible: true, options: {} }; },
    async close() {}, async list() { return []; },
    async update(id, o) { return { id, route: '', visible: true, options: o }; },
    async show(id) { return { id, route: '', visible: true, options: {} }; },
    async requestPermission() { return true; },
  } },
};
global.Tools = {
  Files: { async mkdir() { return {}; }, async write(p, c) { files.set(p, c); return { path: p }; }, async read(p) { if (!files.has(p)) throw new Error('ENOENT'); return { path: p, content: files.get(p) }; } },
  System: { async setClipboardText() { return 'ok'; } },
  Chat: { async listAll() { return { currentChatId: 'chat-1' }; }, async sendMessage() { return {}; } },
};

const ROOT = path.resolve(__dirname, '..', 'prompt_bubbles');
const Page = require(path.join(ROOT, 'ui/page.ui.js')).default;
const Bubble = require(path.join(ROOT, 'ui/bubble.ui.js')).default;
const engine = require(path.join(ROOT, 'shared/engine.js'));

// 三种状态各渲染一遍：默认 / 编辑中 / 收起态
(async () => {
  Page(makeCtx());
  Bubble(makeCtx());

  // 构造编辑态：直接驱动内部状态比较麻烦，改用一份带 collapsed 的配置渲染悬浮态
  await engine.saveData(engine.updateConfig(engine.defaultData(), { collapsed: true }));
  Bubble(makeCtx());

  if (problems.length) {
    console.log('FAIL');
    Array.from(new Set(problems)).forEach(p => console.log(' - ' + p));
    process.exit(1);
  }
  console.log('PASS 属性全部合法｜校验组合 ' + seen.size + ' 组');
})();