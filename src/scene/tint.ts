import * as THREE from 'three';
import { textureAverage } from './models';

/** 畫得到畫布上的圖（壓縮貼圖的 image 只是 { width, height }，不能畫） */
export function isDrawable(img: unknown): img is CanvasImageSource {
  return img instanceof HTMLImageElement || img instanceof HTMLCanvasElement || img instanceof ImageBitmap
    || (typeof OffscreenCanvas !== 'undefined' && img instanceof OffscreenCanvas);
}

/**
 * 替照片材質的模型「換顏色」：把木頭的部分（或只換金屬的部分）換成指定的顏色，
 * 保留原本照片的明暗、木紋和刮痕；另一部分（例如鐵條、鎖扣）維持原樣。
 * 做法：先算出木頭原本的平均亮度，再用「這一點的亮度 ÷ 平均亮度 × 新顏色」，所以深色、淺色、上漆的顏色都換得出來。
 * 同一個材質換同一種顏色只做一次（快取），大家共用。
 */

const cache = new Map<string, THREE.Material>();

/** 貼圖的平均亮度（線性空間，0~1）；現成素材用製作時算好的平均顏色，讀不到像素（壓縮貼圖、還沒準備好）就當 0.18 */
function averageLuma(tex: THREE.Texture | null): number {
  const avg = textureAverage(tex);
  if (avg) return Math.max(0.02, 0.2126 * avg[0] + 0.7152 * avg[1] + 0.0722 * avg[2]);
  const img = tex?.image as CanvasImageSource | undefined;
  if (!isDrawable(img)) return 0.18;
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, 16, 16);
  const d = g.getImageData(0, 0, 16, 16).data;
  let sum = 0;
  const lin = (v: number) => Math.pow(v / 255, 2.2);
  for (let i = 0; i < d.length; i += 4) sum += 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]);
  return Math.max(0.02, sum / (d.length / 4));
}

/**
 * color = 要換成的顏色（sRGB 0~255）；key 用來快取。
 * part：換哪個部分；'wood' = 不是金屬的地方（木箱的木頭，鐵件不變），'metal' = 金屬的地方（時鐘的鍍鉻外框、畫框的金邊，白色鐘面和畫布不變），'all' = 全部
 */
export function tintedMaterial(mat: THREE.Material, color: [number, number, number], key: string, part: 'wood' | 'metal' | 'all' = 'wood'): THREE.Material {
  const id = `${mat.uuid}|${key}|${part}`;
  const hit = cache.get(id);
  if (hit) return hit;
  const src = mat as THREE.MeshStandardMaterial;
  const out = src.clone();
  const target = new THREE.Color().setRGB(color[0] / 255, color[1] / 255, color[2] / 255, THREE.SRGBColorSpace);
  const avg = averageLuma(src.map);
  const tint = new THREE.Vector3(target.r / avg, target.g / avg, target.b / avg);
  out.onBeforeCompile = shader => {
    shader.uniforms.uTint = { value: tint };
    shader.fragmentShader = 'uniform vec3 uTint;\n' + shader.fragmentShader.replace('#include <metalnessmap_fragment>', `
      #include <metalnessmap_fragment>
      float tintLuma = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
      float tintMetal = clamp( metalnessFactor * 1.5, 0.0, 1.0 );
      diffuseColor.rgb = mix( tintLuma * uTint, diffuseColor.rgb, ${part === 'metal' ? '1.0 - tintMetal' : part === 'all' ? '0.0' : 'tintMetal'} );`);
  };
  out.customProgramCacheKey = () => `keysmith-tint-${part}`;
  out.userData.shared = true;
  out.userData.tint = '#' + target.getHexString();   // 換成的顏色（測試用來確認）
  cache.set(id, out);
  return out;
}
