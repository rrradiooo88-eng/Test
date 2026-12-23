// 점검용: 지정한 시각의 화면을 캡처한다.  node tools/shot.mjs out.png "query" [w h]
const { chromium } = require('playwright');
(async () => {
const [out, query = '', w = '1280', h = '720'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[' + m.type() + ']', m.text().slice(0, 400)); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 600)));
const qs = query.split('|');
await page.goto('http://localhost:8765/' + (process.env.PAGE || 'index.html') + '?' + qs[0]);
await page.waitForFunction('window.__ready===true', null, { timeout: 180000 });
for (let i = 0; i < qs.length; i++) {
  if (i > 0) await page.evaluate((q) => window.__goto(q), qs[i]);
  await page.evaluate(() => window.__frame());
  await page.waitForTimeout(150);
  const name = qs.length > 1 ? out.replace('.png', `_${i}.png`) : out;
  await page.screenshot({ path: name });
}
await browser.close();
})();
