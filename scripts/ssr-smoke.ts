/* SSR 渲染冒烟：通过 Vite SSR 加载真实 App，renderToString 捕获渲染期运行时错误。
 * 运行：cd 项目 && npx tsx scripts/ssr-smoke.ts
 */
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';

// 浏览器全局垫片（useArchive 在渲染期读取 localStorage；App 读取 window.location）。
const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
  setItem: (key: string, value: string) => { store.set(key, String(value)); },
  removeItem: (key: string) => { store.delete(key); },
};
(globalThis as any).window = { location: { search: '' } };

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const { App } = await vite.ssrLoadModule('/src/app/App.tsx');
  const htmlEnsemble = renderToString(createElement(App));
  const mustContainEnsemble = ['双网格合奏', '有向接口', '在途内容', '选解证据', '经典双环', '并列试听', '无解冲突', '左网格', '右网格', '接口延迟', '演出录制', '开始演奏'];
  let ok = true;
  for (const text of mustContainEnsemble) {
    const found = htmlEnsemble.includes(text);
    console.log(`${found ? 'PASS' : 'FAIL'}  ensemble render contains「${text}」`);
    if (!found) ok = false;
  }
  console.log('ensemble HTML length:', htmlEnsemble.length);

  (globalThis as any).window = { location: { search: '?mode=single' } };
  const htmlSingle = renderToString(createElement(App));
  for (const text of ['网格演化', '规则编辑', '声部映射', '节奏编排', '演出录制']) {
    const found = htmlSingle.includes(text);
    console.log(`${found ? 'PASS' : 'FAIL'}  single render contains「${text}」`);
    if (!found) ok = false;
  }
  // 切回合奏默认
  (globalThis as any).window = { location: { search: '' } };
  console.log(ok ? '\n✅ SSR 冒烟通过' : '\n❌ SSR 冒烟失败');
  process.exit(ok ? 0 : 1);
} finally {
  await vite.close();
}
