import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import transcoderJs from 'three/examples/jsm/libs/basis/basis_transcoder.js?url';
import transcoderWasm from 'three/examples/jsm/libs/basis/basis_transcoder.wasm?url';
import AVERAGES from '../assets/averages.json';
import chestUrl from '../assets/models/treasure_chest.glb?url';
import plantUrl from '../assets/models/potted_plant_01.glb?url';
import clockUrl from '../assets/models/wall_clock.glb?url';
import frameUrl from '../assets/models/fancy_picture_frame_01.glb?url';
import sideTableUrl from '../assets/models/side_table_01.glb?url';
import lighterUrl from '../assets/models/vintage_lighter.glb?url';
import armchairUrl from '../assets/models/armchair_01.glb?url';
import sofaUrl from '../assets/models/sofa_01.glb?url';
import coffeeTableUrl from '../assets/models/coffee_table_round_01.glb?url';
import vaseUrl from '../assets/models/ceramic_vase_01.glb?url';
import nightstandUrl from '../assets/models/classicnightstand_01.glb?url';
import chairUrl from '../assets/models/woodenchair_01.glb?url';
import mantelClockUrl from '../assets/models/mantel_clock_01.glb?url';
import bustUrl from '../assets/models/marble_bust_01.glb?url';
import bedUrl from '../assets/models/gothicbed_01.glb?url';
import tvUrl from '../assets/models/television_01.glb?url';
import grandClockUrl from '../assets/models/vintage_grandfather_clock_01.glb?url';
import oilLampUrl from '../assets/models/vintage_oil_lamp.glb?url';
import basketUrl from '../assets/models/wicker_basket_01.glb?url';
import suitcaseUrl from '../assets/models/vintage_suitcase_01.glb?url';
import chalkboardUrl from '../assets/models/standing_chalkboard_01.glb?url';
import stoolUrl from '../assets/models/bar_chair_round_01.glb?url';
import barrelUrl from '../assets/models/wine_barrel_01.glb?url';
import crateUrl from '../assets/models/wooden_crate_01.glb?url';
import schoolDeskUrl from '../assets/models/schooldesk_01.glb?url';
import schoolChairUrl from '../assets/models/schoolchair_01.glb?url';
import medkitUrl from '../assets/models/medical_box.glb?url';
import screenUrl from '../assets/models/chinese_screen_panels.glb?url';
import teaTableUrl from '../assets/models/chinese_tea_table.glb?url';
import lanternUrl from '../assets/models/wooden_lantern_01.glb?url';
import boomboxUrl from '../assets/models/boombox.glb?url';
import photoFrameUrl from '../assets/models/picture_frame_front.glb?url';
import magnifierUrl from '../assets/models/magnifying_glass_flat.glb?url';
import ukuleleUrl from '../assets/models/ukulele_flat.glb?url';
import oakDiff from '../assets/textures/oak_veneer_01/diff.ktx2?url';
import oakNor from '../assets/textures/oak_veneer_01/nor.ktx2?url';
import oakRough from '../assets/textures/oak_veneer_01/rough.ktx2?url';
import walnutDiff from '../assets/textures/american_walnut_veneer/diff.ktx2?url';
import walnutNor from '../assets/textures/american_walnut_veneer/nor.ktx2?url';
import walnutRough from '../assets/textures/american_walnut_veneer/rough.ktx2?url';
import metalDiff from '../assets/textures/blue_metal_plate/diff.ktx2?url';
import metalNor from '../assets/textures/blue_metal_plate/nor.ktx2?url';
import metalRough from '../assets/textures/blue_metal_plate/rough.ktx2?url';

/**
 * 現成的 3D 模型和照片材質（Poly Haven，CC0 授權：可以免費商用、不用標示出處），放在 src/assets/models/、src/assets/textures/。
 * 原始檔用 gltf-transform 壓縮過（形狀用 meshopt 壓縮），貼圖壓成顯示卡專用的 KTX2（.tmp/assets-src/ktx2.mjs）：
 * 顯示卡直接用壓縮的資料畫，不用先解開成一般圖片，記憶體約省 4～15 倍。顏色 1024px，凹凸、粗糙度 512px。
 * 載入時用 three.js 附的 Basis 解碼程式（照顯示卡支援的格式轉換，桌機 BC、手機 ETC2 / ASTC，都不支援就轉成一般圖片）。
 * 匯出遊戲時會整個包進遊戲檔裡，沒網路也能玩。
 *
 * 程式一開始先載入全部模型（loadModels），之後建立物件時直接複製（modelOf），不用等。
 * 載入失敗的話 modelOf 回傳 null，物件改用程式畫的樣子，不會讓整個畫面壞掉。
 */
export const MODEL_URLS = {
  treasure_chest: chestUrl,
  potted_plant_01: plantUrl,
  wall_clock: clockUrl,
  fancy_picture_frame_01: frameUrl,
  side_table_01: sideTableUrl,
  vintage_lighter: lighterUrl,
  armchair_01: armchairUrl,
  sofa_01: sofaUrl,
  coffee_table_round_01: coffeeTableUrl,
  ceramic_vase_01: vaseUrl,
  classicnightstand_01: nightstandUrl,
  woodenchair_01: chairUrl,
  mantel_clock_01: mantelClockUrl,
  marble_bust_01: bustUrl,
  gothicbed_01: bedUrl,
  television_01: tvUrl,
  vintage_grandfather_clock_01: grandClockUrl,
  vintage_oil_lamp: oilLampUrl,
  wicker_basket_01: basketUrl,
  vintage_suitcase_01: suitcaseUrl,
  standing_chalkboard_01: chalkboardUrl,
  bar_chair_round_01: stoolUrl,
  wine_barrel_01: barrelUrl,
  wooden_crate_01: crateUrl,
  schooldesk_01: schoolDeskUrl,
  schoolchair_01: schoolChairUrl,
  medical_box: medkitUrl,
  chinese_screen_panels: screenUrl,
  chinese_tea_table: teaTableUrl,
  wooden_lantern_01: lanternUrl,
  boombox: boomboxUrl,
  picture_frame_front: photoFrameUrl,
  magnifying_glass_flat: magnifierUrl,
  ukulele_flat: ukuleleUrl,
};

/** 照片材質（Poly Haven，CC0）：顏色、凹凸、粗糙度三張貼圖（製作時已經上下翻好，KTX2 不能在載入時翻） */
const PHOTO_URLS = {
  oak: [oakDiff, oakNor, oakRough],
  walnut: [walnutDiff, walnutNor, walnutRough],
  paintedMetal: [metalDiff, metalNor, metalRough],
};
/** 照片材質在 averages.json 裡的名稱 */
const PHOTO_SOURCE: Record<keyof typeof PHOTO_URLS, string> = { oak: 'oak_veneer_01', walnut: 'american_walnut_veneer', paintedMetal: 'blue_metal_plate' };

/**
 * 顏色貼圖的平均顏色（實際亮度的空間，0~1），換外觀顏色時用（scene/tint.ts、objects/skins.ts）。
 * 壓縮過的貼圖在瀏覽器裡讀不到像素，所以製作素材時先算好存在 averages.json。
 */
export function textureAverage(tex: THREE.Texture | null | undefined): [number, number, number] | null {
  return (tex?.userData.average as [number, number, number] | undefined) ?? null;
}
const averageOf = (key: string) => (AVERAGES as Record<string, number[]>)[key] as [number, number, number] | undefined;

/**
 * KTX2 的載入器。解碼程式（basis_transcoder）從 three.js 的套件裡打包進來（匯出的遊戲檔也包在裡面，沒網路也能玩）。
 * 要先知道顯示卡支援哪些壓縮格式；這時候畫面還沒建立，所以借一個暫時的畫布問完就關掉。
 */
function ktx2Loader(): KTX2Loader {
  const manager = new THREE.LoadingManager();
  manager.setURLModifier(url => url.endsWith('basis_transcoder.js') ? transcoderJs : url.endsWith('basis_transcoder.wasm') ? transcoderWasm : url);
  const loader = new KTX2Loader(manager).setTranscoderPath('basis/');
  const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'low-power' });
  const has = (name: string) => !!gl?.getExtension(name) || !!gl?.getExtension('WEBKIT_' + name);
  loader.detectSupport({ extensions: { has }, capabilities: { isWebGL2: true } } as unknown as THREE.WebGLRenderer);
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return loader;
}
export type PhotoName = keyof typeof PHOTO_URLS;
export interface PhotoTextures { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture }
const photos = new Map<PhotoName, PhotoTextures>();

/** 照片材質（還沒載入就是 null，用的地方改用程式畫的） */
export function photoTextures(name: PhotoName): PhotoTextures | null {
  return photos.get(name) ?? null;
}
export type ModelName = keyof typeof MODEL_URLS;

const templates = new Map<ModelName, THREE.Group>();

/**
 * 模型的網址。匯出的遊戲檔裡，模型放在 <script data-keysmith-model="名稱"> 區塊（tools/standalonePlugin.ts），
 * 這個謎題沒用到的家具模型匯出時會拿掉（src/editor/exportGame.ts），找不到就回傳 null、不載入。
 */
function modelUrl(name: ModelName): string | null {
  const url: string = MODEL_URLS[name];
  if (!url.startsWith('keysmith-model:')) return url;
  const b64 = document.querySelector(`script[data-keysmith-model="${url.slice('keysmith-model:'.length)}"]`)?.textContent?.trim();
  return b64 ? `data:model/gltf-binary;base64,${b64}` : null;
}

/** 載入所有模型和照片材質（只需要呼叫一次，完成後才開始建立房間） */
export async function loadModels(): Promise<void> {
  const ktx2 = ktx2Loader();
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx2);
  const photoJobs = (Object.keys(PHOTO_URLS) as PhotoName[]).map(async name => {
    try {
      const [map, normalMap, roughnessMap] = await Promise.all(PHOTO_URLS[name].map(url => ktx2.loadAsync(url)));
      map.colorSpace = THREE.SRGBColorSpace;
      map.userData.average = averageOf(`photo/${PHOTO_SOURCE[name]}`);
      for (const t of [map, normalMap, roughnessMap]) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 4;
        t.userData.shared = true;
      }
      photos.set(name, { map, normalMap, roughnessMap });
    } catch (err) {
      console.warn(`材質 ${name} 載入失敗，改用程式畫的`, err);
    }
  });
  const modelJobs = (Object.keys(MODEL_URLS) as ModelName[]).map(async name => {
    try {
      const url = modelUrl(name);
      if (!url) return;
      const gltf = await loader.loadAsync(url);
      gltf.scene.traverse(n => {
        const mesh = n as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = mesh.receiveShadow = true;
        // 模型的形狀、材質、貼圖大家共用，編輯器重建物件時不能釋放（見 scene/dispose.ts）
        mesh.geometry.userData.shared = true;
        mesh.material = [mesh.material].flat().map(m => {
          m.userData.shared = true;
          const map = (m as THREE.MeshStandardMaterial).map;
          if (map) map.userData.average = averageOf(`${name}/${map.name}`);
          return plainGlass(m);
        }) as unknown as THREE.Material;
        if (Array.isArray(mesh.material) && mesh.material.length === 1) mesh.material = mesh.material[0];
      });
      templates.set(name, gltf.scene);
    } catch (err) {
      console.warn(`模型 ${name} 載入失敗，改用程式畫的樣子`, err);
    }
  });
  // 照片材質和模型同時載入（解碼 KTX2 在背景程式裡做，一起排隊比較快）
  await Promise.all([...photoJobs, ...modelJobs]);
  ktx2.dispose();   // 解碼用的背景程式（worker）用完就關掉
}

/**
 * 模型裡「會折射的玻璃」（KHR_materials_transmission，例如掛鐘的鏡面）換成一般的半透明玻璃：
 * 折射要把整個房間額外再畫一次（掛鐘一個就讓每張畫面的時間變成兩倍多，拖曳時顯示卡衝到 100%），
 * 一般的半透明玻璃看起來幾乎一樣（有反光、看得到後面），只是不算折射。
 */
function plainGlass(m: THREE.Material): THREE.Material {
  const phys = m as THREE.MeshPhysicalMaterial;
  if (!phys.isMeshPhysicalMaterial || !(phys.transmission > 0)) return m;
  const glass = new THREE.MeshStandardMaterial({
    name: phys.name, color: 0xffffff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.18, depthWrite: false,
  });
  glass.userData.shared = true;
  phys.dispose();
  return glass;
}

/** 模型的原始樣子（還沒調整大小）；沒載入就是 null */
export function modelTemplate(name: ModelName): THREE.Group | null {
  return templates.get(name) ?? null;
}

/**
 * 把整個模型整理成一個群組：每個網格烤成 root 座標（套用縮放 scale、再減掉 offset），名稱照舊，方便之後找零件。
 * 每個模型只需要做一次，之後建立物件時 clone(true)（形狀、材質共用）。
 */
export function bakeModel(name: ModelName, scale: (size: THREE.Vector3, box: THREE.Box3) => THREE.Vector3,
  offset?: (box: THREE.Box3, scale: THREE.Vector3) => THREE.Vector3): THREE.Group | null {
  const src = modelTemplate(name);
  if (!src) return null;
  src.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(src);
  const s = scale(box.getSize(new THREE.Vector3()), box);
  const o = offset?.(box, s) ?? new THREE.Vector3();
  const g = new THREE.Group();
  src.traverse(n => { if ((n as THREE.Mesh).isMesh) g.add(bakeMesh(n as THREE.Mesh, src, s, o)); });
  return g;
}

/** 把模型的每個網格「烤」成在 root 座標裡的形狀（套用節點的位移、旋轉，再乘上縮放），回傳新的網格 */
export function bakeMesh(mesh: THREE.Mesh, root: THREE.Object3D, scale: THREE.Vector3, offset = new THREE.Vector3()): THREE.Mesh {
  root.updateWorldMatrix(true, true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(mesh.matrixWorld);
  const geo = mesh.geometry.clone();
  // 壓縮過的模型用整數存位置和法線（meshopt 量化），直接套用變換會被截斷：先換回一般的小數
  for (const name of ['position', 'normal']) {
    const attr = geo.getAttribute(name) as THREE.BufferAttribute | undefined;
    if (!attr || attr.array instanceof Float32Array) continue;
    const out = new Float32Array(attr.count * 3);
    for (let i = 0; i < attr.count; i++) out.set([attr.getX(i), attr.getY(i), attr.getZ(i)], i * 3);
    geo.setAttribute(name, new THREE.BufferAttribute(out, 3));
  }
  geo.applyMatrix4(toRoot);
  geo.scale(scale.x, scale.y, scale.z);
  geo.translate(-offset.x, -offset.y, -offset.z);
  geo.userData.shared = true;
  const out = new THREE.Mesh(geo, mesh.material);
  out.castShadow = out.receiveShadow = true;
  out.name = mesh.name;
  return out;
}
