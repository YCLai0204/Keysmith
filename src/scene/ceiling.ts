import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { LampKind } from '../core/types';
import { chestWoodMaterial } from '../procedural/materials';

/**
 * 天花板的燈和木樑：每個主題有自己的燈（醫院的平板燈、和室的紙燈籠、咖啡廳的復古燈泡…）。
 * 燈都只是外觀：照亮房間的還是同一盞看不見的燈（ceilLight），所以換燈不會讓畫面變慢。
 * 同一種材質的零件合併成一個形狀，一盞燈只多 2～5 次繪製。
 */

/** 會發光的材質：dayGlow = 白天也亮著多少（日光燈、LED 燈條白天也開著；0 = 白天關著） */
export interface Glow { mat: THREE.MeshStandardMaterial; dayGlow: number }

export interface CeilingLamp {
  ceilLight: THREE.PointLight;
  glows: Glow[];
}

/** 燈光顏色：日光燈偏白、燈泡和燭火偏黃 */
const COOL = 0xeef4ff, WARM = 0xfff1d6, AMBER = 0xffd6a0;
const LIGHT_COLOR: Record<LampKind, number> = {
  round: WARM, pendant: WARM, chandelier: WARM, ring: AMBER, panel: COOL, tubes: COOL,
  lantern: AMBER, bulbs: AMBER, cage: AMBER, strip: COOL, garland: AMBER, fan: WARM,
};

/**
 * 貼著天花板的燈：有木樑時改用短桿吊到木樑底下，不然會被前面的木樑擋住看不到。
 * 列出每根吊桿的位置（左右 x、前後 z）
 */
const FLUSH_STEMS: Partial<Record<LampKind, [number, number][]>> = {
  round: [[0.4, -2.0]],
  panel: [-2.4, 0, 2.4].flatMap(x => [[x - 0.5, -2.1], [x + 0.5, -2.1]] as [number, number][]),
  strip: [-1.9, -2.25].flatMap(z => [[-3.2, z], [0, z], [3.2, z]] as [number, number][]),
};
/** 木樑的高度（吊下來的燈要比木樑底部再低一點） */
const BEAM_H = 0.22, DROP = BEAM_H + 0.03;

/** 天花板高度 h，beams = 有木樑；回傳照亮房間的燈和發光的材質（lighting.ts 依時間調亮度） */
export function buildLamp(scene: THREE.Scene, kind: LampKind, h: number, beams = false): CeilingLamp {
  const ceilLight = new THREE.PointLight(LIGHT_COLOR[kind], 0, 12, 1.5);
  ceilLight.position.set(0.4, h - 0.15, -0.9);
  scene.add(ceilLight);
  const b = new LampBuilder(scene);
  const stems = beams ? FLUSH_STEMS[kind] : undefined;
  BUILDERS[kind](b, stems ? h - DROP : h);
  if (stems) {
    const rod = mat(0x2a2a2a, 0.5, 0.5);
    for (const [x, z] of stems) b.rod(rod, v3(x, h, z), v3(x, h - DROP, z), 0.006, 6);
  }
  b.finish();
  return { ceilLight, glows: b.glows };
}

/** 木樑的位置（前後）：每種燈都裝在兩根木樑之間，不會卡進木樑裡 */
const BEAM_Z = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5];

/** 木樑天花板：橫跨房間的深色木樑 */
export function addBeams(scene: THREE.Scene, w: number, h: number) {
  const wood = chestWoodMaterial(113, { base: [66, 42, 26] });
  const geos = BEAM_Z.map(z => new THREE.BoxGeometry(w, BEAM_H, 0.18).translate(0, h - BEAM_H / 2, z));
  const mesh = new THREE.Mesh(mergeGeometries(geos), wood);
  mesh.receiveShadow = true;
  scene.add(mesh);
  for (const g of geos) g.dispose();
}

/** 收集零件，最後同一種材質合併成一個形狀 */
class LampBuilder {
  readonly glows: Glow[] = [];
  private readonly parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  constructor(private readonly scene: THREE.Scene) {}

  /** 會發光的材質（燈泡、燈罩） */
  glow(color: number, emissive: number, dayGlow = 0, side: THREE.Side = THREE.FrontSide): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 0, roughness: 0.5, side });
    this.glows.push({ mat, dayGlow });
    return mat;
  }

  add(mat: THREE.Material, geo: THREE.BufferGeometry, x: number, y: number, z: number): THREE.BufferGeometry {
    geo.translate(x, y, z);
    const list = this.parts.get(mat) ?? [];
    list.push(geo);
    this.parts.set(mat, list);
    return geo;
  }

  /** 兩點之間的細棒（電線、鐵鍊、燈臂） */
  rod(mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r: number, sides = 6) {
    const len = a.distanceTo(b);
    const geo = new THREE.CylinderGeometry(r, r, len, sides, 1);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
    const mid = a.clone().add(b).multiplyScalar(0.5);
    this.add(mat, geo, mid.x, mid.y, mid.z);
  }

  finish() {
    for (const [mat, list] of this.parts) {
      const mesh = new THREE.Mesh(list.length === 1 ? list[0] : mergeGeometries(list), mat);
      if (list.length > 1) for (const g of list) g.dispose();
      mesh.userData.noPlace = true;      // 線索文字不能貼在燈上
      mesh.userData.ceilingLamp = true;  // 測試用：找得到天花板的燈
      this.scene.add(mesh);
    }
  }
}

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mat = (color: number, metalness = 0, roughness = 0.6, side: THREE.Side = THREE.FrontSide) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness, side });

const BUILDERS: Record<LampKind, (b: LampBuilder, h: number) => void> = {
  /** 圓形吸頂燈（原本的樣子） */
  round(b, h) {
    // 放在天花板看得到的地方（太前面會在畫面外，只剩一團光）
    const rim = mat(0xd8d2c4, 0.3, 0.4);
    b.add(rim, new THREE.CylinderGeometry(0.34, 0.34, 0.025, 40), 0.4, h - 0.0125, -2.0);
    b.add(b.glow(0xf5efe2, 0xfff1d6), new THREE.SphereGeometry(0.3, 40, 10, 0, Math.PI * 2, Math.PI / 2, 0.55).scale(1, 0.32, 1), 0.4, h - 0.02, -2.0);
  },

  /** 現代吊燈：三盞黑色燈罩 */
  pendant(b, h) {
    const black = mat(0x1c1c1e, 0.5, 0.45, THREE.DoubleSide), cord = mat(0x111111), bulb = b.glow(0xfff6e4, 0xfff1d6);
    for (const x of [-1.6, 0, 1.6]) {
      const z = -1.7, y = h - 0.5;
      b.rod(cord, v3(x, h, z), v3(x, y + 0.08, z), 0.005);
      b.add(black, new THREE.CylinderGeometry(0.05, 0.2, 0.18, 32, 1, true), x, y, z);
      b.add(black, new THREE.CylinderGeometry(0.05, 0.05, 0.03, 16), x, y + 0.09, z);
      b.add(bulb, new THREE.SphereGeometry(0.055, 16, 10), x, y - 0.05, z);
    }
  },

  /** 古典吊燈：黃銅燈架、六盞小燈罩 */
  chandelier(b, h) {
    const brass = mat(0xc09a5c, 1, 0.3), shade = b.glow(0xf4e6c8, 0xffd9a0, 0, THREE.DoubleSide);
    const cx = 0, cz = -1.8, y = h - 0.62;
    b.rod(brass, v3(cx, h, cz), v3(cx, y, cz), 0.012);
    b.add(brass, new THREE.SphereGeometry(0.08, 16, 10), cx, y, cz);
    b.add(brass, new THREE.CylinderGeometry(0.02, 0.06, 0.14, 12), cx, y - 0.1, cz);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, x = cx + Math.cos(a) * 0.42, z = cz + Math.sin(a) * 0.42;
      b.rod(brass, v3(cx, y, cz), v3(x, y + 0.02, z), 0.008);
      b.add(brass, new THREE.CylinderGeometry(0.025, 0.018, 0.05, 10), x, y + 0.05, z);
      b.add(shade, new THREE.CylinderGeometry(0.045, 0.075, 0.1, 16, 1, true), x, y + 0.12, z);
    }
  },

  /** 鐵圈蠟燭吊燈（古堡）：三條鐵鍊吊著一圈蠟燭，燭火白天也亮著 */
  ring(b, h) {
    const iron = mat(0x2a2624, 0.7, 0.55), wax = mat(0xeee6d4, 0, 0.7), flame = b.glow(0xffcc80, 0xff9a3a, 1);
    const cx = 0, cz = -1.9, y = h - 0.8, r = 0.55;
    const ring = new THREE.TorusGeometry(r, 0.025, 6, 48).rotateX(Math.PI / 2);
    b.add(iron, ring, cx, y, cz);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.3;
      b.rod(iron, v3(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r), v3(cx, h - 0.2, cz), 0.008, 4);
    }
    b.rod(iron, v3(cx, h - 0.2, cz), v3(cx, h, cz), 0.012, 6);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      b.add(iron, new THREE.CylinderGeometry(0.035, 0.035, 0.015, 10), x, y + 0.02, z);
      b.add(wax, new THREE.CylinderGeometry(0.022, 0.024, 0.13, 10), x, y + 0.09, z);
      b.add(flame, new THREE.ConeGeometry(0.014, 0.05, 8), x, y + 0.18, z);
    }
  },

  /** 平板燈（醫院、辦公室）：嵌在天花板上，白天也開著 */
  panel(b, h) {
    const frame = mat(0xe8e8e6, 0.3, 0.4), light = b.glow(0xf6f8fa, 0xf4f8ff, 0.9);
    for (const z of [-2.1]) for (const x of [-2.4, 0, 2.4]) {
      b.add(frame, new THREE.BoxGeometry(1.24, 0.016, 0.64), x, h - 0.008, z);
      b.add(light, new THREE.BoxGeometry(1.16, 0.012, 0.56), x, h - 0.018, z);
    }
  },

  /** 日光燈管（教室）：吊下來的燈座、兩根燈管，白天也開著 */
  tubes(b, h) {
    const white = mat(0xe6e6e2, 0.2, 0.45), wire = mat(0x333333), tube = b.glow(0xf6f8fa, 0xf4f8ff, 0.9);
    for (const z of [-1.9]) for (const x of [-2.4, 0, 2.4]) {
      const y = h - 0.38;
      for (const dx of [-0.5, 0.5]) b.rod(wire, v3(x + dx, h, z), v3(x + dx, y + 0.02, z), 0.003, 4);
      b.add(white, new THREE.BoxGeometry(1.3, 0.05, 0.2), x, y, z);
      for (const dz of [-0.05, 0.05]) b.add(tube, new THREE.CylinderGeometry(0.015, 0.015, 1.22, 10).rotateZ(Math.PI / 2), x, y - 0.04, z + dz);
    }
  },

  /** 紙燈籠（和室）：方形的木框、紙面透出暖光 */
  lantern(b, h) {
    const wood = mat(0x4a3320, 0, 0.6), paper = b.glow(0xf2e6cc, 0xffd49a), cord = mat(0x2a2018);
    const x = 0, z = -1.7, y = h - 0.62, s = 0.42, hh = 0.36;
    b.rod(cord, v3(x, h, z), v3(x, y + hh / 2, z), 0.006);
    b.add(wood, new THREE.BoxGeometry(0.14, 0.02, 0.14), x, h - 0.01, z);
    b.add(paper, new THREE.BoxGeometry(s - 0.01, hh - 0.02, s - 0.01), x, y, z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(wood, new THREE.BoxGeometry(0.022, hh, 0.022), x + sx * s / 2, y, z + sz * s / 2);
    for (const dy of [-hh / 2, hh / 2]) {
      for (const sz of [-1, 1]) b.add(wood, new THREE.BoxGeometry(s + 0.02, 0.022, 0.022), x, y + dy, z + sz * s / 2);
      for (const sx of [-1, 1]) b.add(wood, new THREE.BoxGeometry(0.022, 0.022, s + 0.02), x + sx * s / 2, y + dy, z);
    }
    // 紙面上的細木格
    for (const dy of [-hh / 6, hh / 6]) {
      for (const sz of [-1, 1]) b.add(wood, new THREE.BoxGeometry(s, 0.008, 0.008), x, y + dy, z + sz * (s / 2 + 0.002));
      for (const sx of [-1, 1]) b.add(wood, new THREE.BoxGeometry(0.008, 0.008, s), x + sx * (s / 2 + 0.002), y + dy, z);
    }
  },

  /** 復古燈泡（咖啡廳）：長短不一的電線吊著一顆顆鎢絲燈泡 */
  bulbs(b, h) {
    const cord = mat(0x151515), brass = mat(0xa88550, 1, 0.35), bulb = b.glow(0xffe2b0, 0xffa040);
    const list: [number, number, number][] = [[-3, -2.2, 0.55], [-2, -1.7, 0.85], [-1, -2.3, 0.6], [0, -1.8, 0.95], [1, -2.3, 0.65], [2, -1.7, 0.8], [3, -2.1, 0.55]];
    for (const [x, z, len] of list) {
      const y = h - len;
      b.rod(cord, v3(x, h, z), v3(x, y, z), 0.004, 4);
      b.add(cord, new THREE.CylinderGeometry(0.025, 0.025, 0.012, 12), x, h - 0.006, z);
      b.add(brass, new THREE.CylinderGeometry(0.018, 0.018, 0.05, 12), x, y - 0.025, z);
      b.add(bulb, new THREE.SphereGeometry(0.042, 16, 10).scale(1, 1.35, 1), x, y - 0.095, z);
    }
  },

  /** 鐵網工作燈（酒窖） */
  cage(b, h) {
    const iron = mat(0x2a2826, 0.7, 0.5), bulb = b.glow(0xffe2b0, 0xffb060);
    const shade = mat(0x3c4a40, 0.4, 0.5, THREE.DoubleSide);
    for (const [x, z] of [[-1.4, -1.9], [1.8, -2.1]]) {
      const y = h - 0.62;
      b.rod(iron, v3(x, h, z), v3(x, y + 0.2, z), 0.006, 4);
      // 搪瓷燈罩 + 燈泡 + 外面一圈鐵網
      b.add(shade, new THREE.CylinderGeometry(0.04, 0.2, 0.1, 24, 1, true), x, y + 0.14, z);
      b.add(iron, new THREE.CylinderGeometry(0.035, 0.045, 0.08, 12), x, y + 0.2, z);
      b.add(bulb, new THREE.SphereGeometry(0.06, 16, 10).scale(1, 1.3, 1), x, y + 0.02, z);
      for (const dy of [0.09, -0.02]) b.add(iron, new THREE.TorusGeometry(0.11, 0.005, 4, 24).rotateX(Math.PI / 2), x, y + dy, z);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        b.rod(iron, v3(x + Math.cos(a) * 0.11, y + 0.09, z + Math.sin(a) * 0.11), v3(x + Math.cos(a) * 0.03, y - 0.1, z + Math.sin(a) * 0.03), 0.004, 4);
      }
    }
  },

  /** LED 燈條（太空站）：天花板上兩條長長的燈，白天也開著 */
  strip(b, h) {
    const housing = mat(0x3a4048, 0.6, 0.4), led = b.glow(0xe8f6ff, 0xd8f0ff, 0.9);
    for (const z of [-1.9, -2.25]) {
      b.add(housing, new THREE.BoxGeometry(7.4, 0.04, 0.18), 0, h - 0.02, z);
      b.add(led, new THREE.BoxGeometry(7.2, 0.012, 0.08), 0, h - 0.045, z);
    }
  },

  /** 派對彩旗燈串：兩串三角彩旗，中間夾著小燈泡 */
  garland(b, h) {
    const colors = [0xd9534f, 0xf0c040, 0x3fb5a8, 0xe684b0, 0x5a8fd8].map(c => mat(c, 0, 0.8, THREE.DoubleSide));
    const cord = mat(0xf4f0e8), bulb = b.glow(0xfff0c8, 0xffc060, 0.6);
    for (const [z, sag, top] of [[-2.2, 0.45, h - 0.08], [-1.8, 0.35, h - 0.12]] as const) {
      // 兩邊牆之間垂下來的曲線
      const at = (t: number) => v3(-4 + 8 * t, top - sag * 4 * t * (1 - t), z);
      const curve = new THREE.CatmullRomCurve3(Array.from({ length: 17 }, (_, i) => at(i / 16)));
      b.add(cord, new THREE.TubeGeometry(curve, 48, 0.004, 4), 0, 0, 0);
      for (let i = 1; i < 16; i++) {
        const p = at(i / 16);
        if (i % 2) b.add(colors[(i + (z < -2 ? 0 : 2)) % colors.length], new THREE.CircleGeometry(0.14, 3).rotateZ(-Math.PI / 2), p.x, p.y - 0.1, p.z);
        else b.add(bulb, new THREE.SphereGeometry(0.022, 10, 6), p.x, p.y - 0.03, p.z);
      }
    }
  },

  /** 吊扇燈（海邊小屋）：五片木頭扇葉、下面一個霧面燈罩 */
  fan(b, h) {
    const white = mat(0xeeeae2, 0.2, 0.4), blade = mat(0x9a7650, 0, 0.6), glass = b.glow(0xf6f2ea, 0xfff1d6);
    const x = 0, z = -1.8, y = h - 0.36;
    b.rod(white, v3(x, h, z), v3(x, y + 0.05, z), 0.014, 10);
    b.add(white, new THREE.CylinderGeometry(0.06, 0.06, 0.03, 16), x, h - 0.015, z);
    b.add(white, new THREE.CylinderGeometry(0.11, 0.13, 0.1, 24), x, y, z);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const geo = new THREE.BoxGeometry(0.6, 0.01, 0.13).rotateX(0.12).translate(0.42, 0, 0).rotateY(a);
      b.add(blade, geo, x, y - 0.03, z);
    }
    b.add(glass, new THREE.SphereGeometry(0.11, 24, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), x, y - 0.06, z);
  },
};
