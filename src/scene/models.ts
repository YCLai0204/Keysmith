import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import chestUrl from '../assets/models/treasure_chest.glb?url';
import plantUrl from '../assets/models/potted_plant_01.glb?url';
import clockUrl from '../assets/models/wall_clock.glb?url';
import frameUrl from '../assets/models/fancy_picture_frame_01.glb?url';
import sideTableUrl from '../assets/models/side_table_01.glb?url';
import lighterUrl from '../assets/models/vintage_lighter.glb?url';
import oakDiff from '../assets/textures/oak_veneer_01/diff.webp?url';
import oakNor from '../assets/textures/oak_veneer_01/nor.webp?url';
import oakRough from '../assets/textures/oak_veneer_01/rough.webp?url';
import walnutDiff from '../assets/textures/american_walnut_veneer/diff.webp?url';
import walnutNor from '../assets/textures/american_walnut_veneer/nor.webp?url';
import walnutRough from '../assets/textures/american_walnut_veneer/rough.webp?url';
import metalDiff from '../assets/textures/blue_metal_plate/diff.webp?url';
import metalNor from '../assets/textures/blue_metal_plate/nor.webp?url';
import metalRough from '../assets/textures/blue_metal_plate/rough.webp?url';

/**
 * 現成的 3D 模型和照片材質（Poly Haven，CC0 授權：可以免費商用、不用標示出處），放在 src/assets/models/、src/assets/textures/。
 * 原始檔用 gltf-transform 壓縮過（貼圖轉 WebP、最大 1024px，形狀用 meshopt 壓縮）。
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
};

/** 照片材質（Poly Haven，CC0）：顏色、凹凸、粗糙度三張貼圖 */
const PHOTO_URLS = {
  oak: [oakDiff, oakNor, oakRough],
  walnut: [walnutDiff, walnutNor, walnutRough],
  paintedMetal: [metalDiff, metalNor, metalRough],
};
export type PhotoName = keyof typeof PHOTO_URLS;
export interface PhotoTextures { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture }
const photos = new Map<PhotoName, PhotoTextures>();

/** 照片材質（還沒載入就是 null，用的地方改用程式畫的） */
export function photoTextures(name: PhotoName): PhotoTextures | null {
  return photos.get(name) ?? null;
}
export type ModelName = keyof typeof MODEL_URLS;

const templates = new Map<ModelName, THREE.Group>();

/** 載入所有模型和照片材質（只需要呼叫一次，完成後才開始建立房間） */
export async function loadModels(): Promise<void> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const texLoader = new THREE.TextureLoader();
  const photoJobs = (Object.keys(PHOTO_URLS) as PhotoName[]).map(async name => {
    try {
      const [map, normalMap, roughnessMap] = await Promise.all(PHOTO_URLS[name].map(url => texLoader.loadAsync(url)));
      map.colorSpace = THREE.SRGBColorSpace;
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
  await Promise.all(photoJobs);
  await Promise.all((Object.keys(MODEL_URLS) as ModelName[]).map(async name => {
    try {
      const gltf = await loader.loadAsync(MODEL_URLS[name]);
      gltf.scene.traverse(n => {
        const mesh = n as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = mesh.receiveShadow = true;
        // 模型的形狀、材質、貼圖大家共用，編輯器重建物件時不能釋放（見 scene/dispose.ts）
        mesh.geometry.userData.shared = true;
        mesh.material = [mesh.material].flat().map(m => {
          m.userData.shared = true;
          return plainGlass(m);
        }) as unknown as THREE.Material;
        if (Array.isArray(mesh.material) && mesh.material.length === 1) mesh.material = mesh.material[0];
      });
      templates.set(name, gltf.scene);
    } catch (err) {
      console.warn(`模型 ${name} 載入失敗，改用程式畫的樣子`, err);
    }
  }));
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
