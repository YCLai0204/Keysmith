import type { ObjectKind } from '../core/types';
import { CHEST_D, CHEST_H, CHEST_W, TRAY_TOP } from './chest';
import type { ObjectDef } from '../core/types';
import { DESK_D, DESK_H, DESK_W, DRAWER, DRAWER_TRAY, DRAWER_Y0 } from './desk';
import { MODEL_DECOR } from './decor';
import { LIDS, type LiddedKind } from './modelLids';

/**
 * 可以裝東西的物件（木箱、保險箱、櫃子、書桌的抽屜、木條箱、酒桶、復古皮箱、醫藥箱）：裡面放東西的那一層在哪、開口朝哪裡。
 * 編輯器的擺放規則（layout.ts）和點選判定（stage.ts）都用這份資料。
 */
export interface ContainerSpec {
  /** 放東西那一層的高度（物件座標），放進去的東西 y 就是這個值 */
  shelfY: number;
  /** 那一層的半寬、半深 */
  hx: number;
  hz: number;
  /** 開口：top = 從上面打開（箱蓋），front = 從正面打開（門） */
  opening: 'top' | 'front';
  /** 開口的範圍（物件座標）：top 用 y = 高度、x/z 範圍；front 用 z = 深度、x/y 範圍 */
  w: number;
  h: number;
  d: number;
  /** 開口底部的高度（front 用） */
  y0: number;
  /** 開口中心的 x、z（top 用；抽屜不在物件正中間、木條箱和酒桶只露出左半邊）；slide = 打開時往前拉出多少（抽屜） */
  cx?: number;
  cz?: number;
  slide?: number;
  /** 中間不能放東西的範圍（半寬、半深），例如邊桌的檯燈 */
  block?: { hx: number; hz: number };
  /**
   * shelfY 比底板高多少：鑰匙的原點在正中間（下半截 0.8 公分），這些箱子的 shelfY 是照鑰匙訂的；
   * 其他東西的底部就在原點，放進去時要往下這麼多才會貼著底板（layout.ts）
   */
  keyRoom?: number;
}

export const SAFE = { W: 0.6, H: 0.7, D: 0.55, T: 0.04 };
export const CABINET = { W: 0.8, H: 1.2, D: 0.45, T: 0.03, SHELF: 0.55 };

export const CONTAINERS: Partial<Record<ObjectKind, ContainerSpec>> = {
  chest: { shelfY: TRAY_TOP + 0.01, keyRoom: 0.01, hx: 0.37, hz: 0.22, opening: 'top', w: CHEST_W, h: CHEST_H, d: CHEST_D, y0: 0 },
  safe: { shelfY: SAFE.T + 0.006, keyRoom: 0.006, hx: 0.24, hz: 0.19, opening: 'front', w: SAFE.W, h: SAFE.H, d: SAFE.D, y0: SAFE.T },
  desk: {
    shelfY: DRAWER_TRAY + 0.001, hx: DRAWER.W / 2 - DRAWER.T - 0.01, hz: DRAWER.D / 2 - DRAWER.T - 0.01,
    opening: 'top', w: DRAWER.W, h: DRAWER_Y0 + DRAWER.H, d: DRAWER.D, y0: 0, cz: DRAWER.Z, slide: DRAWER.SLIDE,
  },
  cabinet: { shelfY: CABINET.SHELF + 0.016, hx: 0.34, hz: 0.16, opening: 'front', w: CABINET.W, h: CABINET.H, d: CABINET.D, y0: 0.1 },
  // 現成模型的箱子（modelLids.ts）：放進去的東西的位置以托盤中心為原點；
  // 有墊底板的，底板頂面在 tray.y 下面 1 公分；皮箱沒墊，裡襯（高低不平）大約在 tray.y 下面 0.7 公分
  ...Object.fromEntries((Object.keys(LIDS) as LiddedKind[]).map(kind => {
    const { tray, opening, floor } = LIDS[kind];
    return [kind, {
      shelfY: tray.y, hx: tray.hx, hz: tray.hz, opening: 'top', w: opening.w, h: opening.h, d: opening.d, y0: 0, cx: tray.cx, cz: tray.cz,
      keyRoom: floor ? 0.01 : 0.007,
    } satisfies ContainerSpec];
  })),
};

export const isContainer = (kind: ObjectKind | undefined) => !!kind && kind in CONTAINERS;

const COFFEE = MODEL_DECOR.coffeetable.size, NIGHT = MODEL_DECOR.nightstand.size;
/** 木條箱關著時蓋子頂面的高度（量過模型） */
export const CRATE_LID_TOP = 0.337;
const top = (w: number, h: number, d: number, margin: number, block?: ContainerSpec['block']): ContainerSpec =>
  ({ shelfY: h, hx: w / 2 - margin, hz: d / 2 - margin, opening: 'top', w, h, d, y0: 0, ...(block ? { block } : {}) });
/**
 * 桌面：放在上面的東西一直看得到、拿得到（沒有門或蓋子，不能上鎖），格式和容器一樣（shelfY = 桌面高度）。
 * 圓咖啡桌的桌面是圓的，可以放東西的範圍取圓裡面的正方形，再往內留一點邊。
 */
export const TOPS: Partial<Record<ObjectKind, ContainerSpec>> = {
  coffeetable: { shelfY: COFFEE[1], hx: 0.42, hz: 0.42, opening: 'top', w: COFFEE[0], h: COFFEE[1], d: COFFEE[2], y0: 0 },
  nightstand: { shelfY: NIGHT[1], hx: 0.25, hz: 0.18, opening: 'top', w: NIGHT[0], h: NIGHT[1], d: NIGHT[2], y0: 0 },
  // 邊桌 0.7 × 0.5、桌面高 0.72（table.ts）：中間是檯燈的底座（半徑 0.1），花瓶放得下燈的左右、座鐘放得下燈的前面
  table: top(0.7, 0.72, 0.5, 0.005, { hx: 0.105, hz: 0.105 }),
  desk: top(DESK_W, DESK_H, DESK_D, 0.04),
  cabinet: top(CABINET.W, CABINET.H, CABINET.D, 0.03),
  safe: top(SAFE.W, SAFE.H, SAFE.D, 0.03),
  bookshelf: top(1.0, 1.9, 0.32, 0.03),
  // 酒桶的蓋子和桶口一樣高（0.866，見 modelLids.ts；半徑 0.28），放東西的範圍取圓裡面的正方形
  barrel: { shelfY: 0.866, hx: 0.19, hz: 0.19, opening: 'top', w: 0.56, h: 0.866, d: 0.56, y0: 0 },
  // 木條箱的蓋子（0.71 × 0.39）：蓋子頂面 0.337，比模型最高的地方（前面的鎖扣 0.35）低
  crate: top(0.71, CRATE_LID_TOP, 0.39, 0.03),
  // 課桌的桌面（0.7 × 0.53，高 0.88）、茶几的桌面（0.82 × 0.82，高 0.5）
  schooldesk: top(0.7, MODEL_DECOR.schooldesk.size[1], 0.53, 0.03),
  teatable: top(0.82, MODEL_DECOR.teatable.size[1], 0.82, 0.04),
};

/**
 * child 是不是放在 parentKind 的上面：只能放上面的家具（桌子、書櫃…）一定是；
 * 也能裝東西的（書桌、櫃子、保險箱）看 child.onTop
 */
export const onTopOf = (child: Pick<ObjectDef, 'onTop'>, parentKind: ObjectKind | undefined): boolean =>
  !!parentKind && parentKind in TOPS && (!!child.onTop || !(parentKind in CONTAINERS));
/** child 放在 parentKind 的哪一層（裡面的托盤或上面的桌面） */
export const holderFor = (child: Pick<ObjectDef, 'onTop'>, parentKind: ObjectKind | undefined): ContainerSpec | undefined =>
  (parentKind ? (onTopOf(child, parentKind) ? TOPS[parentKind] : CONTAINERS[parentKind]) : undefined);
