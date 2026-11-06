import * as THREE from 'three';

export type Rgb = [number, number, number];

/** 每個像素額外的輸出：rough = 這一點有多粗糙（0 = 像鏡子、1 = 完全霧面）；沒設定就不產生粗糙度貼圖 */
export interface PixelOut { rough: number }

/** 每個像素呼叫一次：把顏色寫進 col，並回傳 0~1 的高度（用於凹凸貼圖）；要的話可以寫 out.rough */
export type PixelFn = (u: number, v: number, col: Rgb, out: PixelOut) => number;

/** 逐像素繪製完成後，可再用 Canvas 2D 疊加文字或圖案 */
export type PostFn = (map: CanvasRenderingContext2D, bump: CanvasRenderingContext2D, size: number) => void;

export interface PaintedTextures {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  /**
   * 粗糙度貼圖（PixelFn 有寫 out.rough 才有）：同一塊材質有的地方亮、有的地方霧，
   * 例如磨亮的木面和木紋的縫、磁磚和磁磚縫。材質的 roughness 設成 1，實際粗糙度就照這張圖。
   */
  rough?: THREE.CanvasTexture;
}

/** 依 PixelFn 產生一組顏色貼圖、凹凸貼圖（和粗糙度貼圖） */
export function paint(size: number, fn: PixelFn, post?: PostFn): PaintedTextures {
  const makeCanvas = () => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    return c;
  };
  const mapCanvas = makeCanvas(), bumpCanvas = makeCanvas();
  const gm = mapCanvas.getContext('2d')!, gb = bumpCanvas.getContext('2d')!;
  const mapData = gm.createImageData(size, size), bumpData = gb.createImageData(size, size);
  let roughData: ImageData | null = null;
  const col: Rgb = [0, 0, 0];
  const out: PixelOut = { rough: -1 };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      out.rough = -1;
      const h = fn(x / size, y / size, col, out);
      const i = (y * size + x) * 4;
      mapData.data[i] = col[0];
      mapData.data[i + 1] = col[1];
      mapData.data[i + 2] = col[2];
      mapData.data[i + 3] = 255;
      const hb = Math.max(0, Math.min(255, h * 255));
      bumpData.data[i] = bumpData.data[i + 1] = bumpData.data[i + 2] = hb;
      bumpData.data[i + 3] = 255;
      if (out.rough >= 0) {
        roughData ??= new ImageData(size, size);
        // three.js 讀粗糙度貼圖的綠色那一格
        roughData.data[i] = roughData.data[i + 1] = roughData.data[i + 2] = Math.max(0, Math.min(255, out.rough * 255));
        roughData.data[i + 3] = 255;
      }
    }
  }
  gm.putImageData(mapData, 0, 0);
  gb.putImageData(bumpData, 0, 0);
  post?.(gm, gb, size);

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  let rough: THREE.CanvasTexture | undefined;
  if (roughData) {
    const c = makeCanvas();
    c.getContext('2d')!.putImageData(roughData, 0, 0);
    rough = new THREE.CanvasTexture(c);
  }
  return { map, bump: new THREE.CanvasTexture(bumpCanvas), rough };
}
