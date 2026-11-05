import type { ObjectKind } from '../core/types';
import { CHEST_D, CHEST_H, CHEST_W, TRAY_TOP } from './chest';
import { DRAWER, DRAWER_TRAY, DRAWER_Y0 } from './desk';

/**
 * 可以裝東西的物件（木箱、保險箱、櫃子、書桌的抽屜）：裡面放東西的那一層在哪、開口朝哪裡。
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
  /** 開口中心的 z（top 用；抽屜不在物件正中間）；slide = 打開時往前拉出多少（抽屜） */
  cz?: number;
  slide?: number;
}

export const SAFE = { W: 0.6, H: 0.7, D: 0.55, T: 0.04 };
export const CABINET = { W: 0.8, H: 1.2, D: 0.45, T: 0.03, SHELF: 0.55 };

export const CONTAINERS: Partial<Record<ObjectKind, ContainerSpec>> = {
  chest: { shelfY: TRAY_TOP + 0.01, hx: 0.37, hz: 0.22, opening: 'top', w: CHEST_W, h: CHEST_H, d: CHEST_D, y0: 0 },
  safe: { shelfY: SAFE.T + 0.006, hx: 0.24, hz: 0.19, opening: 'front', w: SAFE.W, h: SAFE.H, d: SAFE.D, y0: SAFE.T },
  desk: {
    shelfY: DRAWER_TRAY + 0.001, hx: DRAWER.W / 2 - DRAWER.T - 0.01, hz: DRAWER.D / 2 - DRAWER.T - 0.01,
    opening: 'top', w: DRAWER.W, h: DRAWER_Y0 + DRAWER.H, d: DRAWER.D, y0: 0, cz: DRAWER.Z, slide: DRAWER.SLIDE,
  },
  cabinet: { shelfY: CABINET.SHELF + 0.016, hx: 0.34, hz: 0.16, opening: 'front', w: CABINET.W, h: CABINET.H, d: CABINET.D, y0: 0.1 },
};

export const isContainer = (kind: ObjectKind | undefined) => !!kind && kind in CONTAINERS;
