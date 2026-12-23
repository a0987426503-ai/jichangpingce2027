import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();
const PARENT = path.dirname(ROOT);
const DIST = path.join(ROOT, 'dist');
const SHOT_DIR = path.join(ROOT, 'qa-output/screenshots');
const OUT_DIR = path.join(ROOT, 'qa-output/visual-comparisons');
fs.mkdirSync(OUT_DIR, { recursive: true });

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
};

const toFileUrl = (p) => 'file:///' + path.resolve(p).replace(/\\/g, '/');

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
  }
  async open() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() {
    try {
      this.ws.close();
    } catch {}
  }
}

const launchChrome = async () => {
  const port = 9600 + Math.floor(Math.random() * 200);
  const userDataDir = path.join(ROOT, 'qa-output/.chrome-cmp-' + Date.now());
  fs.mkdirSync(userDataDir, { recursive: true });
  const proc = spawn(
    CHROME_PATH,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--allow-file-access-from-files',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  let wsUrl = null;
  for (let i = 0; i < 40; i += 1) {
    await wait(200);
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (r.ok) {
        const list = await r.json();
        const t = list.find((x) => x.type === 'page' && x.webSocketDebuggerUrl);
        if (t) {
          wsUrl = t.webSocketDebuggerUrl;
          break;
        }
      }
    } catch {}
  }
  if (!wsUrl) {
    proc.kill();
    throw new Error('Chrome CDP connect failed');
  }
  return { proc, wsUrl, userDataDir };
};

const evalJs = async (cdp, expr) => {
  const res = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.text);
  return res.result?.value;
};

const startServer = () =>
  new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let pn = decodeURIComponent(new URL(req.url || '/', 'http://127.0.0.1').pathname);
      if (pn.endsWith('/')) pn += 'index.html';
      const fp = path.join(DIST, pn.replace(/^\//, ''));
      if (!fs.existsSync(fp)) {
        res.writeHead(404);
        res.end('404');
        return;
      }
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      res.end(fs.readFileSync(fp));
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, baseUrl: `http://127.0.0.1:${srv.address().port}` }));
  });

const ensureFooterMobile = async (cdp) => {
  const target = path.join(SHOT_DIR, 'footer-mobile.png');
  const { srv, baseUrl } = await startServer();
  try {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await cdp.send('Page.navigate', { url: `${baseUrl}/` });
    for (let i = 0; i < 30; i += 1) {
      await wait(120);
      if ((await evalJs(cdp, 'document.readyState')) === 'complete') break;
    }
    await evalJs(cdp, 'window.scrollTo(0, document.body.scrollHeight)');
    await wait(250);
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(target, Buffer.from(shot.data, 'base64'));
    console.log('Captured footer-mobile.png');
  } finally {
    srv.close();
  }
};

const renderSheet = async (cdp, { outName, title, subtitle, columns, items, imgMaxHeight, viewportWidth }) => {
  const cardsHtml = items
    .map((it) => {
      if (!fs.existsSync(it.path)) {
        return `<div class="card missing"><div class="label${it.isOurs ? ' ours' : ''}">${it.label}</div><div class="sub">文件缺失: ${it.path}</div></div>`;
      }
      return `<div class="card${it.isOurs ? ' is-ours' : ''}">
        <div class="label${it.isOurs ? ' ours' : ''}">${it.label}</div>
        <div class="sub">${it.sub || ''}</div>
        <div class="img-box"><img src="${toFileUrl(it.path)}" alt="${it.label}" style="max-height:${imgMaxHeight}px;" /></div>
      </div>`;
    })
    .join('\n');

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 24px; background: #181a1f; color: #f4f4f6; font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif; }
  .head { margin-bottom: 18px; border-bottom: 2px solid #9E1B32; padding-bottom: 12px; }
  .head h1 { margin: 0 0 6px; font-size: 22px; }
  .head p { margin: 0; font-size: 13px; color: #c4c9d4; }
  .grid { display: grid; grid-template-columns: repeat(${columns}, minmax(0, 1fr)); gap: 14px; align-items: start; }
  .card { background: #24272f; border: 1px solid #383d48; border-radius: 6px; padding: 10px; }
  .card.is-ours { border: 2px solid #e14b67; background: #2c1e24; }
  .label { font-size: 13px; font-weight: 700; color: #ffffff; margin-bottom: 2px; }
  .label.ours { color: #ff8ea3; }
  .sub { font-size: 11px; color: #a7b0c0; margin-bottom: 8px; }
  .img-box { background: #0e1014; border: 1px solid #343944; border-radius: 4px; overflow: hidden; display: flex; justify-content: center; }
  .img-box img { display: block; width: 100%; height: auto; object-fit: cover; object-position: top; }
</style>
</head>
<body>
  <div class="head">
    <h1>${title}</h1>
    <p>${subtitle}</p>
  </div>
  <div class="grid">${cardsHtml}</div>
</body>
</html>`;

  const tmpHtml = path.join(OUT_DIR, `._tmp-${outName}.html`);
  fs.writeFileSync(tmpHtml, html, 'utf8');
  try {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: viewportWidth, height: 1000, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: toFileUrl(tmpHtml) });
    for (let i = 0; i < 40; i += 1) {
      await wait(150);
      const ready = await evalJs(
        cdp,
        `document.readyState === 'complete' && Array.from(document.images).every(img => img.complete && img.naturalWidth > 0)`,
      );
      if (ready) break;
    }
    const imgStatus = await evalJs(
      cdp,
      `({ total: document.images.length, ok: Array.from(document.images).filter(i => i.naturalWidth > 0).length, h: document.documentElement.scrollHeight })`,
    );
    const clipHeight = Math.min(imgStatus.h, 8000);
    const shot = await cdp.send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: true,
      clip: { x: 0, y: 0, width: viewportWidth, height: clipHeight, scale: 1 },
    });
    const outPath = path.join(OUT_DIR, outName);
    fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
    console.log(`Rendered ${outName}: imgs=${imgStatus.ok}/${imgStatus.total} height=${clipHeight}px bytes=${fs.statSync(outPath).size}`);
    return { outName, imgsOk: imgStatus.ok, imgsTotal: imgStatus.total, width: viewportWidth, height: clipHeight, bytes: fs.statSync(outPath).size };
  } finally {
    if (fs.existsSync(tmpHtml)) fs.unlinkSync(tmpHtml);
  }
};

async function main() {
  const { proc, wsUrl, userDataDir } = await launchChrome();
  const cdp = new CdpClient(wsUrl);
  await cdp.open();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  try {
    await ensureFooterMobile(cdp);

    const HS = path.join(PARENT, 'haoyongjiedian.sbs/qa/artifacts/historical-screenshots');
    const HY = path.join(PARENT, 'haoyongjiedian.sbs/qa/artifacts/acceptance-22fe5e5/screenshots');
    const JB = path.join(PARENT, '2027jiedianbang.ink/qa-output/screenshots');
    const JD = path.join(PARENT, 'jiedianceshi2027.homes/qa/artifacts/screenshots');
    const KT = path.join(PARENT, 'kexuetizi2027.click/qa/screenshots');
    const JJ = path.join(PARENT, 'jichangjiasu2027.homes/TASK01-W/screenshots');

    // Sheet 1: Home Desktop vs ALL 11 reference sites (3 cols x 4 rows = 12 cards)
    const homeDesktopItems = [
      { label: '★ 本站：机场测评2027 (jichangpingce2027.click)', sub: '1440×900 · 素釉绯印 #F9F7F8 / #9E1B32 · 居中声明 + 水平条形榜', path: path.join(SHOT_DIR, 'home-desktop.png'), isOurs: true },
      { label: '#1 指纹最接近：jichangjiasu2027.homes (7.74%)', sub: '1440×900 · 复用 haoyongjiedian historical-screenshots', path: path.join(HS, 'jichangjiasu2027.homes-desktop.png') },
      { label: '#2 tizituijian2027.mom (6.48%)', sub: '1440×900 · 复用 haoyongjiedian historical-screenshots', path: path.join(HS, 'tizituijian2027.mom-desktop.png') },
      { label: '#3 2027jiedianbang.ink (6.29%)', sub: '1440×900 · 最新规则参考站 · 40/60 分栏', path: path.join(JB, 'home-desktop.png') },
      { label: '#4 haoyongjiedian.sbs (5.70%)', sub: '1440×900 · 青瓷翠双层顶栏 + 右侧大卡', path: path.join(HY, 'desktop-1440-home.png') },
      { label: '#5 tizijiasu2027.top (5.25%)', sub: '1440×900 · 复用 haoyongjiedian historical-screenshots', path: path.join(HS, 'tizijiasu2027.top-desktop.png') },
      { label: '#6 kexuetizi2027.click (4.62%)', sub: '1440×900 · 紫罗兰实验室风', path: path.join(HS, 'kexuetizi2027.click-desktop.png') },
      { label: '#7 jichangpaihang2027.blog (4.26%)', sub: '1440×900 · 复用 haoyongjiedian historical-screenshots', path: path.join(HS, 'jichangpaihang2027.blog-desktop.png') },
      { label: '#8 2027jiediantuijian.mom (3.71%)', sub: '1440×900 · 反共同模板样本', path: path.join(HS, '2027jiediantuijian.mom-desktop.png') },
      { label: '#9 jiedianceshi2027.homes (3.43%)', sub: '1440×900 · 反共同模板样本', path: path.join(HS, 'jiedianceshi2027.homes-desktop.png') },
      { label: '#10 tizidaquan2027.top (2.22%)', sub: '1440×900 · 反共同模板样本', path: path.join(HS, 'tizidaquan2027.top-desktop.png') },
      { label: '#11 jichangcc2027.click (1.04%)', sub: '1440×900 · 早期第一站', path: path.join(HS, 'jichangcc2027.click-desktop.png') },
    ];

    // Sheet 2: Home Mobile vs ALL 11 reference sites (4 cols x 3 rows = 12 cards)
    const homeMobileItems = [
      { label: '★ 本站：机场测评2027 (移动端)', sub: '390×844 · 单行紧凑头 + 居中声明', path: path.join(SHOT_DIR, 'home-mobile.png'), isOurs: true },
      { label: 'jichangjiasu2027.homes (7.74%)', sub: '390×844 · 历史截图复用', path: path.join(HS, 'jichangjiasu2027.homes-mobile.png') },
      { label: 'tizituijian2027.mom (6.48%)', sub: '390×844 · 历史截图复用', path: path.join(HS, 'tizituijian2027.mom-mobile.png') },
      { label: '2027jiedianbang.ink (6.29%)', sub: '390×844 · 最新规则参考站', path: path.join(JB, 'home-mobile.png') },
      { label: 'haoyongjiedian.sbs (5.70%)', sub: '390×844 · 青瓷翠双层顶栏', path: path.join(HY, 'mobile-390-home.png') },
      { label: 'tizijiasu2027.top (5.25%)', sub: '390×844 · 历史截图复用', path: path.join(HS, 'tizijiasu2027.top-mobile.png') },
      { label: 'kexuetizi2027.click (4.62%)', sub: '390×844 · 历史截图复用', path: path.join(HS, 'kexuetizi2027.click-mobile.png') },
      { label: 'jichangpaihang2027.blog (4.26%)', sub: '390×844 · 历史截图复用', path: path.join(HS, 'jichangpaihang2027.blog-mobile.png') },
      { label: '2027jiediantuijian.mom (3.71%)', sub: '390×844 · 历史截图复用', path: path.join(HS, '2027jiediantuijian.mom-mobile.png') },
      { label: 'jiedianceshi2027.homes (3.43%)', sub: '390×844 · 历史截图复用', path: path.join(HS, 'jiedianceshi2027.homes-mobile.png') },
      { label: 'tizidaquan2027.top (2.22%)', sub: '390×844 · 历史截图复用', path: path.join(HS, 'tizidaquan2027.top-mobile.png') },
      { label: 'jichangcc2027.click (1.04%)', sub: '390×844 · 历史截图复用', path: path.join(HS, 'jichangcc2027.click-mobile.png') },
    ];

    // Sheet 3: Other 6 pages Desktop side-by-side (3 cols x 6 rows = 18 cards)
    const pagesDesktopItems = [
      { label: '★ 本站 · 排行榜 (/rankings/)', sub: '机场测评2027 · 统一水平条', path: path.join(SHOT_DIR, 'rankings-desktop.png'), isOurs: true },
      { label: '对照 · 2027jiedianbang.ink 排行榜', sub: '冷矿灰数据表', path: path.join(JB, 'rankings-desktop.png') },
      { label: '对照 · haoyongjiedian.sbs 排行榜', sub: '青瓷翠梯队表', path: path.join(HY, 'desktop-1440-rankings.png') },

      { label: '★ 本站 · 品牌档案 (/brands/huanqiuti/)', sub: '机场测评2027 · 300px 左参数 + 右正文套餐问答', path: path.join(SHOT_DIR, 'brand-huanqiuti-desktop.png'), isOurs: true },
      { label: '对照 · 2027jiedianbang.ink 品牌档案', sub: '普鲁士青蓝档案', path: path.join(JB, 'huanqiuti-desktop.png') },
      { label: '对照 · kexuetizi2027.click 品牌档案', sub: '紫罗兰实验室档案', path: path.join(KT, 'brand-huanqiuti-desktop-1440.png') },

      { label: '★ 本站 · 文章目录 (/articles/)', sub: '机场测评2027 · 六大专题三列卡', path: path.join(SHOT_DIR, 'articles-desktop.png'), isOurs: true },
      { label: '对照 · 2027jiedianbang.ink 文章目录', sub: '参考站文章目录', path: path.join(JB, 'articles-desktop.png') },
      { label: '对照 · haoyongjiedian.sbs 文章目录', sub: '参考站文章目录', path: path.join(HY, 'desktop-1440-articles.png') },

      { label: '★ 本站 · FAQ 中心 (/faq/)', sub: '机场测评2027 · 212 条筛选展开', path: path.join(SHOT_DIR, 'faq-desktop.png'), isOurs: true },
      { label: '对照 · 2027jiedianbang.ink FAQ 中心', sub: '参考站问答中心', path: path.join(JB, 'faq-desktop.png') },
      { label: '对照 · jiedianceshi2027.homes FAQ 中心', sub: '反共同模板样本 FAQ', path: path.join(JD, '09-faq-hub-desktop.png') },

      { label: '★ 本站 · 资费索引 (/plans/)', sub: '机场测评2027 · 78 档账本', path: path.join(SHOT_DIR, 'plans-desktop.png'), isOurs: true },
      { label: '对照 · 2027jiedianbang.ink 资费索引', sub: '参考站资费账本', path: path.join(JB, 'plans-desktop.png') },
      { label: '对照 · haoyongjiedian.sbs 资费索引', sub: '参考站套餐索引', path: path.join(HY, 'desktop-1440-plans.png') },

      { label: '★ 本站 · 页脚 (Desktop)', sub: '机场测评2027 · 7 列深绛炭 #1D161E', path: path.join(SHOT_DIR, 'footer-desktop.png'), isOurs: true },
      { label: '对照 · 2027jiedianbang.ink 页脚', sub: '8 列深蓝图石板', path: path.join(JB, 'footer-desktop.png') },
      { label: '对照 · haoyongjiedian.sbs 页脚', sub: '7 列深青炭', path: path.join(HY, 'desktop-1440-footer.png') },
    ];

    // Sheet 4: Other 6 pages Mobile side-by-side (3 cols x 6 rows = 18 cards)
    const pagesMobileItems = [
      { label: '★ 本站 · 排行榜 (390×844)', sub: '机场测评2027', path: path.join(SHOT_DIR, 'rankings-mobile.png'), isOurs: true },
      { label: '对照 · 2027jiedianbang.ink 排行榜', sub: '移动端', path: path.join(JB, 'rankings-mobile.png') },
      { label: '对照 · jichangjiasu2027.homes 排行榜', sub: '指纹最近站移动端', path: path.join(JJ, 'mobile-rankings-390.png') },

      { label: '★ 本站 · 品牌档案 (390×844)', sub: '机场测评2027', path: path.join(SHOT_DIR, 'brand-huanqiuti-mobile.png'), isOurs: true },
      { label: '对照 · 2027jiedianbang.ink 品牌档案', sub: '移动端', path: path.join(JB, 'huanqiuti-mobile.png') },
      { label: '对照 · kexuetizi2027.click 品牌档案', sub: '移动端', path: path.join(KT, 'brand-huanqiuti-mobile-390.png') },

      { label: '★ 本站 · 文章目录 (390×844)', sub: '机场测评2027', path: path.join(SHOT_DIR, 'articles-mobile.png'), isOurs: true },
      { label: '对照 · 2027jiedianbang.ink 文章目录', sub: '移动端', path: path.join(JB, 'articles-mobile.png') },
      { label: '对照 · haoyongjiedian.sbs 文章目录', sub: '移动端', path: path.join(HY, 'mobile-390-articles.png') },

      { label: '★ 本站 · FAQ 中心 (390×844)', sub: '机场测评2027', path: path.join(SHOT_DIR, 'faq-mobile.png'), isOurs: true },
      { label: '对照 · 2027jiedianbang.ink FAQ 中心', sub: '移动端', path: path.join(JB, 'faq-mobile.png') },
      { label: '对照 · jiedianceshi2027.homes FAQ 中心', sub: '移动端', path: path.join(JD, '09-faq-hub-mobile.png') },

      { label: '★ 本站 · 资费索引 (390×844)', sub: '机场测评2027', path: path.join(SHOT_DIR, 'plans-mobile.png'), isOurs: true },
      { label: '对照 · 2027jiedianbang.ink 资费索引', sub: '移动端', path: path.join(JB, 'plans-mobile.png') },
      { label: '对照 · jiedianceshi2027.homes 套餐对比', sub: '移动端', path: path.join(JD, '05-plans-compare-mobile.png') },

      { label: '★ 本站 · 页脚 (390×844)', sub: '机场测评2027 · 移动堆叠', path: path.join(SHOT_DIR, 'footer-mobile.png'), isOurs: true },
      { label: '对照 · haoyongjiedian.sbs 页脚', sub: '移动端', path: path.join(HY, 'mobile-390-footer.png') },
      { label: '对照 · 本站移动菜单展开 (390×844)', sub: '验证独立文库/问答入口', path: path.join(SHOT_DIR, 'mobile-nav-open.png'), isOurs: true },
    ];

    const summary = [];
    summary.push(
      await renderSheet(cdp, {
        outName: '01-home-desktop-11refs.png',
        title: '机场测评2027 vs 11 个已登记历史参考站 — 桌面端首页并排对照图 (1440×900)',
        subtitle: 'TASK 01-VISUAL · 复用历史站点既有只读截图，按加权视觉指纹相似度由高到低排列',
        columns: 3,
        items: homeDesktopItems,
        imgMaxHeight: 340,
        viewportWidth: 1600,
      }),
    );
    summary.push(
      await renderSheet(cdp, {
        outName: '02-home-mobile-11refs.png',
        title: '机场测评2027 vs 11 个已登记历史参考站 — 移动端首页并排对照图 (390×844)',
        subtitle: 'TASK 01-VISUAL · 复用历史站点既有只读截图，核验移动端首屏与顶栏独立性',
        columns: 4,
        items: homeMobileItems,
        imgMaxHeight: 420,
        viewportWidth: 1400,
      }),
    );
    summary.push(
      await renderSheet(cdp, {
        outName: '03-pages-desktop-side-by-side.png',
        title: '机场测评2027 — 六类核心页面桌面端并排对照图（排行榜/品牌档案/文章目录/FAQ/资费索引/页脚）',
        subtitle: 'TASK 01-VISUAL · 对比已具备同类页面截图的代表性历史参考站',
        columns: 3,
        items: pagesDesktopItems,
        imgMaxHeight: 310,
        viewportWidth: 1600,
      }),
    );
    summary.push(
      await renderSheet(cdp, {
        outName: '04-pages-mobile-side-by-side.png',
        title: '机场测评2027 — 六类核心页面移动端并排对照图（排行榜/品牌档案/文章目录/FAQ/资费索引/页脚）',
        subtitle: 'TASK 01-VISUAL · 390×844 移动端布局与独立性复核',
        columns: 3,
        items: pagesMobileItems,
        imgMaxHeight: 370,
        viewportWidth: 1200,
      }),
    );

    fs.writeFileSync(path.join(OUT_DIR, 'comparisons-manifest.json'), JSON.stringify({ generatedAt: new Date().toISOString(), sheets: summary }, null, 2));
    console.log('ALL_COMPARISONS_GENERATED');
  } finally {
    cdp.close();
    proc.kill();
    await wait(300);
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {}
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
