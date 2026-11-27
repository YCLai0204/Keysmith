import { chapterLabel, moveSceneToChapter, sceneLabel, shiftScene } from '../core/chapters';
import { ANY_LIGHTER, LIDDED } from '../core/compile';
import { newId } from '../core/ids';
import { PART_DEFAULT, TRINKETS, TRINKET_LOOKS, isPickupObject, isTrinketLook, trinketLook } from '../core/items';
import { COLORS, DIRECTIONS, LOCK_LABEL, SYMBOLS, answerProblem, extendPattern, formatAnswer, isClockKind, normalizeAnswer } from '../core/locks';
import type { Ambience, CeilingKind, Color, FloorKind, ItemDef, LockDef, LockType, ObjectDef, Project, SceneDef, LampKind, TimeKey, TrinketLook, WallKind } from '../core/types';
import { h } from '../ui/dom';
import { AMBIENCE_LABEL, previewAmbience } from '../ui/sound';
import { BUTTON_COLORS } from '../objects/button';
import { CLUE_COLORS, DEFAULT_CLUE_SIZE } from '../objects/clue';
import { DEFAULT_HOTSPOT_SIZE, HOTSPOT_LOOKS } from '../objects/hotspot';
import { SKINS, setSkin, skinOf } from '../objects/skins';
import { isContainer, onTopOf } from '../objects/containers';
import {
  DEFAULT_WAINSCOT, DEFAULT_WALL, KIND_LABEL, MAGNIFIER_DESC, buttonName, isSurfaceKind, type SurfaceKind, WAINSCOT_PRESETS, WALL_PRESETS, fromHex, toHex,
} from './catalog';
import { kindIcon } from './kindIcons';
import { pickImage } from './imageUpload';
import { renderObjectRules } from './rulesPanel';
import { ownRules } from '../core/references';
import { CEILING_LABEL, FLOOR_LABEL, LAMP_LABEL, THEMES, WALL_LABEL, matchTheme } from './themes';
import { ceilingOf } from '../scene/room';
import { isRuleLocked } from '../core/compile';
import { canContain, canHoldOnTop, findTraySpot, freeSpot, freeSpotNear, isContainable, isOnWall } from './layout';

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
  /** 房間選色時的即時預覽（還沒真的改資料） */
  previewRoomColor(part: 'wall' | 'floor' | 'wainscot', from: [number, number, number], to: [number, number, number]): void;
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
  startPlacing(onObject?: string, kind?: SurfaceKind): void;
  /** 打開「進階規則」視窗 */
  openRules(): void;
  /** 打開「道具組合」視窗 */
  openCombos(): void;
}

/** 可以進入特寫（翻轉查看、貼線索）的物件 */
const FOCUSABLE = new Set(['chest', 'safe', 'cabinet', 'desk', 'table', 'letter', 'door', 'bookshelf', 'crate', 'barrel', 'suitcase', 'medkit']);

type LockMode = 'none' | LockType | 'key' | 'rule';
const lockModeOf = (o: ObjectDef): LockMode => (o.lock ? o.lock.type : o.requires != null ? 'key' : o.initialState === 'locked' ? 'rule' : 'none');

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

/**
 * 自訂顏色。重建房間要產生新的貼圖（大約 0.3 秒），拖曳選色時不能每動一下就重建：
 * 拖曳中呼叫 onPreview（把現有的材質染色，馬上看得到），選好（change）才 onChange 真的套用。
 */
function colorPicker(value: Color, onChange: (c: Color) => void, onPreview?: (from: Color, to: Color) => void) {
  const el = h('input', { type: 'color', value: toHex(value), title: '自訂顏色' });
  if (onPreview) el.oninput = () => onPreview(value, fromHex(el.value));
  el.onchange = () => onChange(fromHex(el.value));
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
  const chapters = project.chapters ?? [];

  return h('div', {},
    h('div', { className: 'ed-inspector-head' }, h('span', { className: 'ed-kind' }, '🏠'), h('div', {}, h('small', {}, '房間'), title)),
    section('基本',
      field('房間名稱', text(scene.name, v => {
        title.textContent = v;
        ctx.edit(() => { scene.name = v; }, { merge: `scene-name-${scene.id}` });
      })),
      field('時間', seg<TimeKey>([['day', '白天'], ['dusk', '黃昏'], ['night', '夜晚']], scene.time,
        v => ctx.edit(() => { scene.time = v; }, { rebuildInspector: true }))),
      field('燈光', seg<'on' | 'dark'>([['on', '💡 燈亮著'], ['dark', '🌑 停電']], scene.dark ? 'dark' : 'on', v => ctx.edit(() => {
        if (v === 'dark') scene.dark = true; else delete scene.dark;
      }, { rebuildInspector: true })), scene.dark
        ? '停電：試玩時整個房間幾乎全黑，玩家要拿手電筒（或點亮燭台）才看得到東西。編輯器裡照常顯示，方便擺放。'
        : '想做要用手電筒找東西的房間，可以選「停電」'),
      field('背景聲', choose<Ambience | ''>([['', '🔇 安靜'], ...(Object.entries(AMBIENCE_LABEL) as [Ambience, string][])], scene.ambience ?? '', v => {
        ctx.edit(() => { if (v) scene.ambience = v; else delete scene.ambience; });
        if (v) previewAmbience(v);
      }), '玩家在這個房間時一直播放的聲音；選了會先試聽 3 秒'),
      chapters.length > 0 && field('所屬大關', choose<string>([['', '（不分大關）'], ...chapters.map(c => [c.id, chapterLabel(project, c)] as [string, string])],
        scene.chapter ?? '', v => ctx.edit(() => moveSceneToChapter(project, scene.id, v || undefined), { rebuildInspector: true })),
      '大關只是用資料夾整理房間，不影響遊戲怎麼走'),
      chapters.length > 0 && field('順序', h('div', { className: 'ed-row' },
        h('button', { className: 'ghost small', textContent: '↑ 往前', onclick: () => ctx.edit(() => shiftScene(project, scene.id, -1), { rebuildInspector: true }) }),
        h('button', { className: 'ghost small', textContent: '↓ 往後', onclick: () => ctx.edit(() => shiftScene(project, scene.id, 1), { rebuildInspector: true }) })),
      '在同一個大關裡調整前後（也可以直接在左邊清單拖曳）'),
      isStart
        ? h('p', { className: 'ed-badge' }, '★ 遊戲從這個房間開始')
        : h('button', { className: 'ghost small', textContent: '★ 設為起始房間',
          onclick: () => ctx.edit(() => { project.meta.startScene = scene.id; }, { rebuildInspector: true }) }),
    ),
    exitsSection(ctx),
    hintsSection(ctx),
    section('主題',
      h('div', { className: 'ed-themes' }, ...THEMES.map(t => h('button', {
        className: `ed-theme${matchTheme(scene.room) === t.id ? ' on' : ''}`,
        title: `套用「${t.name}」（地板、牆面、天花板、燈、時間，還有門窗、家具的外觀）`,
        onclick: () => ctx.edit(() => {
          const backImage = scene.room.backImage;     // 上傳的後牆圖片不因為換主題而不見
          scene.room = { ...JSON.parse(JSON.stringify(t.room)), ...(backImage ? { backImage } : {}) };
          scene.time = t.time;
          for (const o of scene.objects) setSkin(o, t.skins[o.kind]);
        }, { rebuildInspector: true }),
      }, h('span', {}, t.icon), h('small', {}, t.name)))),
      h('small', { className: 'help' }, '一鍵換房間的風格（門窗、家具也會換成搭配的外觀），之後還可以個別調整'),
    ),
    section('地板',
      field('材質', choose<FloorKind>((Object.keys(FLOOR_LABEL) as FloorKind[]).map(k => [k, FLOOR_LABEL[k]] as [FloorKind, string]), scene.room.floor ?? 'wood',
        v => ctx.edit(() => { scene.room.floor = v; }, { rebuildInspector: true }))),
      ['tile', 'checker', 'carpet', 'stone', 'terrazzo'].includes(scene.room.floor ?? '') && field('顏色',
        colorPicker(scene.room.floorColor ?? [200, 196, 188], c => ctx.edit(() => { scene.room.floorColor = c; }, { rebuildInspector: true }),
          (from, to) => ctx.previewRoomColor('floor', from, to))),
    ),
    section('牆面',
      field('材質', choose<WallKind>((Object.keys(WALL_LABEL) as WallKind[]).map(k => [k, WALL_LABEL[k]] as [WallKind, string]), scene.room.wallKind ?? 'plaster',
        v => ctx.edit(() => { scene.room.wallKind = v; }, { rebuildInspector: true }))),
      swatches(WALL_PRESETS, scene.room.wall ?? null, c => c ?? DEFAULT_WALL,
        c => ctx.edit(() => { if (c) scene.room.wall = c; else delete scene.room.wall; }, { rebuildInspector: true })),
      field('自訂顏色', colorPicker(scene.room.wall ?? DEFAULT_WALL, c => ctx.edit(() => { scene.room.wall = c; }, { rebuildInspector: true }),
        (from, to) => ctx.previewRoomColor('wall', from, to))),
    ),
    section('天花板與燈',
      field('天花板', choose<CeilingKind>((Object.keys(CEILING_LABEL) as CeilingKind[]).map(k => [k, CEILING_LABEL[k]] as [CeilingKind, string]), ceilingOf(scene.room),
        v => ctx.edit(() => { scene.room.ceiling = v; }, { rebuildInspector: true }))),
      field('燈', choose<LampKind>((Object.keys(LAMP_LABEL) as LampKind[]).map(k => [k, LAMP_LABEL[k]] as [LampKind, string]), scene.room.lamp ?? 'round',
        v => ctx.edit(() => { scene.room.lamp = v; }, { rebuildInspector: true })),
      '黃昏和夜晚會亮；日光燈、平板燈、LED 燈條白天也亮著'),
    ),
    section('後牆圖片',
      h('div', { className: 'ed-row' },
        h('button', {
          className: 'ghost small', textContent: scene.room.backImage ? '換一張圖片' : '＋ 上傳圖片',
          onclick: async () => {
            const url = await pickImage(1600, 600);
            if (url) ctx.edit(() => { scene.room.backImage = url; }, { rebuildInspector: true });
          },
        }),
        scene.room.backImage && h('button', { className: 'ghost small', textContent: '移除', onclick: () => ctx.edit(() => { delete scene.room.backImage; }, { rebuildInspector: true }) })),
      h('small', { className: 'help' }, '整面後牆換成自己的圖片（例如手繪的背景），會裁成 8:3 的比例；窗戶的位置照樣會挖洞。'),
    ),
    section('護牆板（牆面下半部的木板）',
      swatches(WAINSCOT_PRESETS, wainscot, c => (c === undefined ? DEFAULT_WAINSCOT : c),
        c => ctx.edit(() => { if (c === undefined) delete scene.room.wainscot; else scene.room.wainscot = c; }, { rebuildInspector: true })),
      wainscot !== null && field('自訂顏色', colorPicker(wainscot ?? DEFAULT_WAINSCOT, c => ctx.edit(() => { scene.room.wainscot = c; }, { rebuildInspector: true }),
        (from, to) => ctx.previewRoomColor('wainscot', from, to))),
    ),
    project.scenes.length > 1 && h('button', { className: 'danger', textContent: '刪除這個房間', onclick: () => ctx.deleteScene(scene.id) }),
  );
}

/** 最多幾個提示（太多玩家會一直按、也不好排順序） */
const MAX_HINTS = 6;

/** 這個房間的提示：玩家卡關時按 💡 一個一個看 */
function hintsSection(ctx: EditorContext) {
  const { scene } = ctx;
  const hints = scene.hints ?? [];
  const change = (fn: (list: string[]) => void, opts: EditOptions = { rebuildInspector: true }) => ctx.edit(() => {
    const list = [...(scene.hints ?? [])];
    fn(list);
    if (list.length) scene.hints = list; else delete scene.hints;
  }, opts);
  const add = () => {
    change(list => { list.push(''); });
    document.querySelector<HTMLTextAreaElement>('.ed-hint-row:last-of-type textarea')?.focus();
  };
  return section('提示',
    h('small', { className: 'help' }, '玩家卡關時按畫面右上的 💡，一次看一個。從模糊寫到明確，例如「看看牆上的時鐘」→「時鐘停在幾點？」→「密碼是 0315」。'),
    ...hints.map((t, i) => h('div', { className: 'ed-hint-row' },
      h('span', { className: 'ed-hint-no' }, String(i + 1)),
      area(t, v => change(list => { list[i] = v; }, { merge: `hint-${scene.id}-${i}`, deferStage: true }), 2),
      h('div', { className: 'ed-hint-tools' },
        h('button', { className: 'ghost small', textContent: '↑', title: '往前移', disabled: i === 0, onclick: () => change(list => { [list[i - 1], list[i]] = [list[i], list[i - 1]]; }) }),
        h('button', { className: 'ghost small', textContent: '✕', title: '刪掉這個提示', onclick: () => change(list => { list.splice(i, 1); }) })))),
    hints.length < MAX_HINTS
      ? h('button', { className: 'ghost small', textContent: hints.length ? '＋ 再加一個提示' : '＋ 新增提示', onclick: add })
      : h('small', { className: 'help' }, `最多 ${MAX_HINTS} 個提示`),
  );
}

/** 畫面左右的轉向箭頭：往左 / 往右轉到哪個房間；可以順便設定對面房間的反方向 */
function exitsSection(ctx: EditorContext) {
  const { project, scene } = ctx;
  const others = project.scenes.filter(s => s.id !== scene.id);
  if (!others.length) return section('左右轉向', h('small', { className: 'help' }, '新增第二個房間後，可以設定往左 / 往右轉會看到哪個房間。'));
  const options: [string, string][] = [['', '（沒有）'], ...others.map(s => [s.id, sceneLabel(project, s)] as [string, string])];
  const set = (side: 'left' | 'right', to: string) => ctx.edit(() => {
    const exits = { ...scene.exits };
    if (to) exits[side] = to; else delete exits[side];
    scene.exits = exits;
    // 對面的房間自動設成反方向（往右轉到 B，B 往左轉就回來）
    const back = side === 'left' ? 'right' : 'left';
    const target = project.scenes.find(s => s.id === to);
    if (target && !target.exits?.[back]) target.exits = { ...target.exits, [back]: scene.id };
  }, { rebuildInspector: true });
  return section('左右轉向',
    field('往左轉', choose<string>(options, scene.exits?.left ?? '', v => set('left', v))),
    field('往右轉', choose<string>(options, scene.exits?.right ?? '', v => set('right', v)),
      '試玩時畫面左右會出現箭頭；設定後，對面的房間會自動設成反方向'),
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
      h('span', { className: 'ed-kind' }, kindIcon(o.kind, 'kind-icon big')),
      h('div', {}, h('small', {}, KIND_LABEL[o.kind]), title)),
    section('基本',
      field('名稱', text(o.name, rename), isPickup(o) ? '玩家撿起來後，背包裡顯示的就是這個名稱' : undefined),
      o.kind !== 'door' && o.kind !== 'window' && field(o.kind === 'clue' ? '文字方向' : '方向', rotation(ctx, o)),
      o.kind === 'hotspot' && h('small', { className: 'help' }, '玩家要找到它、點一下才會打開；貼在箱底、書櫃側面、畫框旁邊這種要轉過去或仔細看才發現的地方最好玩'),
      isContainer(o.kind) && check('點一下可以拿起來 360° 查看', !!o.inspectable,
        v => ctx.edit(() => { o.inspectable = v || undefined; })),
      o.kind === 'desk' && !o.inspectable && h('small', { className: 'help' }, '抽屜很淺，書桌離得遠（例如靠在後面的牆邊）時，玩家幾乎看不到抽屜裡的東西；建議打開「360° 查看」'),
      FOCUSABLE.has(o.kind) && (ctx.focusedId === o.id
        ? h('button', { className: 'ghost small wide', textContent: '← 回到房間', onclick: () => ctx.focus(null) })
        : h('button', { className: 'ghost small wide', textContent: '🔍 特寫編輯（翻轉查看、貼線索）', onclick: () => ctx.focus(o.id) })),
      !!DECOR_HELP[o.kind] && h('small', { className: 'help' }, DECOR_HELP[o.kind]),
    ),
    o.kind === 'clue' && clueSection(ctx, o, parent),
    o.kind === 'hotspot' && hotspotSection(ctx, o, parent),
    !!SKINS[o.kind] && skinSection(ctx, o),
    isContainer(o.kind) && chestSection(ctx, o),
    (isContainer(o.kind) || o.kind === 'door' || o.kind === 'stairs') && lockSection(ctx, o),
    isClockKind(o.kind) && clockSection(ctx, o),
    o.kind === 'candle' && candleSection(ctx, o),
    o.kind === 'button' && buttonSection(ctx, o),
    o.kind === 'painting' && paintingSection(ctx, o),
    isContainable(o.kind) && placeSection(ctx, o, parent),
    o.kind === 'part' && partSection(ctx, o),
    o.kind === 'trinket' && trinketSection(ctx, o),
    isPickup(o) && o.kind !== 'part' && o.kind !== 'trinket' && o.gives && comboSection(ctx, o.gives, false),
    o.kind === 'lighter' && section('打火機',
      h('small', { className: 'help' }, '玩家撿起來後，在背包選取打火機再點燭台，就能把蠟燭點著（用了不會不見，可以點很多個）。要讓燭台等玩家來點：選燭台，把「火」設成「玩家點火」。')),
    o.kind === 'magnifier' && magnifierSection(ctx, o),
    o.kind === 'flashlight' && section('手電筒',
      h('small', { className: 'help' }, '玩家撿起來後，點一下背包裡的手電筒就會打開：房間變暗，照到的地方會亮起來，「隱藏的字」只有被照到才看得到。要做隱藏的字：貼一個線索文字，勾選「只有手電筒照到才看得到」。')),
    (o.kind === 'door' || o.kind === 'stairs') && doorSection(ctx, o),
    o.kind === 'letter' && letterSection(ctx, o),
    o.kind === 'note' && noteSection(ctx, o),
    (!NO_RULES.has(o.kind) || isPickup(o) || ownRules(ctx.project, o.id).length > 0) && renderObjectRules(ctx, o),
    h('div', { className: 'ed-row' },
      h('button', { className: 'ghost small', textContent: '複製', title: 'Ctrl+D', onclick: () => ctx.duplicateObject(o.id) }),
      h('button', { className: 'danger', textContent: '刪除', title: 'Delete', onclick: () => ctx.deleteObject(o.id) })),
  );
}

/** 擺飾：玩家點了沒有反應，不能有自己的規則（燭台可以：被點著時的規則；木條箱、酒桶、皮箱、醫藥箱可以打開，也可以） */
const NO_RULES = new Set<ObjectDef['kind']>(['window', 'table', 'rug', 'clue', 'bookshelf', 'painting', 'clock', 'plant',
  'armchair', 'sofa', 'coffeetable', 'vase', 'nightstand', 'chair', 'mantelclock', 'bust',
  'bed', 'tv', 'grandclock', 'oillamp', 'basket', 'chalkboard', 'stool',
  'schooldesk', 'schoolchair', 'screen', 'teatable', 'lantern', 'boombox', 'photoframe', 'magnifier', 'ukulele']);

/** 撿起來會放進背包的東西 */
const isPickup = isPickupObject;

/**
 * 放大鏡：可以設成玩家撿起來用的道具（有 gives），或只是桌上的擺飾。
 * 改成擺飾時把道具刪掉（需要它的地方改成「還沒選」）。
 */
function magnifierSection(ctx: EditorContext, o: ObjectDef) {
  const usable = !!o.gives;
  const toggle = (v: boolean) => ctx.edit(() => {
    if (v && !o.gives) {
      const item: ItemDef = { id: newId('item'), name: o.name, description: MAGNIFIER_DESC, icon: 'magnifier' };
      ctx.project.items.push(item);
      o.gives = item.id;
    } else if (!v && o.gives) {
      const old = o.gives;
      const items = ctx.project.items;
      const i = items.findIndex(x => x.id === old);
      if (i >= 0) items.splice(i, 1);
      for (const s of ctx.project.scenes) for (const x of s.objects) if (x.requires === old) x.requires = '';
      delete o.gives;
    }
  }, { rebuildInspector: true });
  return section('放大鏡',
    check('玩家可以撿起來用', usable, toggle),
    h('small', { className: 'help' }, usable
      ? '玩家撿起來後，點一下背包裡的放大鏡就會拿出來：滑鼠（手機是手指）的地方出現一個圓形鏡片，把底下的東西放大 4 倍。要做很小的字：貼一個線索文字，「隱藏」選「很小，要用放大鏡看」。再點一次背包裡的放大鏡收起來。'
      : '現在只是擺飾，玩家點了沒有反應。勾選後玩家就能撿起來，用來看很小的字。'));
}

/** 零件：說明文字、用在哪些組合（名稱在上面的「基本」改；樣子都一樣，是一片拼圖） */
function partSection(ctx: EditorContext, o: ObjectDef) {
  const item = o.gives ? ctx.project.items.find(i => i.id === o.gives) : undefined;
  return h('div', {},
    section('零件',
      item && field('說明', text(item.description, v => ctx.edit(() => { item.description = v; }, { merge: `desc-${o.id}` }),
        { placeholder: PART_DEFAULT.description }), '玩家把滑鼠移到背包裡的零件上時看得到'),
      h('small', { className: 'help' }, '所有零件長得都一樣（一片拼圖），用名稱分辨，例如取名「鑰匙柄」「鑰匙齒」「齒輪」。設定了道具組合的話，拼圖中間的圓窗會畫著組合後變成的東西（鑰匙、手電筒或打火機）。玩家撿起來後，可以在背包和別的道具組合；也可以直接當成鑰匙（選箱子或門的「使用鑰匙」，再選這個零件）。')),
    o.gives && comboSection(ctx, o.gives, true));
}

/** 小東西的六種樣子（按鈕上只寫名稱：表情符號在各電腦上大小、樣子不一，六個排在一起很亂） */
const TRINKET_OPTIONS: [TrinketLook, string][] = TRINKET_LOOKS.map(k => [k, TRINKETS[k].label]);

/** 換小東西的樣子：背包圖示跟著換；名稱、說明還是舊樣子的預設值時也跟著換（自己改過的不動） */
function changeTrinketLook(item: ItemDef | undefined, from: TrinketLook, to: TrinketLook, o?: ObjectDef) {
  const a = TRINKETS[from], b = TRINKETS[to];
  if (o) {
    o.props = { ...o.props, look: to };
    if (o.name === a.name) o.name = b.name;
  }
  if (!item) return;
  item.icon = to;
  if (item.name === a.name) item.name = b.name;
  if (item.description === a.description) item.description = b.description;
}

/** 小東西：選樣子（懷錶、硬幣、卡片、齒輪、電池、寶石）、背包裡的說明 */
function trinketSection(ctx: EditorContext, o: ObjectDef) {
  const item = o.gives ? ctx.project.items.find(i => i.id === o.gives) : undefined;
  const look = trinketLook(o);
  return h('div', {},
    section('小東西',
      field('樣子', seg(TRINKET_OPTIONS, look, v => ctx.edit(() => changeTrinketLook(item, look, v, o), { rebuildInspector: true }))),
      item && field('說明', text(item.description, v => ctx.edit(() => { item.description = v; }, { merge: `desc-${o.id}` }),
        { placeholder: TRINKETS[look].description }), '玩家把滑鼠移到背包裡的東西上時看得到'),
      h('small', { className: 'help' }, look === 'card'
        ? '用法和鑰匙一樣：箱子或門的「使用鑰匙」可以選它。卡片用了不會消失，一張門禁卡可以刷開好幾道門。換樣子時，名稱和說明如果還沒自己改過，會跟著換成新樣子的。'
        : '用法和鑰匙一樣：箱子或門的「使用鑰匙」可以選它（用一次就會消失），也可以在背包和別的道具組合。換樣子時，名稱和說明如果還沒自己改過，會跟著換成新樣子的。')),
    o.gives && comboSection(ctx, o.gives, true));
}

/** 這個道具用在哪些組合：一行一個「A ＋ B ＝ C」，加上打開「道具組合」視窗的按鈕 */
function comboSection(ctx: EditorContext, itemId: string, always: boolean) {
  const p = ctx.project;
  const name = (id: string) => p.items.find(i => i.id === id)?.name || '（已刪除）';
  const combos = (p.combos ?? []).filter(c => c.a === itemId || c.b === itemId || c.result === itemId);
  if (!combos.length && !always) return null;
  return section('道具組合',
    combos.length
      ? h('ul', { className: 'ed-combo-list' }, ...combos.map(c => h('li', {}, `${name(c.a)} ＋ ${name(c.b)} ＝ ${name(c.result)}`)))
      : h('small', { className: 'help' }, '還沒有和別的道具組合。'),
    h('button', { className: 'ghost small wide', textContent: '🔗 打開道具組合', onclick: () => ctx.openCombos() }));
}

const DECOR_HELP: Partial<Record<string, string>> = {
  bookshelf: '書背上可以貼線索：選書櫃後按「特寫編輯」，點書背就能貼',
  painting: '按住拖曳可以在牆上移動；之後可以換成自己上傳的照片',
  button: '按住拖曳可以在牆上移動',
  clock: '按住拖曳可以在牆上移動；下面可以設定指針時間',
  plant: '擺飾；按住拖曳移動',
  window: '按住拖曳可以在牆上左右、上下移動，陽光會跟著從窗戶照進來',
  table: '晚上和黃昏檯燈會亮；按住拖曳移動',
  candle: '點著的蠟燭會照亮周圍，停電的房間也會亮；想要只有燭光的房間，把房間設成「停電」再放燭台，也可以讓玩家自己用打火機點。一個房間最多 4 盞燈會照亮周圍（燭台和檯燈一起算），再多的只有火焰、燈罩會亮',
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
const CLUE_SIZES: [string, string][] = [['0.07', '極小'], ['0.1', '小'], ['0.2', '中'], ['0.3', '大'], ['0.45', '特大']];
/** 很小的字（要用放大鏡看）的預設大小：7 公分，從玩家的位置看只有幾個像素高，放大鏡放大 4 倍後看得清楚 */
const TINY_CLUE_SIZE = 0.07;
/** 舊專案的大小不一定剛好是這幾種，顯示最接近的那一個 */
const nearestSize = (size: number) =>
  CLUE_SIZES.reduce((best, [v]) => (Math.abs(Number(v) - size) < Math.abs(Number(best) - size) ? v : best), CLUE_SIZES[2][0]);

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
    field('隱藏', seg<'none' | 'light' | 'tiny'>([['none', '不隱藏'], ['light', '手電筒照到才看得到'], ['tiny', '很小，要用放大鏡看']],
      props.hidden === 'light' || props.hidden === 'tiny' ? props.hidden : 'none', v => ctx.edit(() => {
        const p = { ...o.props };
        if (v === 'none') delete p.hidden; else p.hidden = v;
        // 改成很小的字時，大小自動換成「極小」（原本的大小放大鏡也看得到，只是太大不像小字）
        if (v === 'tiny' && Number(p.size ?? DEFAULT_CLUE_SIZE) > TINY_CLUE_SIZE) p.size = String(TINY_CLUE_SIZE);
        o.props = p;
      }, { rebuildInspector: true })),
      props.hidden === 'tiny'
        ? '平常看只是一小團模糊的痕跡，玩家要拿放大鏡對著看才看得清楚（編輯器裡照樣看得到）。記得在房間裡放一個放大鏡。'
        : '手電筒：像螢光墨水，平常看不到，玩家要拿手電筒照這裡才會浮現（編輯器裡顯示成半透明）。放大鏡：字很小，要拿放大鏡才看得清楚。'),
    h('p', { className: 'ed-badge' }, `📍 ${where}`),
    h('small', { className: 'help' }, '在畫面上按住文字拖曳，可以移到任何表面：牆、地板、窗框、箱子的任何一面。要貼在箱底或箱子裡，先選箱子按「特寫編輯」。'),
  );
}

/** 外觀風格：一排色塊，點一下換顏色 / 材質（存在 props.skin，第一個是原本的樣子） */
function skinSection(ctx: EditorContext, o: ObjectDef) {
  const current = skinOf(o)?.id;
  return section('外觀',
    h('div', { className: 'swatches' }, ...SKINS[o.kind]!.map(s => {
      const dot = h('i');
      dot.style.background = s.swatch;
      return h('button', {
        className: `swatch${s.id === current ? ' on' : ''}`, title: s.name,
        onclick: () => ctx.edit(() => setSkin(o, s.id), { rebuildInspector: true }),
      }, dot, h('span', {}, s.name));
    })));
}

/** 暗格裡可以藏的東西：沒有、鑰匙、手電筒、打火機、零件 */
type Hidden = 'none' | ItemDef['icon'];
const HIDDEN_ITEM: Record<ItemDef['icon'], { name: string; description: string }> = {
  key: { name: '小鑰匙', description: '從暗格裡找到的鑰匙。' },
  flashlight: { name: '手電筒', description: '打開後可以照出隱藏的字。' },
  lighter: { name: '打火機', description: '可以點亮燭台。' },
  part: PART_DEFAULT,
  magnifier: { name: '放大鏡', description: '拿來看很小的字。' },
  ...Object.fromEntries(TRINKET_LOOKS.map(k => [k, { name: TRINKETS[k].name, description: TRINKETS[k].description }])) as Record<TrinketLook, { name: string; description: string }>,
};
const HOTSPOT_SIZES: [string, string][] = [['0.1', '小'], ['0.14', '中'], ['0.2', '大']];

function hotspotSection(ctx: EditorContext, o: ObjectDef, parent: ObjectDef | undefined) {
  const props = o.props ?? {};
  const item = o.gives ? ctx.project.items.find(i => i.id === o.gives) : undefined;
  const hidden: Hidden = item?.icon ?? 'none';
  const setProp = (key: string, v: string) => ctx.edit(() => { o.props = { ...o.props, [key]: v }; }, { rebuildInspector: true });
  // 換藏的東西：舊的道具刪掉（需要它的鎖改成「還沒選」），再建一個新的
  const setHidden = (v: Hidden) => ctx.edit(() => {
    if (o.gives) {
      const old = o.gives;
      const items = ctx.project.items;
      items.splice(items.findIndex(i => i.id === old), 1);
      for (const s of ctx.project.scenes) for (const x of s.objects) if (x.requires === old) x.requires = '';
      // 用到它的道具組合改成「已刪除」，讓使用者自己重新選（不直接刪掉組合）
      delete o.gives;
    }
    if (v === 'none') return;
    const next: ItemDef = { id: newId('item'), ...HIDDEN_ITEM[v], icon: v };
    ctx.project.items.push(next);
    o.gives = next.id;
  }, { rebuildInspector: true });
  const where = parent ? `貼在「${parent.name}」上（會跟著它一起移動）` : (o.normal?.[1] ?? 0) > 0.9 ? '貼在地板上' : '貼在牆上';
  return section('暗格',
    field('看起來', seg(Object.entries(HOTSPOT_LOOKS), props.look ?? 'panel', v => setProp('look', v)),
      props.look === 'hidden' ? '玩家完全看不出來，只有滑鼠移過去時游標會變成手指（編輯器裡顯示成綠色半透明的框）' : undefined),
    field('大小', seg(HOTSPOT_SIZES, HOTSPOT_SIZES.find(([v]) => Number(v) === (Number(props.size) || DEFAULT_HOTSPOT_SIZE))?.[0] ?? '0.14',
      v => setProp('size', v))),
    // 下拉選單（七種排成按鈕太擠）；小東西的六種樣子合成一個選項（預設懷錶），選了再到下面換樣子
    field('裡面藏的東西', choose<Hidden | 'trinket'>([['none', '沒有'], ['key', '🔑 鑰匙'], ['part', '🧩 零件'], ['trinket', '⌚ 小東西（懷錶、硬幣、卡片…）'], ['flashlight', '🔦 手電筒'], ['lighter', '🔥 打火機'], ['magnifier', '🔍 放大鏡']],
      isTrinketLook(hidden) ? 'trinket' : hidden, v => setHidden(v === 'trinket' ? 'watch' : v))),
    item && isTrinketLook(hidden) && field('樣子', seg(TRINKET_OPTIONS, hidden, v => ctx.edit(() => changeTrinketLook(item, hidden, v), { rebuildInspector: true }))),
    item && field('東西的名稱', text(item.name, v => ctx.edit(() => { item.name = v; }, { merge: `hidden-${o.id}` })),
      hidden === 'key' ? '玩家拿到後背包裡顯示的名稱；門或箱子的「需要哪一把鑰匙」可以選它' : hidden === 'part' ? '零件長得都一樣，用名稱分辨（例如「鑰匙齒」「齒輪」）' : '玩家拿到後背包裡顯示的名稱'),
    item && comboSection(ctx, item.id, hidden === 'part'),
    field('打開時顯示', text(o.message ?? '', v => ctx.edit(() => { o.message = v || undefined; }, { merge: `msg-${o.id}` }),
      { placeholder: item ? `（沒寫就只顯示「獲得：${item.name}」）` : '例如：裡面刻著 0315' })),
    h('p', { className: 'ed-badge' }, `📍 ${where}`),
    h('small', { className: 'help' }, '在畫面上按住暗格拖曳，可以移到任何表面。要貼在箱底或箱子背面，先選箱子按「特寫編輯」，再按「＋ 貼暗格」。'),
  );
}

/** 每種鎖剛切換過去時的預設值 */
const NEW_LOCK: Record<LockType, () => LockDef> = {
  number: () => ({ type: 'number', digits: 4, answer: '1234', wrongMessage: '密碼不對…' }),
  date: () => ({ type: 'date', format: 'md', answer: '0315', wrongMessage: '日期不對…' }),
  letters: () => ({ type: 'letters', length: 4, answer: 'LOVE', wrongMessage: '字母不對…' }),
  text: () => ({ type: 'text', answer: '生日快樂', wrongMessage: '答案不對…' }),
  colors: () => ({ type: 'colors', length: 4, answer: 'RGBY', wrongMessage: '顏色不對…' }),
  symbols: () => ({ type: 'symbols', length: 3, answer: '★♥▲', wrongMessage: '符號不對…' }),
  directions: () => ({ type: 'directions', length: 4, answer: 'UDLR', wrongMessage: '方向不對…' }),
  pattern: () => ({ type: 'pattern', answer: '14789', wrongMessage: '圖案不對…' }),
  dial: () => ({ type: 'dial', ticks: 40, count: 3, answer: '30-12-5', wrongMessage: '轉盤沒有反應…' }),
  clock: () => ({ type: 'clock', answer: '7:45', wrongMessage: '時間不對…' }),
  sequence: () => ({ type: 'sequence', length: 0, answer: '' }),
};

/** 按鈕順序：從專案裡的按鈕選，依序加進去（同一個按鈕可以按好幾次） */
function sequenceInput(ctx: EditorContext, lock: LockDef & { type: 'sequence' }, save: (fn: () => void) => void, refresh: () => void) {
  const wrap = h('div', {});
  const buttons = ctx.project.scenes.flatMap(s => s.objects.filter(o => o.kind === 'button').map(o => ({ o, scene: s })));
  const render = () => {
    const ids = lock.answer.split(',').filter(Boolean);
    const set = (next: string[]) => { save(() => { lock.answer = next.join(','); lock.length = next.length; }); refresh(); render(); };
    const nameOf = (id: string) => buttons.find(b => b.o.id === id)?.o.name ?? '（已刪除的按鈕）';
    const dot = (id: string) => {
      const c = BUTTON_COLORS[buttons.find(b => b.o.id === id)?.o.props?.color ?? ''];
      const i = h('i', { className: 'ed-seq-dot' });
      if (c) i.style.background = `#${c.hex.toString(16).padStart(6, '0')}`;
      return i;
    };
    wrap.replaceChildren(
      h('div', { className: 'ed-seq' }, ...(ids.length
        ? ids.flatMap((id, k) => [k ? h('span', { className: 'ed-seq-arrow' }, '→') : null, h('span', { className: 'ed-seq-chip' }, dot(id), nameOf(id))].filter(Boolean) as HTMLElement[])
        : [h('span', { className: 'help' }, '（還沒有設定）')])),
      buttons.length
        ? h('div', { className: 'ed-row ed-seq-add' },
          ...buttons.map(({ o, scene }) => h('button', {
            className: 'ghost small', title: `加入「${o.name}」（${scene.name}）`,
            onclick: () => { if (ids.length < 12) set([...ids, o.id]); },
          }, dot(o.id), `＋ ${o.name}`)),
          h('button', { className: 'ghost small', textContent: '⌫', title: '退一步', onclick: () => set(ids.slice(0, -1)) }),
          h('button', { className: 'ghost small', textContent: '清除', onclick: () => set([]) }))
        : h('p', { className: 'help warn' }, '專案裡還沒有按鈕，先從左邊物件庫加入「按鈕」掛在牆上'));
  };
  render();
  return wrap;
}

/** 按鈕：顏色、上面寫的字 */
function buttonSection(ctx: EditorContext, o: ObjectDef) {
  const props = o.props ?? {};
  return section('按鈕',
    field('顏色', seg(Object.entries(BUTTON_COLORS).map(([k, c]) => [k, c.name] as [string, string]), props.color ?? 'red', v => ctx.edit(() => {
      // 名稱還是預設的（例如「紅色按鈕」）就跟著改顏色
      if (o.name === buttonName(props.color ?? 'red')) o.name = buttonName(v);
      o.props = { ...o.props, color: v };
    }, { rebuildInspector: true }))),
    field('上面寫的字', text(props.label ?? '', v => ctx.edit(() => {
      const p = { ...o.props };
      if (v) p.label = v; else delete p.label;
      o.props = p;
    }, { merge: `btn-label-${o.id}`, deferStage: true }), { maxLength: 4, placeholder: '例如 1、A、★' }), '可以不寫；寫數字或符號可以當線索的一部分'),
    h('small', { className: 'help' }, '玩家點一下就會按下去。要讓門或箱子「照順序按按鈕才打開」：選那扇門或箱子，在「怎麼打開」選「照順序按按鈕」。'),
  );
}

/** 手勢密碼：依序點九宮格的點（跨過的中間點會自動補上），每個點上顯示第幾個 */
function patternInput(lock: LockDef & { type: 'pattern' }, save: (fn: () => void) => void, refresh: () => void) {
  const wrap = h('div', {});
  const render = () => {
    const seq = [...lock.answer].map(Number);
    const set = (next: number[]) => { save(() => { lock.answer = next.join(''); }); refresh(); render(); };
    wrap.replaceChildren(
      h('div', { className: 'ed-pattern' }, ...Array.from({ length: 9 }, (_, i) => {
        const order = seq.indexOf(i + 1);
        return h('button', {
          className: `ed-pattern-dot${order >= 0 ? ' on' : ''}`, textContent: order >= 0 ? String(order + 1) : '',
          title: `第 ${i + 1} 個點`, onclick: () => set(extendPattern(seq, i + 1)),
        });
      })),
      h('div', { className: 'ed-row' },
        h('button', { className: 'ghost small', textContent: '⌫ 退一步', onclick: () => set(seq.slice(0, -1)) }),
        h('button', { className: 'ghost small', textContent: '清除重畫', onclick: () => set([]) })));
  };
  render();
  return wrap;
}

/** 時鐘鎖的答案：幾點（1 ~ 12）、幾分（0 ~ 59，1 分鐘一格） */
function clockInput(lock: LockDef & { type: 'clock' }, save: (fn: () => void) => void, refresh: () => void) {
  const [h0, m0] = normalizeAnswer(lock, lock.answer).split(':');
  const hour = h('select', { className: 'ed-clock-h' }, ...Array.from({ length: 12 }, (_, i) => h('option', { value: String(i + 1), textContent: `${i + 1} 點` })));
  const minute = h('select', { className: 'ed-clock-m' }, ...Array.from({ length: 60 }, (_, i) => h('option', { value: String(i).padStart(2, '0'), textContent: `${String(i).padStart(2, '0')} 分` })));
  hour.value = /^\d+$/.test(h0 ?? '') ? String(Number(h0)) : '7';
  minute.value = String(Math.round(Number(m0 ?? 0)) % 60).padStart(2, '0');
  const onChange = () => { save(() => { lock.answer = `${hour.value}:${minute.value}`; }); refresh(); };
  hour.onchange = onChange;
  minute.onchange = onChange;
  return h('div', { className: 'ed-row ed-clock' }, hour, minute);
}

/** 刻度密碼：每個數字一格 */
function dialInput(lock: LockDef & { type: 'dial' }, save: (fn: () => void) => void, refresh: () => void) {
  const parts = normalizeAnswer(lock, lock.answer).split('-').filter(Boolean);
  const inputs = Array.from({ length: lock.count }, (_, i) => {
    const el = h('input', { type: 'text', inputMode: 'numeric', value: parts[i] ?? '0', maxLength: 2, className: 'ed-dial-num' });
    el.oninput = () => {
      el.value = el.value.replace(/[^0-9]/g, '');
      save(() => { lock.answer = inputs.map(x => x.value || '0').join('-'); });
      refresh();
    };
    return el;
  });
  return h('div', { className: 'ed-row ed-dial' }, ...inputs.flatMap((el, i) => (i ? [h('span', {}, '→'), el] : [el])));
}

/**
 * 顏色 / 符號密碼的答案：上面一排是每一格目前的答案（點一格選取），
 * 下面是可以用的顏色 / 符號，點一下就填進選取的那一格並跳到下一格。
 */
function faceSlots(lock: LockDef & { length: number }, faces: { value: string; label: string; hex?: string }[], save: (fn: () => void) => void, refresh: () => void) {
  let cur = 0;
  const wrap = h('div', { className: 'ed-faces' });
  const paint = (el: HTMLElement, value: string) => {
    const f = faces.find(x => x.value === value);
    el.textContent = f?.hex ? '' : (f?.label ?? '?');
    el.style.background = f?.hex ?? '';
    el.title = f ? (f.hex ? f.label : f.value) : '';
  };
  const render = () => {
    const chars = [...lock.answer];
    const slots = h('div', { className: 'ed-face-slots' }, ...Array.from({ length: lock.length }, (_, i) => {
      const b = h('button', { className: `ed-face${i === cur ? ' on' : ''}`, onclick: () => { cur = i; render(); } });
      paint(b, chars[i] ?? '');
      return b;
    }));
    const palette = h('div', { className: 'ed-face-palette' }, ...faces.map(f => {
      const b = h('button', {
        className: 'ed-face small',
        onclick: () => {
          const next = [...lock.answer];
          while (next.length < lock.length) next.push(faces[0].value);
          next[cur] = f.value;
          save(() => { lock.answer = next.join(''); });
          cur = (cur + 1) % lock.length;
          refresh();
          render();
        },
      });
      paint(b, f.value);
      return b;
    }));
    wrap.replaceChildren(slots, palette);
  };
  render();
  return wrap;
}

/** 方向密碼：按箭頭依序加上去，⌫ 退一格 */
function directionInput(lock: LockDef & { type: 'directions' }, save: (fn: () => void) => void, refresh: () => void) {
  const shown = h('div', { className: 'ed-dir-seq' });
  const render = () => { shown.textContent = formatAnswer(lock) || '（還沒有設定）'; };
  const set = (answer: string) => {
    save(() => { lock.answer = answer; lock.length = answer.length; });
    render();
    refresh();
  };
  render();
  return h('div', {},
    shown,
    h('div', { className: 'ed-row ed-dir-pad' },
      ...Object.entries(DIRECTIONS).map(([code, arrow]) => h('button', {
        className: 'ghost small', textContent: arrow,
        onclick: () => { if (lock.answer.length < 10) set(lock.answer + code); },
      })),
      h('button', { className: 'ghost small', textContent: '⌫', title: '退一格', onclick: () => set(lock.answer.slice(0, -1)) }),
      h('button', { className: 'ghost small', textContent: '清除', onclick: () => set('') })));
}

function lockSection(ctx: EditorContext, o: ObjectDef) {
  const mode = lockModeOf(o);
  const keys = ctx.project.items;
  const setMode = (m: LockMode) => ctx.edit(() => {
    delete o.initialState;
    if (m === 'key') {
      delete o.lock;
      o.requires = keys[0]?.id ?? '';
    } else if (m === 'none') {
      delete o.lock;
      delete o.requires;
    } else if (m === 'rule') {
      delete o.lock;
      delete o.requires;
      o.initialState = 'locked';
    } else {
      o.lock = NEW_LOCK[m]();
      delete o.requires;
    }
  }, { rebuildInspector: true });

  const options: [LockMode, string][] = [
    ['none', '不上鎖'],
    // 時鐘不是鎖：掛鐘、座鐘自己設定「玩家可以轉」（舊專案用過的照樣顯示）
    ...(Object.keys(LOCK_LABEL) as LockType[]).filter(t => t !== 'clock' || mode === 'clock')
      .map(t => [t, t === 'sequence' ? '照順序按按鈕' : t === 'clock' ? '把時鐘轉到正確時間' : `輸入${LOCK_LABEL[t]}`] as [LockMode, string]),
    ['key', '使用鑰匙'],
    ['rule', '由進階規則打開'],
  ];
  const ruleCount = ctx.project.rules.filter(r => r.then.some(a => a.action === 'object.setState' && a.target === o.id)).length;
  const clock = ctx.project.scenes.flatMap(s => s.objects).find(x => x.opens === o.id && x.lock);
  return section('上鎖',
    field('怎麼打開', choose<LockMode>(options, mode, setMode)),
    o.lock && lockFields(ctx, o, o.lock),
    mode === 'key' && field('需要哪一把鑰匙',
      keys.length
        ? choose<string>([['', '（請選擇）'], ...keys.map(k => [k.id, k.name] as [string, string])], o.requires ?? '',
          v => ctx.edit(() => { o.requires = v; }))
        : h('p', { className: 'help warn' }, '專案裡還沒有鑰匙，先從左邊物件庫加一把鑰匙'),
      '玩家要先在背包選取這把鑰匙，再點這個物件'),
    mode === 'rule' && h('div', {},
      h('small', { className: 'help' }, clock
        ? `玩家把「${clock.name}」轉到正確時間時打開（在時鐘的設定裡改）。`
        : ruleCount
        ? `有 ${ruleCount} 條進階規則會改變它。`
        : '一開始鎖著，達成你在「進階規則」設定的條件才會打開（例如兩個燭台都點亮）。'),
      h('button', { className: 'ghost small wide', textContent: '⚙ 打開進階規則', onclick: () => ctx.openRules() })),
    mode !== 'none' && mode !== 'rule' && field('打開時顯示', text(o.openMessage ?? '', v => ctx.edit(() => { o.openMessage = v || undefined; }, { merge: `open-${o.id}` }))),
  );
}

function lockFields(ctx: EditorContext, o: ObjectDef, lock: LockDef) {
  const save = (fn: () => void, merge = `answer-${o.id}`) => ctx.edit(fn, { merge });
  const problem = h('small', { className: 'help warn' }, answerProblem(lock) ?? '');
  const refresh = () => { problem.textContent = answerProblem(lock) ?? ''; };
  let answerField: HTMLElement;

  switch (lock.type) {
    case 'number': {
      const input = text(lock.answer, () => {}, { inputMode: 'numeric', maxLength: lock.digits, className: 'ed-code' });
      input.oninput = () => {
        input.value = input.value.replace(/\D/g, '').slice(0, lock.digits);
        save(() => { lock.answer = input.value; });
        refresh();
      };
      answerField = h('div', {},
        field('密碼位數', choose<string>(['3', '4', '5', '6'].map(d => [d, `${d} 位`] as [string, string]), String(lock.digits), v => ctx.edit(() => {
          lock.digits = Number(v);
          lock.answer = lock.answer.slice(0, lock.digits).padEnd(lock.digits, '0');
        }, { rebuildInspector: true }))),
        field('正確密碼', input));
      break;
    }
    case 'letters': {
      const input = text(lock.answer, () => {}, { maxLength: lock.length, className: 'ed-code' });
      input.oninput = () => {
        input.value = input.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, lock.length);
        save(() => { lock.answer = input.value; });
        refresh();
      };
      answerField = h('div', {},
        field('字母數', choose<string>(['2', '3', '4', '5', '6', '7', '8'].map(d => [d, `${d} 個`] as [string, string]), String(lock.length), v => ctx.edit(() => {
          lock.length = Number(v);
          lock.answer = lock.answer.slice(0, lock.length).padEnd(lock.length, 'A');
        }, { rebuildInspector: true }))),
        field('正確答案', input, '只能用英文字母 A~Z，例如 LOVE、OPEN'));
      break;
    }
    case 'date': {
      const ymd = lock.format === 'ymd';
      let picker: HTMLElement;
      if (ymd) {
        const input = h('input', { type: 'date', value: formatAnswer(lock), className: 'ed-date' });
        input.onchange = () => { save(() => { lock.answer = input.value.replace(/-/g, ''); }); refresh(); };
        picker = input;
      } else {
        const m = lock.answer.slice(0, 2), d = lock.answer.slice(2, 4);
        const pad = (n: number) => String(n).padStart(2, '0');
        const month = choose<string>(Array.from({ length: 12 }, (_, i) => [pad(i + 1), `${i + 1} 月`] as [string, string]), m, v => {
          save(() => { lock.answer = v + lock.answer.slice(2, 4); });
          refresh();
        });
        const day = choose<string>(Array.from({ length: 31 }, (_, i) => [pad(i + 1), `${i + 1} 日`] as [string, string]), d, v => {
          save(() => { lock.answer = lock.answer.slice(0, 2) + v; });
          refresh();
        });
        picker = h('div', { className: 'ed-row' }, month, day);
      }
      answerField = h('div', {},
        field('格式', seg<'md' | 'ymd'>([['md', '月 / 日'], ['ymd', '年 / 月 / 日']], lock.format, v => ctx.edit(() => {
          lock.format = v;
          lock.answer = v === 'ymd' ? `2000${lock.answer.slice(-4)}` : lock.answer.slice(-4);
        }, { rebuildInspector: true }))),
        field('正確日期', picker, ymd ? '例如生日、紀念日（年月日都要對）' : '例如生日（只要月和日，4 位數）'));
      break;
    }
    case 'colors':
    case 'symbols': {
      const isColor = lock.type === 'colors';
      const faces = isColor
        ? COLORS.map(c => ({ value: c.code, label: c.name, hex: c.hex }))
        : SYMBOLS.map(s => ({ value: s, label: s }));
      answerField = h('div', {},
        field('格數', choose<string>(['2', '3', '4', '5', '6'].map(d => [d, `${d} 格`] as [string, string]), String(lock.length), v => ctx.edit(() => {
          lock.length = Number(v);
          const chars = [...lock.answer].slice(0, lock.length);
          while (chars.length < lock.length) chars.push(faces[0].value);
          lock.answer = chars.join('');
        }, { rebuildInspector: true }))),
        field('正確答案', faceSlots(lock, faces, fn => save(fn), refresh),
          isColor ? '先點上面的一格，再點下面的顏色。可以搭配同色的線索，例如四本不同顏色的書。' : '先點上面的一格，再點下面的符號。可以把符號畫在牆上或箱子上當線索。'));
      break;
    }
    case 'sequence': {
      answerField = field('要依序按哪些按鈕', sequenceInput(ctx, lock, fn => save(fn), refresh), '點下面的按鈕依序加進去，同一個按鈕可以按好幾次。玩家按錯順序會聽到錯誤音效，要重新按。');
      break;
    }
    case 'pattern': {
      answerField = field('正確答案（依序點）', patternInput(lock, fn => save(fn), refresh), '至少 4 個點，每個點只能用一次。像手機解鎖一樣，跨過中間的點會自動連上。');
      break;
    }
    case 'dial': {
      answerField = h('div', {},
        field('轉盤刻度', seg<string>([['40', '0 ~ 39'], ['100', '0 ~ 99']], String(lock.ticks), v => ctx.edit(() => { lock.ticks = Number(v); }, { rebuildInspector: true }))),
        field('要轉幾個數字', choose<string>(['2', '3', '4', '5'].map(d => [d, `${d} 個`] as [string, string]), String(lock.count), v => ctx.edit(() => {
          lock.count = Number(v);
          const p = normalizeAnswer(lock, lock.answer).split('-').filter(Boolean).slice(0, lock.count);
          while (p.length < lock.count) p.push('0');
          lock.answer = p.join('-');
        }, { rebuildInspector: true }))),
        field('正確答案（依序）', dialInput(lock, fn => save(fn), refresh), '和真的保險箱一樣：玩家轉到第一個數字後倒轉方向，數字就會記下來，再轉到下一個……最後一個數字對準後按確定。'));
      break;
    }
    case 'clock': {
      answerField = field('正確時間', clockInput(lock, fn => save(fn), refresh),
        '玩家要把時鐘的指針轉到這個時間（一次轉 1 分鐘）。可以在房間裡放一個指著同樣時間的掛鐘或座鐘當線索。');
      break;
    }
    case 'directions': {
      answerField = field('正確答案（依序按）', directionInput(lock, fn => save(fn), refresh), '3~10 下。玩家會看到要按幾下，可以用畫面上的按鈕或鍵盤方向鍵輸入。');
      break;
    }
    case 'text': {
      answerField = h('div', {},
        field('正確答案', text(lock.answer, v => { save(() => { lock.answer = v; }); refresh(); }), '可以是中文或英文；比對時不分大小寫、全形半形和空格'),
        field('輸入框的提示字', text(lock.placeholder ?? '', v => save(() => { lock.placeholder = v || undefined; }, `ph-${o.id}`), { placeholder: '輸入答案' })));
      break;
    }
  }
  return h('div', {},
    answerField,
    problem,
    // 按鈕順序鎖按錯不用重來，沒有「答錯」的時候
    lock.type !== 'sequence' && field('答錯時顯示', text(lock.wrongMessage ?? '', v => save(() => { lock.wrongMessage = v || undefined; }, `wrong-${o.id}`))),
  );
}

/** 畫框：換成自己的照片（會裁成畫框的比例） */
function paintingSection(ctx: EditorContext, o: ObjectDef) {
  const has = !!o.props?.image;
  return section('畫',
    h('div', { className: 'ed-row' },
      h('button', {
        className: 'ghost small', textContent: has ? '🖼 換一張照片' : '🖼 放自己的照片',
        onclick: async () => {
          const url = await pickImage(720, 560);
          if (url) ctx.edit(() => { o.props = { ...o.props, image: url }; }, { rebuildInspector: true });
        },
      }),
      has && h('button', { className: 'ghost small', textContent: '改回預設的畫', onclick: () => ctx.edit(() => { const p = { ...o.props }; delete p.image; o.props = p; }, { rebuildInspector: true }) })),
    h('small', { className: 'help' }, '照片會自動縮小並從中間裁成畫框的比例（9:7）。可以放合照、藏著線索的圖片。'),
  );
}

/** 燭台的火：一開始就點著、不點（擺飾）、玩家要用打火機點 */
type CandleMode = 'lit' | 'off' | 'player';

function candleSection(ctx: EditorContext, o: ObjectDef) {
  const mode: CandleMode = o.requires != null ? 'player' : o.props?.lit === '0' ? 'off' : 'lit';
  const lighters = ctx.project.items.filter(i => i.icon === 'lighter');
  const setMode = (m: CandleMode) => ctx.edit(() => {
    const p = { ...o.props };
    if (m === 'lit') delete p.lit; else p.lit = '0';
    o.props = p;
    if (m === 'player') o.requires = ANY_LIGHTER;
    else { delete o.requires; delete o.openMessage; }
  }, { rebuildInspector: true });
  const help: Record<CandleMode, string> = {
    lit: '一開始就點著，停電的房間也會亮',
    off: '沒點火，只是擺飾，不會發光',
    player: '一開始沒點火；玩家在背包選取打火機，再點燭台，蠟燭就會點著、照亮周圍。停電的房間很適合這樣做',
  };
  return section('燭台',
    field('蠟燭', seg<string>([['1', '1 支'], ['3', '3 支']], o.props?.arms === '1' ? '1' : '3',
      v => ctx.edit(() => { o.props = { ...o.props, arms: v }; }, { rebuildInspector: true }))),
    field('火', seg<CandleMode>([['lit', '點著'], ['off', '不點'], ['player', '玩家點火']], mode, setMode), help[mode]),
    mode === 'player' && field('用哪個打火機',
      lighters.length
        ? choose<string>([[ANY_LIGHTER, '任何打火機都可以'], ['', '（請選擇）'], ...lighters.map(k => [k.id, `只有「${k.name}」`] as [string, string])], o.requires ?? '',
          v => ctx.edit(() => { o.requires = v; }))
        : h('p', { className: 'help warn' }, '專案裡還沒有打火機，先從左邊物件庫的「道具」加一個打火機'),
      '選「任何打火機都可以」的話，玩家撿到哪一個打火機都能點；也可以指定只有某一個打火機點得著'),
    mode === 'player' && field('點著時顯示', text(o.openMessage ?? '', v => ctx.edit(() => { o.openMessage = v || undefined; }, { merge: `open-${o.id}` }),
      { placeholder: '蠟燭點著了。' })));
}

/**
 * 掛鐘、座鐘：指針時間（線索）；也可以設成「玩家可以轉」：轉到正確時間就打開選的東西（opens），
 * 選的東西一開始鎖著（initialState = locked），直到時鐘轉對。
 */
function clockSection(ctx: EditorContext, o: ObjectDef) {
  const turnable = o.lock?.type === 'clock';
  const input = h('input', { type: 'time', value: o.props?.time ?? '10:10', className: 'ed-date' });
  input.onchange = () => ctx.edit(() => { o.props = { ...o.props, time: input.value || '10:10' }; });
  const objects = ctx.project.scenes.flatMap(s => s.objects);
  const target = o.opens ? objects.find(x => x.id === o.opens) : undefined;
  const openables = ctx.scene.objects.filter(x => x.id !== o.id && (isContainer(x.kind) || x.kind === 'door' || x.kind === 'stairs'));
  /** 換要打開的東西：原本的那個如果是因為時鐘才鎖著，解開；新的那個沒有其他鎖的話，一開始鎖著 */
  const release = () => { if (target && isRuleLocked(target)) delete target.initialState; };
  const setTarget = (id: string) => ctx.edit(() => {
    release();
    o.opens = id || undefined;
    const t = id ? objects.find(x => x.id === id) : undefined;
    if (t && !t.lock && t.requires == null) t.initialState = 'locked';
  }, { rebuildInspector: true });
  return section(KIND_LABEL[o.kind],
    field(turnable ? '一開始指著' : '指針時間', input, turnable ? '玩家點時鐘就可以轉指針，從這個時間開始' : '例如 7:45，玩家可以把它當成密碼 0745'),
    check('玩家可以轉這個時鐘：轉到正確時間就打開東西', turnable, on => ctx.edit(() => {
      if (on) o.lock = { type: 'clock', answer: '7:45' };
      else { release(); delete o.lock; delete o.opens; delete o.openMessage; }
    }, { rebuildInspector: true })),
    turnable && field('正確時間', clockInput(o.lock as LockDef & { type: 'clock' }, fn => ctx.edit(fn, { merge: `clock-${o.id}` }), () => {}), '玩家一次轉 1 分鐘；可以在房間裡放一個指著這個時間的時鐘當線索'),
    turnable && field('轉到時打開', openables.length || target
      ? choose<string>([['', '（請選擇）'], ...openables.map(x => [x.id, x.name] as [string, string])], o.opens ?? '', setTarget)
      : h('p', { className: 'help warn' }, '這個房間還沒有箱子、櫃子或門'),
      '選的東西會一直鎖著，直到玩家把時鐘轉到正確時間'),
    turnable && field('打開時顯示', text(o.openMessage ?? '', v => ctx.edit(() => { o.openMessage = v || undefined; }, { merge: `open-${o.id}` }),
      { placeholder: `「${target?.name ?? '木箱'}」打開了！` })),
  );
}

/** 容器（木箱、保險箱、櫃子）裡的東西與貼在上面的線索 */
function chestSection(ctx: EditorContext, o: ObjectDef) {
  const children = ctx.scene.objects.filter(x => x.parent === o.id);
  const chip = (c: ObjectDef) => h('button', { className: 'chip-btn with-icon', onclick: () => ctx.select(c.id) },
    kindIcon(c.kind, 'kind-icon small'), `${c.name}${c.onTop ? '（放在上面）' : ''}`);
  return section(KIND_LABEL[o.kind],
    field('裡面的東西', h('div', { className: 'ed-contents' },
      ...children.filter(c => !isSurfaceKind(c.kind)).map(chip),
      // 托盤還有空位才顯示（用一把假想的鑰匙試放看看）
      findTraySpot(ctx.scene, { id: '', kind: 'key', name: '', position: [0, 0, 0] }, o.id)
        ? h('button', { className: 'ghost small', textContent: '＋ 放一把鑰匙進去', onclick: () => ctx.addKeyInto(o.id) })
        : h('small', { className: 'help warn' }, '已經放滿了')),
    '選取裡面的鑰匙後，可以在畫面上拖曳換位置'),
    field('上面的線索、暗格', h('div', { className: 'ed-contents' },
      ...children.filter(c => isSurfaceKind(c.kind)).map(chip),
      h('button', { className: 'ghost small', textContent: '＋ 貼線索', onclick: () => ctx.startPlacing(o.id) }),
      h('button', { className: 'ghost small', textContent: '＋ 貼暗格', onclick: () => ctx.startPlacing(o.id, 'hotspot') })),
    o.kind === 'chest' ? '會打開箱子的特寫，點箱子的任何地方（箱底、側面、箱蓋內側…）就能貼上'
      : o.kind === 'desk' ? '會打開特寫，桌面、抽屜面板、抽屜裡面、桌底都能貼（貼在抽屜上的會跟著抽屜拉出來）'
        : LIDDED.has(o.kind) ? '會打開特寫，點箱子的任何地方就能貼上（貼在蓋子上的會跟著蓋子動）。沒上鎖時一開始是關著的，玩家點一下就打開'
        : '會打開特寫，點任何一面（包括門的內側）就能貼上'),
  );
}

function placeSection(ctx: EditorContext, o: ObjectDef, parent: ObjectDef | undefined) {
  // 只列出真的放得進去（有空位）的箱子、放得上去的家具；書桌、櫃子、保險箱裡面和上面都可以
  const onTop = !!parent && onTopOf(o, parent.kind);
  const slots: [string, string][] = [];
  for (const x of ctx.scene.objects) {
    if (x.id === o.id) continue;
    const here = x.id === o.parent;
    if (canContain(x.kind, o.kind) && ((here && !onTop) || findTraySpot(ctx.scene, o, x.id, false))) slots.push([x.id, `${x.name}裡面`]);
    if (canHoldOnTop(x.kind, o.kind) && ((here && onTop) || findTraySpot(ctx.scene, o, x.id, true))) slots.push([x.id + ON_TOP, `${x.name}上面`]);
  }
  const onWall = o.kind === 'note' && isOnWall(o);
  const help = parent && isLocked(parent) && !onTop
    ? `「${parent.name}」打開後才拿得到`
    : onWall ? '在畫面上按住紙條，可以沿著牆左右、上下移動'
      : isPickup(o) ? '玩家點一下就會放進背包' : '也可以在左邊清單把它拖進箱子裡';
  const options: [string, string][] = [['', '地上'], ...(o.kind === 'note' ? [[WALL, '牆上'] as [string, string]] : []),
    ...slots];
  return section('位置',
    field('放在哪裡', choose<string>(options, parent ? parent.id + (onTop ? ON_TOP : '') : onWall ? WALL : '',
      v => ctx.edit(() => placeAt(ctx.scene, o, v), { rebuildInspector: true })),
    help),
  );
}

const isLocked = (o: ObjectDef) => !!o.lock || o.requires != null || o.initialState === 'locked';

/** 「放在哪裡」選單裡代表「牆上」的值；「上面」是家具的 id 後面加 ON_TOP */
const WALL = '__wall';
const ON_TOP = '@top';

/** 依選單的選擇移動物件：地上、牆上（只有手寫紙條）、或某個箱子裡 */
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
  } else if (where.endsWith(ON_TOP)) {
    moveInto(scene, o, where.slice(0, -ON_TOP.length), true);
  } else {
    moveInto(scene, o, where || undefined, false);
  }
}

/** 把物件放進箱子（托盤上找空位）、放到家具上面（top），或拿出來放在箱子旁邊的地上；top 沒寫：能裝東西的放裡面、桌子放上面 */
export function moveInto(scene: SceneDef, item: ObjectDef, containerId: string | undefined, top?: boolean) {
  const from = item.parent ? scene.objects.find(x => x.id === item.parent) : undefined;
  if (containerId) {
    const spot = findTraySpot(scene, item, containerId, top);
    if (!spot) return;
    if (item.props?.mount) delete item.props.mount;     // 從牆上拿下來放進箱子
    const kind = scene.objects.find(x => x.id === containerId)?.kind;
    if ((top ?? !isContainer(kind)) && isContainer(kind)) item.onTop = true; else delete item.onTop;
    item.parent = containerId;
    item.rotationY = 0;
    item.position = spot;
  } else if (from) {
    delete item.parent;
    delete item.onTop;
    item.position = freeSpotNear(scene, item, [from.position[0], 0, from.position[2]]);
  }
}

function doorSection(ctx: EditorContext, o: ObjectDef) {
  const others = ctx.project.scenes.filter(s => s.id !== ctx.scene.id);
  const target = o.goto ? ctx.project.scenes.find(s => s.id === o.goto) : undefined;
  const hasReturn = target?.objects.some(x => x.goto === ctx.scene.id);
  return section(KIND_LABEL[o.kind],
    field('通往', others.length
      ? choose<string>([['', '（還沒設定）'], ...others.map(s => [s.id, sceneLabel(ctx.project, s)] as [string, string])], o.goto ?? '',
        v => ctx.edit(() => { o.goto = v || undefined; }, { rebuildInspector: true }))
      : h('p', { className: 'help warn' }, '專案裡只有一個房間，先在左邊「＋ 新增房間」'),
    o.kind === 'stairs' ? '玩家點樓梯就會走到那個房間' : '門打開後，玩家點門就會走到那個房間'),
    target && !hasReturn && h('button', {
      className: 'ghost small', textContent: `＋ 在「${target.name}」放一扇回來的門`, onclick: () => ctx.addReturnDoor(o.id),
    }),
  );
}

function noteSection(ctx: EditorContext, o: ObjectDef) {
  return section('紙條上寫的字',
    field('內容', area(o.message ?? '', v => ctx.edit(() => { o.message = v || undefined; }, { merge: `msg-${o.id}`, deferStage: true }), 4),
      '用手寫字寫在紙上（字多會自動縮小），玩家點紙條可以拿起來看。卡關時的提示請寫在房間設定的「提示」；劇情或通關請用信封'),
  );
}

function letterSection(ctx: EditorContext, o: ObjectDef) {
  return section('信',
    field('內容', area(o.message ?? '', v => ctx.edit(() => { o.message = v || undefined; }, { merge: `msg-${o.id}` }), 4),
      '玩家點信的時候顯示'),
    check('讀完就通關（顯示通關畫面）', !!o.ending, v => ctx.edit(() => { o.ending = v || undefined; })),
  );
}
