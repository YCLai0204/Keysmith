import * as THREE from 'three';

export type Rgb = [number, number, number];

/** 每個像素呼叫一次：把顏色寫進 col，並回傳 0~1 的高度（用於凹凸貼圖） */
export type PixelFn = (u: number, v: number, col: Rgb) => number;

/** 逐像素繪製完成後，可再用 Canvas 2D 疊加文字或圖案 */
export type PostFn = (map: CanvasRenderingContext2D, bump: CanvasRenderingContext2D, size: number) => void;

export interface PaintedTextures {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
}

/** 依 PixelFn 產生一組顏色貼圖與凹凸貼圖 */
export function paint(size: number, fn: PixelFn, post?: PostFn): PaintedTextures {
  const makeCanvas = () => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    return c;
  };
  const mapCanvas = makeCanvas(), bumpCanvas = makeCanvas();
  const gm = mapCanvas.getContext('2d')!, gb = bumpCanvas.getContext('2d')!;
  const mapData = gm.createImageData(size, size), bumpData = gb.createImageData(size, size);
  const col: Rgb = [0, 0, 0];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const h = fn(x / size, y / size, col);
      const i = (y * size + x) * 4;
      mapData.data[i] = col[0];
      mapData.data[i + 1] = col[1];
      mapData.data[i + 2] = col[2];
      mapData.data[i + 3] = 255;
      const hb = Math.max(0, Math.min(255, h * 255));
      bumpData.data[i] = bumpData.data[i + 1] = bumpData.data[i + 2] = hb;
      bumpData.data[i + 3] = 255;
    }
  }
  gm.putImageData(mapData, 0, 0);
  gb.putImageData(bumpData, 0, 0);
  post?.(gm, gb, size);

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return { map, bump: new THREE.CanvasTexture(bumpCanvas) };
}
