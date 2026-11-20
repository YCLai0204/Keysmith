import * as THREE from 'three';

/**
 * 柔和陰影的畫法：three.js 的 PCFShadowMap 在畫面上每個點都對陰影圖查 17 次，內顯很吃力
 * （量過：陰影佔每張畫面 15%～30% 的時間）。改成在同樣範圍內查散開的 8 個點（Poisson disk，位置固定不轉，
 * 不會有雜點閃爍），柔和的程度看起來一樣，每張畫面省 7%～10%。
 * 試過的其他做法：3×3 方格 9 個點（邊緣出現階梯）、VSM（陰影先糊好再查 1 次，但後牆擋不住陽光，整片地板被照亮）。
 *
 * 要在任何材質編譯之前改（import 這個檔案就會改），編輯器、試玩、匯出的遊戲都一樣。
 * three.js 改版後找不到要換的段落就不改（維持原本的畫法）。
 */
const DISK: [number, number][] = [
  [-0.613, 0.617], [0.17, -0.04], [-0.299, -0.792], [0.646, 0.493],
  [-0.651, -0.072], [0.421, -0.784], [-0.817, 0.4], [0.977, -0.072],
];

function install() {
  const src = THREE.ShaderChunk.shadowmap_pars_fragment;
  const start = src.indexOf('#if defined( SHADOWMAP_TYPE_PCF )');
  const end = src.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )');
  if (start < 0 || end < start || src.includes('KEYSMITH_DISK')) return;
  const taps = DISK.map(([x, y]) => `texture2DCompare( shadowMap, shadowCoord.xy + diskRadius * vec2( ${x}, ${y} ), shadowCoord.z )`);
  THREE.ShaderChunk.shadowmap_pars_fragment = src.slice(0, start) + `#if defined( SHADOWMAP_TYPE_PCF )
			// KEYSMITH_DISK：散開的 8 個點（見 src/scene/shadowFilter.ts）
			vec2 diskRadius = shadowRadius / shadowMapSize;
			shadow = ( ${taps.join(' +\n\t\t\t\t')} ) * 0.125;
		` + src.slice(end);
}
install();
