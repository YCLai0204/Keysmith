import * as THREE from 'three';
import type { ObjectDef, Vec3 } from '../core/types';

/** 線索文字的顏色（看起來像墨水、粉筆、紅漆、金漆） */
export const CLUE_COLORS: Record<string, { name: string; css: string }> = {
  ink: { name: '墨水', css: '#1c120a' },
  chalk: { name: '粉筆', css: '#f2efe6' },
  red: { name: '紅漆', css: '#a3221c' },
  gold: { name: '金漆', css: '#e0b55e' },
};
export const DEFAULT_CLUE_SIZE = 0.2;

/**
 * 隱藏的字（手電筒照到才看得到）共用的設定：光照到的位置（世界座標）、光圈半徑、
 * 沒照到時看得到幾成（編輯器設成半透明，讓製作者看得到；遊戲裡是 0）。
 */
export const REVEAL = {
  point: { value: new THREE.Vector3(0, -100, 0) },
  radius: { value: 0.35 },
  base: { value: 0 },
};

/** 讓材質變成「螢光墨水」：離光照點越近越清楚，還會微微發光（偏字本身的顏色，帶一點藍） */
function hiddenInk(mat: THREE.MeshStandardMaterial) {
  mat.onBeforeCompile = shader => {
    shader.uniforms.uRevealPoint = REVEAL.point;
    shader.uniforms.uRevealRadius = REVEAL.radius;
    shader.uniforms.uRevealBase = REVEAL.base;
    shader.vertexShader = 'varying vec3 vRevealPos;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvRevealPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = 'uniform vec3 uRevealPoint;\nuniform float uRevealRadius;\nuniform float uRevealBase;\nvarying vec3 vRevealPos;\n'
      + shader.fragmentShader.replace('#include <alphatest_fragment>', `
        float reveal = 1.0 - smoothstep(uRevealRadius * 0.55, uRevealRadius, distance(vRevealPos, uRevealPoint));
        diffuseColor.a *= max(uRevealBase, reveal);
        totalEmissiveRadiance += mix(diffuseColor.rgb, vec3(0.45, 0.75, 1.0), 0.25) * max(uRevealBase * 0.4, reveal) * 0.6;
        #include <alphatest_fragment>`);
  };
  mat.customProgramCacheKey = () => 'keysmith-hidden-ink';
}

/**
 * 很小的字（要用放大鏡才看得清楚）共用的設定：blur = 貼圖要模糊幾級（0 = 清楚）。
 * 編輯器一直是 0，做謎題的人看得清楚；遊戲裡一般畫面設成 TINY_BLUR（只剩一小團淡淡的痕跡），
 * 畫放大鏡裡面的時候改回 0。只是把貼圖換成比較模糊的那一級，不會多畫一次。
 */
export const TINY = { blur: { value: 0 } };
/** 遊戲裡一般畫面的模糊程度：貼圖縮小 2^4.5 倍左右，拉近看（3D 檢視）也只是一團 */
export const TINY_BLUR = 4.5;

function tinyInk(mat: THREE.MeshStandardMaterial) {
  mat.onBeforeCompile = shader => {
    shader.uniforms.uTinyBlur = TINY.blur;
    shader.fragmentShader = 'uniform float uTinyBlur;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      #ifdef USE_MAP
        diffuseColor *= texture2D( map, vMapUv, uTinyBlur );
      #endif
      // 模糊的時候淡一點，看起來像一點污漬，不像寫著字
      diffuseColor.a *= 1.0 - 0.4 * clamp( uTinyBlur / 4.0, 0.0, 1.0 );`);
  };
  mat.customProgramCacheKey = () => 'keysmith-tiny-ink';
}

/**
 * 把畫好的字轉成貼圖的像素（上下翻轉，貼圖的第一列在下面）。
 * 透明的地方填上字的顏色：瀏覽器的畫布在透明處存的是黑色，貼圖縮小時字的邊緣會混到黑色，
 * 淺色字（粉筆、金漆）會有一圈暗邊。表情符號（例如 ♈）畫出來本身有顏色，照原樣保留。
 */
function clueTexels(g2: CanvasRenderingContext2D, w: number, h: number, css: string): Uint8Array {
  const src = g2.getImageData(0, 0, w, h).data;
  const hex = parseInt(css.slice(1), 16);
  const r = hex >> 16 & 255, g = hex >> 8 & 255, b = hex & 255;
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const from = y * w * 4, to = (h - 1 - y) * w * 4;
    for (let i = 0; i < w * 4; i += 4) {
      const a = src[from + i + 3];
      if (a === 0) { out[to + i] = r; out[to + i + 1] = g; out[to + i + 2] = b; continue; }
      out[to + i] = src[from + i]; out[to + i + 1] = src[from + i + 1]; out[to + i + 2] = src[from + i + 2]; out[to + i + 3] = a;
    }
  }
  return out;
}

/** 從貼上去的表面浮起一點點，避免和表面閃爍重疊 */
export const CLUE_LIFT = 0.002;

/** 可以貼在任何表面上的文字（例如密碼數字）；文字面朝 +z */
export function buildClue(def: ObjectDef): THREE.Group {
  const text = def.props?.text || '?';
  const color = CLUE_COLORS[def.props?.color ?? 'ink']?.css ?? CLUE_COLORS.ink.css;
  const size = Number(def.props?.size) || DEFAULT_CLUE_SIZE;

  // 字很長時縮小字級，讓圖片寬度不超過 4096（有些手機的顯示卡放不下更寬的圖）；
  // 長到字級縮到 16 還放不下時（幾百個字），把字左右壓扁塞進去
  const FONT = (px: number) => `bold ${px}px Georgia, "Noto Serif TC", "Microsoft JhengHei", serif`;
  const MAX_TEXT_W = 3900;
  const canvas = document.createElement('canvas');
  const g2 = canvas.getContext('2d')!;
  g2.font = FONT(120);
  const fontPx = Math.max(16, Math.floor(120 * Math.min(1, MAX_TEXT_W / Math.max(1, g2.measureText(text).width))));
  const pad = Math.round(fontPx * 0.2);
  g2.font = FONT(fontPx);
  const textW = Math.min(MAX_TEXT_W, Math.ceil(g2.measureText(text).width));
  canvas.width = textW + pad * 2;
  canvas.height = fontPx + pad * 2;
  g2.font = FONT(fontPx);
  g2.textAlign = 'center';
  g2.textBaseline = 'middle';
  g2.fillStyle = color;
  g2.fillText(text, canvas.width / 2, canvas.height / 2 + fontPx * 0.04, textW);

  const tex = new THREE.DataTexture(clueTexels(g2, canvas.width, canvas.height, color), canvas.width, canvas.height);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  // 不丟掉任何半透明的地方（不用 alphaTest）。字在畫面上很小時（例如目錄的房間名稱，約 10 像素高），
  // 細的筆畫縮小後只剩半透明；以前門檻 0.35 會把它們整段丟掉，字看起來缺一角（「日」的左邊不見）。
  // 不寫入深度：字周圍透明的部分不會擋住後面的東西
  const mat = new THREE.MeshStandardMaterial({
    map: tex, transparent: true, depthWrite: false, roughness: 0.85,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  if (def.props?.hidden === 'light') hiddenInk(mat);
  else if (def.props?.hidden === 'tiny') tinyInk(mat);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size * canvas.width / canvas.height, size), mat);
  mesh.receiveShadow = true;
  const g = new THREE.Group();
  g.add(mesh);
  return g;
}

const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _up = new THREE.Vector3();

/** 文字沒有旋轉時，「文字的上方」指向哪裡（和 orientOnSurface 用同一套規則） */
export function baseUp(normal: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
  const z = _z.copy(normal).normalize();
  const up = Math.abs(z.y) > 0.9 ? _up.set(0, 0, -1) : _up.set(0, 1, 0);
  _x.crossVectors(up, z).normalize();
  return out.crossVectors(z, _x);
}
const _m = new THREE.Matrix4(), _spin = new THREE.Quaternion();

/**
 * 讓文字貼合表面：+z 對準表面朝外的方向，文字的「上」盡量朝上（貼在地上時朝向房間後方），
 * 再依 spin 在表面上旋轉。
 */
export function orientOnSurface(node: THREE.Object3D, normal: Vec3, spin: number) {
  _z.set(...normal).normalize();
  if (Math.abs(_z.y) > 0.9) _up.set(0, 0, -1);
  else _up.set(0, 1, 0);
  _x.crossVectors(_up, _z).normalize();
  _y.crossVectors(_z, _x);
  node.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  node.quaternion.multiply(_spin.setFromAxisAngle(_z.set(0, 0, 1), spin));
}
