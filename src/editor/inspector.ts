import type { Color, NumberLock, ObjectDef, Project, SceneDef, TimeKey } from '../core/types';
import { h } from '../ui/dom';
import { CLUE_COLORS, DEFAULT_CLUE_SIZE } from '../objects/clue';
import {
  DEFAULT_WAINSCOT, DEFAULT_WALL, KIND_ICON, KIND_LABEL, WAINSCOT_PRESETS, WALL_PRESETS, fromHex, toHex,
} from './catalog';
import { canContain, findTraySpot, freeSpot, freeSpotNear, isOnWall } from './layout';

export interface EditOptions {
  /** 相同 key 的連續修改合併成一次復原（打字用） */
  merge?: string;
  /** 右側面板也要重畫（欄位會增減時） */
  rebuildInspector?: boolean;
  /** 3D 畫面晚一點再更新（打字時不要每個字都重建模型） */
  deferStage?: boolean;
}

/** 屬性面板需要編輯器提供的功能 */
export interface EditorContext {
  readonly project: Project;
  readonly scene: SceneDef;
  edit(fn: () => void, opts?: EditOptions): void;
  select(id: string | null): void;
  deleteObject(id: string): void;
  duplicateObject(id: string): void;
  deleteScene(id: string): void;
  addKeyInto(chestId: string): void;
  addReturnDoor(doorId: string): void;
  /** 目前特寫中的物件 */
  readonly focusedId: string | null;
  /** 進入 / 離開物件特寫 */
  focus(id: string | null): void;
  /** 進入「點表面貼上線索」模式；onObject 有值時先進入那個物件的特寫 */
  startPlacing(onObject?: string): void;
}

/** 可以進入特寫（翻轉查看、貼線索）的物件 */
const FOCUSABLE = new Set(['chest', 'table', 'letter', 'door']);

type LockMode = 'none' | 'number' | 'key';
const lockModeOf = (o: ObjectDef): LockMode => (o.lock ? 'number' : o.requires != null ? 'key' : 'none');

// ---------- 表單小工具 ----------

function field(label: string, control: Node, help?: string) {
  return h('div', { className: 'ed-field' }, h('label', {}, label), control, help && h('small', { className: 'help' }, help));
}

function text(value: string, onInput: (v: string) => void, props: Partial<HTMLInputElement> = {}) {
  const el = h('input', { type: 'text', value, ...props });
  el.oninput = () => onInput(el.value);
  return el;
}

function area(value: string, onInput: (v: string) => void, rows = 3) {
  const el = h('textarea', { value, rows });
  el.oninput = () => onInput(el.value);
  return el;
}

function choose<T extends string>(options: [T, string][], value: T, onChange: (v: T) => void) {
  const el = h('select', {}, ...options.map(([v, label]) => h('option', { value: v, textContent: label, selected: v === value })));
  el.onchange = () => onChange(el.value as T);
  return el;
}

function check(label: string, value: boolean, onChange: (v: boolean) => void) {
  const input = h('input', { type: 'checkbox', checked: value });
  input.onchange = () => onChange(input.checked);
  return h('label', { className: 'ed-check' }, input, label);
}

function seg<T extends string>(options: [T, string][], value: T, onPick: (v: T) => void) {
  return h('div', { className: 'seg' }, ...options.map(([v, label]) =>
    h('button', { className: v === value ? 'on' : '', textContent: label, onclick: () => onPick(v) })));
}

/** 顏色預設按鈕；paint 回傳要顯示的顏色，null 表示「不要」 */
function swatches<T>(presets: { name: string; color: T }[], current: T, paint: (c: T) => Color | null, onPick: (c: T) => void) {
  const key = (c: T) => (c === undefined ? 'default' : JSON.stringify(c));
  return h('div', { className: 'swatches' }, ...presets.map(p => {
    const color = paint(p.color);
    const dot = h('i');
    if (color) dot.style.background = toHex(color);
    return h('button', {
      className: `swatch${key(p.color) === key(current) ? ' on' : ''}${color ? '' : ' none'}`,
      title: p.name,
      onclick: () => onPick(p.color),
    }, dot, h('span', {}, p.name));
  }));
}

function colorPicker(value: Color, onChange: (c: Color) => void) {
  const el = h('input', { type: 'color', value: toHex(value), title: '自訂顏色' });
  el.onchange = () => onChange(fromHex(el.value));   // 選完才套用，避免拖曳選色時不停重建房間
  return el;
}

const section = (title: string, ...children: (Node | false | null | undefined)[]) =>
  h('section', { className: 'ed-section' }, h('h4', {}, title), ...children);

// ---------- 房間設定 ----------

export function renderSceneInspector(ctx: EditorContext): HTMLElement {
  const { project, scene } = ctx;
  const isStart = project.meta.startScene === scene.id;
  const wainscot = scene.room.wainscot;
  const title = h('strong', {}, scene.name);

  return h('div', {},
    h('div', { className: 'ed-inspector-head' }, h('span', { className: 'ed-kind' }, '🏠'), h('div', {}, h('small', {}, '房間'), title)),
    section('基本',
      field('房間名稱', text(scene.name, v => {
        title.textContent = v;
        ctx.edit(() => { scene.name = v; }, { merge: `scene-name-${scene.id}` });
      })),
      field('時間', seg<TimeKey>([['day', '白天'], ['dusk', '黃昏'], ['night', '夜晚']], scene.time,
        v => ctx.edit(() => { scene.time = v; }, { rebuildInspector: true }))),
      isStart
        ? h('p', { className: 'ed-badge' }, '★ 遊戲從這個房間開始')
        : h('button', { className: 'ghost small', textContent: '★ 設為起始房間',
          onclick: () => ctx.edit(() => { project.meta.startScene = scene.id; }, { rebuildInspector: true }) }),
    ),
    section('牆面',
      swatches(WALL_PRESETS, scene.room.wall ?? null, c => c ?? DEFAULT_WALL,
        c => ctx.edit(() => { if (c) scene.room.wall = c; else delete scene.room.wall; }, { rebuildInspector: true })),
      field('自訂顏色', colorPicker(scene.room.wall ?? DEFAULT_WALL, c => ctx.edit(() => { scene.room.wall = c; }, { rebuildInspector: true }))),
    ),
    section('護牆板（牆面下半部的木板）',
      swatches(WAINSCOT_PRESETS, wainscot, c => (c === undefined ? DEFAULT_WAINSCOT : c),
        c => ctx.edit(() => { if (c === undefined) delete scene.room.wainscot; else scene.room.wainscot = c; }, { rebuildInspector: true })),
      wainscot !== null && field('自訂顏色', colorPicker(wainscot ?? DEFAULT_WAINSCOT, c => ctx.edit(() => { scene.room.wainscot = c; }, { rebuildInspector: true }))),
    ),
    project.scenes.length > 1 && h('button', { className: 'danger', textContent: '刪除這個房間', onclick: () => ctx.deleteScene(scene.id) }),
  );
}

// ---------- 物件設定 ----------

export function renderObjectInspector(ctx: EditorContext, o: ObjectDef): HTMLElement {
  const { project, scene } = ctx;
  const parent = o.parent ? scene.objects.find(x => x.id === o.parent) : undefined;
  const item = o.gives ? project.items.find(i => i.id === o.gives) : undefined;

  const title = h('strong', {}, o.name || '（未命名）');
  const rename = (v: string) => {
    title.textContent = v || '（未命名）';
    ctx.edit(() => {
      o.name = v;
      if (item) item.name = v;          // 鑰匙的名稱就是背包裡道具的名稱
    }, { merge: `name-${o.id}` });
  };

  return h('div', {},
    h('div', { className: 'ed-inspector-head' },
      h('span', { className: 'ed-kind' }, KIND_ICON[o.kind]),
      h('div', {}, h('small', {}, KIND_LABEL[o.kind]), title)),
    section('基本',
      field('名稱', text(o.name, rename), o.kind === 'key' ? '玩家撿起來後，背包裡顯示的就是這個名稱' : undefined),
      o.kind !== 'door' && o.kind !== 'window' && field(o.kind === 'clue' ? '文字方向' : '方向', rotation(ctx, o)),
      o.kind === 'chest' && check('點一下可以拿起來 360° 查看', !!o.inspectable,
        v => ctx.edit(() => { o.inspectable = v || undefined; })),
      FOCUSABLE.has(o.kind) && (ctx.focusedId === o.id
        ? h('button', { className: 'ghost small wide', textContent: '← 回到房間', onclick: () => ctx.focus(null) })
        : h('button', { className: 'ghost small wide', textContent: '🔍 特寫編輯（翻轉查看、貼線索）', onclick: () => ctx.focus(o.id) })),
      !!DECOR_HELP[o.kind] && h('small', { className: 'help' }, DECOR_HELP[o.kind]),
    ),
    o.kind === 'clue' && clueSection(ctx, o, parent),
    o.kind === 'chest' && chestSection(ctx, o),
    (o.kind === 'chest' || o.kind === 'door') && lockSection(ctx, o),
    (o.kind === 'key' || o.kind === 'letter' || o.kind === 'note') && placeSection(ctx, o, parent),
    o.kind === 'door' && doorSection(ctx, o),
    o.kind === 'letter' && letterSection(ctx, o),
    o.kind === 'note' && noteSection(ctx, o),
    h('div', { className: 'ed-row' },
      h('button', { className: 'ghost small', textContent: '複製', title: 'Ctrl+D', onclick: () => ctx.duplicateObject(o.id) }),
      h('button', { className: 'danger', textContent: '刪除', title: 'Delete', onclick: () => ctx.deleteObject(o.id) })),
  );
}

const DECOR_HELP: Partial<Record<string, string>> = {
  window: '按住拖曳可以在牆上左右、上下移動，陽光會跟著從窗戶照進來',
  table: '晚上和黃昏檯燈會亮；按住拖曳移動',
  rug: '其他物件可以放在地毯上；按住拖曳移動',
};

const toDeg = (rad: number) => Math.round((((rad * 180) / Math.PI) % 360 + 360) % 360);

function rotation(ctx: EditorContext, o: ObjectDef) {
  const label = h('span', { className: 'ed-value', textContent: `${toDeg(o.rotationY ?? 0)}°` });
  const el = h('input', { type: 'range', min: '0', max: '355', step: '5', value: String(toDeg(o.rotationY ?? 0)) });
  el.oninput = () => {
    label.textContent = `${el.value}°`;
    ctx.edit(() => { o.rotationY = (Number(el.value) * Math.PI) / 180; }, { merge: `rot-${o.id}` });
  };
  return h('div', { className: 'ed-range' }, el, label);
}

/** 線索大小（文字高度，公尺）；貼在牆上要「中」以上從鏡頭才看得清楚 */
const CLUE_SIZES: [string, string][] = [['0.1', '小'], ['0.2', '中'], ['0.3', '大'], ['0.45', '特大']];
/** 舊專案的大小不一定剛好是這幾種，顯示最接近的那一個 */
const nearestSize = (size: number) =>
  CLUE_SIZES.reduce((best, [v]) => (Math.abs(Number(v) - size) < Math.abs(Number(best) - size) ? v : best), CLUE_SIZES[1][0]);

function clueSection(ctx: EditorContext, o: ObjectDef, parent: ObjectDef | undefined) {
  const props = o.props ?? {};
  const setProp = (key: string, v: string, opts: EditOptions = {}) => ctx.edit(() => { o.props = { ...o.props, [key]: v }; }, opts);
  const ny = o.normal?.[1] ?? 0;
  const where = parent
    ? `貼在「${parent.name}」上（會跟著它一起移動）`
    : ny > 0.9 ? '貼在地板上' : ny < -0.9 ? '貼在天花板上' : '貼在牆上';
  return section('線索文字',
    field('文字', text(props.text ?? '', v => setProp('text', v, { merge: `clue-${o.id}`, deferStage: true }), { maxLength: 16 }),
      '例如密碼數字、提示的字'),
    field('顏色', seg(Object.entries(CLUE_COLORS).map(([k, c]) => [k, c.name] as [string, string]), props.color ?? 'ink',
      v => setProp('color', v, { rebuildInspector: true }))),
    field('大小', seg(CLUE_SIZES, nearestSize(Number(props.size) || DEFAULT_CLUE_SIZE),
      v => setProp('size', v, { rebuildInspector: true }))),
    h('p', { className: 'ed-badge' }, `📍 ${where}`),
    h('small', { className: 'help' }, '在畫面上按住文字拖曳，可以移到任何表面：牆、地板、窗框、箱子的任何一面。要貼在箱底或箱子裡，先選箱子按「特寫編輯」。'),
  );
}

function lockSection(ctx: EditorContext, o: ObjectDef) {
  const mode = lockModeOf(o);
  const keys = ctx.project.items;
  const setMode = (m: LockMode) => ctx.edit(() => {
    delete o.initialState;
    if (m === 'number') {
      o.lock = { type: 'number', digits: 4, answer: '1234', wrongMessage: '密碼不對…' };
      delete o.requires;
    } else if (m === 'key') {
      delete o.lock;
      o.requires = keys[0]?.id ?? '';
    } else {
      delete o.lock;
      delete o.requires;
    }
  }, { rebuildInspector: true });

  return section('上鎖',
    field('怎麼打開', choose<LockMode>([['none', '不上鎖'], ['number', '輸入數字密碼'], ['key', '使用鑰匙']], mode, setMode)),
    o.lock && numberLockFields(ctx, o, o.lock),
    mode === 'key' && field('需要哪一把鑰匙',
      keys.length
        ? choose<string>([['', '（請選擇）'], ...keys.map(k => [k.id, k.name] as [string, string])], o.requires ?? '',
          v => ctx.edit(() => { o.requires = v; }))
        : h('p', { className: 'help warn' }, '專案裡還沒有鑰匙，先從左邊物件庫加一把鑰匙'),
      '玩家要先在背包選取這把鑰匙，再點這個物件'),
    mode !== 'none' && field('打開時顯示', text(o.openMessage ?? '', v => ctx.edit(() => { o.openMessage = v || undefined; }, { merge: `open-${o.id}` }))),
  );
}

function numberLockFields(ctx: EditorContext, o: ObjectDef, lock: NumberLock) {
  const answer = text(lock.answer, () => {}, { inputMode: 'numeric', maxLength: lock.digits, className: 'ed-code' });
  answer.oninput = () => {
    answer.value = answer.value.replace(/\D/g, '').slice(0, lock.digits);
    ctx.edit(() => { lock.answer = answer.value; }, { merge: `answer-${o.id}` });
  };
  return h('div', {},
    field('密碼位數', choose<string>(['3', '4', '5', '6'].map(d => [d, `${d} 位`] as [string, string]), String(lock.digits), v => ctx.edit(() => {
      lock.digits = Number(v);
      lock.answer = lock.answer.slice(0, lock.digits).padEnd(lock.digits, '0');
    }, { rebuildInspector: true }))),
    field('正確密碼', answer),
    field('答錯時顯示', text(lock.wrongMessage ?? '', v => ctx.edit(() => { lock.wrongMessage = v || undefined; }, { merge: `wrong-${o.id}` }))),
  );
}

function chestSection(ctx: EditorContext, o: ObjectDef) {
  const children = ctx.scene.objects.filter(x => x.parent === o.id);
  const chip = (c: ObjectDef) => h('button', { className: 'chip-btn', textContent: `${KIND_ICON[c.kind]} ${c.name}`, onclick: () => ctx.select(c.id) });
  return section('箱子',
    field('箱子裡的東西', h('div', { className: 'ed-contents' },
      ...children.filter(c => c.kind !== 'clue').map(chip),
      // 托盤還有空位才顯示（用一把假想的鑰匙試放看看）
      findTraySpot(ctx.scene, { id: '', kind: 'key', name: '', position: [0, 0, 0] }, o.id)
        ? h('button', { className: 'ghost small', textContent: '＋ 放一把鑰匙進去', onclick: () => ctx.addKeyInto(o.id) })
        : h('small', { className: 'help warn' }, '箱子已經放滿了')),
    '選取箱子裡的鑰匙後，可以在畫面上拖曳換位置'),
    field('箱子上的線索', h('div', { className: 'ed-contents' },
      ...children.filter(c => c.kind === 'clue').map(chip),
      h('button', { className: 'ghost small', textContent: '＋ 貼線索', onclick: () => ctx.startPlacing(o.id) })),
    '會打開箱子的特寫，點箱子的任何地方（箱底、側面、箱蓋內側…）就能貼上'),
  );
}

function placeSection(ctx: EditorContext, o: ObjectDef, parent: ObjectDef | undefined) {
  // 只列出真的放得進去（有空位）的箱子
  const boxes = ctx.scene.objects.filter(x => canContain(x.kind, o.kind) && (x.id === o.parent || findTraySpot(ctx.scene, o, x.id)));
  const onWall = o.kind === 'note' && isOnWall(o);
  const help = parent && isLocked(parent)
    ? `「${parent.name}」打開後才拿得到`
    : onWall ? '在畫面上按住紙條，可以沿著牆左右、上下移動'
      : o.kind === 'key' ? '玩家點一下就會放進背包' : '也可以在左邊清單把它拖進箱子裡';
  const options: [string, string][] = [['', '地上'], ...(o.kind === 'note' ? [[WALL, '牆上'] as [string, string]] : []),
    ...boxes.map(c => [c.id, `${c.name}裡面`] as [string, string])];
  return section('位置',
    field('放在哪裡', choose<string>(options, parent?.id ?? (onWall ? WALL : ''),
      v => ctx.edit(() => placeAt(ctx.scene, o, v), { rebuildInspector: true })),
    help),
  );
}

const isLocked = (o: ObjectDef) => !!o.lock || o.requires != null;

/** 「放在哪裡」選單裡代表「牆上」的值 */
const WALL = '__wall';

/** 依選單的選擇移動物件：地上、牆上（只有提示紙條）、或某個箱子裡 */
function placeAt(scene: SceneDef, o: ObjectDef, where: string) {
  const wasOnWall = isOnWall(o) && o.kind === 'note';
  if (where === WALL) {
    if (o.parent) delete o.parent;
    o.props = { ...o.props, mount: 'wall' };
    o.rotationY = 0;
    o.position = freeSpot(scene, o);
  } else if (where === '' && wasOnWall) {
    delete o.props!.mount;
    o.rotationY = 0;
    o.position = freeSpot(scene, o);
  } else {
    moveInto(scene, o, where || undefined);
  }
}

/** 把物件放進箱子（托盤上找空位）或拿出來放在箱子旁邊的地上 */
export function moveInto(scene: SceneDef, item: ObjectDef, containerId: string | undefined) {
  const from = item.parent ? scene.objects.find(x => x.id === item.parent) : undefined;
  if (containerId) {
    const spot = findTraySpot(scene, item, containerId);
    if (!spot) return;
    if (item.props?.mount) delete item.props.mount;     // 從牆上拿下來放進箱子
    item.parent = containerId;
    item.rotationY = 0;
    item.position = spot;
  } else if (from) {
    delete item.parent;
    item.position = freeSpotNear(scene, item, [from.position[0], 0, from.position[2]]);
  }
}

function doorSection(ctx: EditorContext, o: ObjectDef) {
  const others = ctx.project.scenes.filter(s => s.id !== ctx.scene.id);
  const target = o.goto ? ctx.project.scenes.find(s => s.id === o.goto) : undefined;
  const hasReturn = target?.objects.some(x => x.goto === ctx.scene.id);
  return section('門',
    field('通往', others.length
      ? choose<string>([['', '（還沒設定）'], ...others.map(s => [s.id, s.name] as [string, string])], o.goto ?? '',
        v => ctx.edit(() => { o.goto = v || undefined; }, { rebuildInspector: true }))
      : h('p', { className: 'help warn' }, '專案裡只有一個房間，先在左邊「＋ 新增房間」'),
    '門打開後，玩家點門就會走到那個房間'),
    target && !hasReturn && h('button', {
      className: 'ghost small', textContent: `＋ 在「${target.name}」放一扇回來的門`, onclick: () => ctx.addReturnDoor(o.id),
    }),
  );
}

function noteSection(ctx: EditorContext, o: ObjectDef) {
  return section('提示',
    field('提示內容', area(o.message ?? '', v => ctx.edit(() => { o.message = v || undefined; }, { merge: `msg-${o.id}` }), 4),
      '玩家點紙條的時候顯示；劇情或通關請用信封'),
  );
}

function letterSection(ctx: EditorContext, o: ObjectDef) {
  return section('信',
    field('內容', area(o.message ?? '', v => ctx.edit(() => { o.message = v || undefined; }, { merge: `msg-${o.id}` }), 4),
      '玩家點信的時候顯示'),
    check('讀完就通關（顯示通關畫面）', !!o.ending, v => ctx.edit(() => { o.ending = v || undefined; })),
  );
}
