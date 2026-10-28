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

/** 從貼上去的表面浮起一點點，避免和表面閃爍重疊 */
export const CLUE_LIFT = 0.002;

/** 可以貼在任何表面上的文字（例如密碼數字）；文字面朝 +z */
export function buildClue(def: ObjectDef): THREE.Group {
  const text = def.props?.text || '?';
  const color = CLUE_COLORS[def.props?.color ?? 'ink']?.css ?? CLUE_COLORS.ink.css;
  const size = Number(def.props?.size) || DEFAULT_CLUE_SIZE;

  const fontPx = 120, pad = 24;
  const canvas = document.createElement('canvas');
  const g2 = canvas.getContext('2d')!;
  const font = `bold ${fontPx}px Georgia, "Noto Serif TC", "Microsoft JhengHei", serif`;
  g2.font = font;
  canvas.width = Math.ceil(g2.measureText(text).width) + pad * 2;
  canvas.height = fontPx + pad * 2;
  g2.font = font;
  g2.textAlign = 'center';
  g2.textBaseline = 'middle';
  g2.fillStyle = color;
  g2.fillText(text, canvas.width / 2, canvas.height / 2 + fontPx * 0.04);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({
    map: tex, transparent: true, alphaTest: 0.35, roughness: 0.85,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  if (def.props?.hidden === 'light') hiddenInk(mat);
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
