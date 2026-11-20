import { readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { build, type Plugin } from 'vite';

/**
 * 產生「遊戲檔範本」：只有播放器的單一 HTML（程式和樣式全部寫在檔案裡，不需要其他檔案）。
 * 編輯器按「匯出遊戲」時下載這個範本，把謎題資料填進去，就是可以直接打開玩的遊戲檔。
 *
 * - 開發時：每次請求 /__keysmith/player.html 都重新產生（程式改了不用手動重建）
 * - 正式打包：輸出成 dist/__keysmith/player.html
 */
export const TEMPLATE_PATH = '__keysmith/player.html';

/** 範本裡的佔位文字，匯出時由 src/editor/exportGame.ts 換成真正的資料 */
export const PLACEHOLDER = { data: '__KEYSMITH_DATA__', quality: '__KEYSMITH_QUALITY__' };

/** 模型在範本裡的寫法：程式裡只有 `keysmith-model:<名稱>`，模型本身放在 <script data-keysmith-model="名稱"> 裡（src/scene/models.ts 讀） */
export const MODEL_EMBED = 'keysmith-model:';

export function keysmithStandalone(): Plugin {
  let root = process.cwd();
  return {
    name: 'keysmith-standalone',
    configResolved(c) { root = c.root; },
    configureServer(server) {
      server.middlewares.use(`/${TEMPLATE_PATH}`, (_req, res) => {
        buildTemplate(root).then(html => {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(html);
        }, (err: Error) => {
          res.statusCode = 500;
          res.end(String(err?.stack ?? err));
        });
      });
    },
    async generateBundle() {
      this.emitFile({ type: 'asset', fileName: TEMPLATE_PATH, source: await buildTemplate(root) });
    },
  };
}

async function buildTemplate(root: string): Promise<string> {
  const models = new Map<string, string>();
  const result = await build({
    root,
    configFile: false,          // 不讀 vite.config.ts，避免又載入這個外掛造成無限重複
    logLevel: 'silent',
    base: './',
    plugins: [standaloneEntry(), embeddedModels(models)],
    build: {
      write: false,
      modulePreload: false,
      cssCodeSplit: false,
      assetsInlineLimit: Number.MAX_SAFE_INTEGER,
      rollupOptions: { input: resolve(root, 'index.html'), output: { inlineDynamicImports: true } },
    },
  });
  const output = (Array.isArray(result) ? result[0] : result) as { output: { fileName: string; type: string; code?: string; source?: string | Uint8Array }[] };
  const files = new Map(output.output.map(o => [o.fileName, o.type === 'chunk' ? o.code! : String(o.source)]));
  let html = files.get('index.html');
  if (!html) throw new Error('產生遊戲檔範本失敗：找不到 index.html');

  // 把外部的 .js / .css 換成直接寫在 HTML 裡
  html = html.replace(/<script type="module" crossorigin src="\.\/([^"]+)"><\/script>/g, (_m, file: string) =>
    `<script type="module">${(files.get(file) ?? '').replace(/<\/script/gi, '<\\/script')}</script>`);
  html = html.replace(/<link rel="stylesheet" crossorigin href="\.\/([^"]+)">/g, (_m, file: string) =>
    `<style>${files.get(file) ?? ''}</style>`);
  // 模型一個一個放在 body 最後面（匯出時 src/editor/exportGame.ts 拿掉這個謎題沒用到的）
  const blocks = [...models].map(([name, b64]) => `<script type="application/octet-stream" data-keysmith-model="${name}">${b64}</script>`).join('\n');
  return html.replace('</body>', () => `${blocks}\n</body>`);
}

/** 讀模型（src/assets/models/*.glb?url）時不要寫進程式，改成記下來、程式裡只放名稱 */
function embeddedModels(models: Map<string, string>): Plugin {
  return {
    name: 'keysmith-embedded-models',
    enforce: 'pre',
    load(id) {
      const m = /[\\/]assets[\\/]models[\\/]([\w-]+)\.glb\?url$/.exec(id);
      if (!m) return null;
      models.set(m[1], readFileSync(id.replace(/\?url$/, '')).toString('base64'));
      return `export default ${JSON.stringify(MODEL_EMBED + basename(m[1]))};`;
    },
  };
}

/** 用 index.html 的遊玩畫面，但進入點換成只有播放器的 standalone.ts，並放入資料的佔位 */
function standaloneEntry(): Plugin {
  return {
    name: 'keysmith-standalone-entry',
    transformIndexHtml: {
      order: 'pre',
      handler: html => html
        .replace('/src/main.ts', '/src/standalone.ts')
        .replace(/<!-- 編輯器[^>]*-->\s*<div id="editor"><\/div>/, '')
        .replace('</head>', `  <meta name="keysmith-quality" content="${PLACEHOLDER.quality}">\n</head>`)
        .replace('</body>', `  <script type="application/json" id="keysmith-data">${PLACEHOLDER.data}</script>\n</body>`),
    },
  };
}
