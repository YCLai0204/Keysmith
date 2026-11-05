import { showNotice } from './modal';

/**
 * 讓使用者選一張圖片，縮小並裁切成指定的長寬（從中間裁，填滿不留白），轉成 JPEG 的 data URL。
 * 專案存在瀏覽器裡（空間大約 5 MB），所以圖片一定要先縮小，每張大約 100~300 KB。
 */
export function pickImage(width: number, height: number): Promise<string | null> {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      try {
        resolve(await resizeImage(file, width, height));
      } catch {
        void showNotice('沒辦法讀取這張圖片', '請換一張圖片（JPG、PNG 都可以）。');
        resolve(null);
      }
    };
    input.click();
  });
}

async function resizeImage(file: File, width: number, height: number): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = fail;
      i.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const scale = Math.max(width / img.width, height / img.height);
    const w = img.width * scale, h = img.height * scale;
    const g = canvas.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, (width - w) / 2, (height - h) / 2, w, h);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}
