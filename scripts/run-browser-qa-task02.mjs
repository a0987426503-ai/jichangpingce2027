import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'qa-output/task02');
const SHOT_DIR = path.join(OUT, 'screenshots');
fs.mkdirSync(SHOT_DIR, { recursive: true });

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
if (!fs.existsSync(CHROME_PATH)) {
  console.error('Chrome executable not found at', CHROME_PATH);
  process.exit(1);
}

const defaultSecHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.wasm': 'application/wasm',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

const startServer = () =>
  new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let p = decodeURIComponent(reqUrl.pathname);
      if (p.endsWith('/')) p += 'index.html';
      let fp = path.join(DIST, p.replace(/^\//, ''));
      if (!fp.startsWith(DIST)) { res.writeHead(403); res.end(); return; }
      if (fs.existsSync(fp) && fs.statSync(fp).isDirectory()) fp = path.join(fp, 'index.html');
      if (!fs.existsSync(fp)) {
        res.writeHead(404, { ...defaultSecHeaders, 'Content-Type': 'text/html; charset=utf-8' });
        res.end(fs.readFileSync(path.join(DIST, '404.html')));
        return;
      }
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { ...defaultSecHeaders, 'Content-Type': MIME[ext] || 'application/octet-stream' });
      res.end(fs.readFileSync(fp));
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}` }));
  });

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.events = [];
  }
  async open() {
    await new Promise((res, rej) => {
      this.ws.addEventListener('open', res, { once: true });
      this.ws.addEventListener('error', rej, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) this.events.push(msg);
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() { try { this.ws.close(); } catch {} }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const evalJs = async (cdp, expr) => {
  const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  return r.result?.value;
};

const articleSlugs = [
  'annual-monthly-price-trap',
  'shared-pool-vs-monthly-reset',
  'first-time-monthly-trial-checklist',
  'onetime-backup-traffic-guide',
  'single-gb-cost-blind-spots',
  'vless-vs-trojan-device-compatibility',
  'subscription-import-troubleshooting',
  'budget-tier-30-yuan-comparison',
  'coupon-code-checkout-verification',
  'high-traffic-family-upgrade-strategy',
];

const routesToCheck = [
  '/',
  '/articles/',
  ...articleSlugs.map((s) => `/articles/${s}/`),
  '/faq/',
  '/search/',
];

const viewports = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
  { width: 320, height: 640 },
];

const screenshotTargets = [
  { route: '/articles/', name: 'articles-index' },
  { route: '/articles/annual-monthly-price-trap/', name: 'article-001' },
  { route: '/articles/high-traffic-family-upgrade-strategy/', name: 'article-010' },
  { route: '/faq/', name: 'faq-312' },
];

const main = async () => {
  const { server, baseUrl } = await startServer();
  const port = 9422 + Math.floor(Math.random() * 400);
  const userDataDir = path.join(ROOT, 'qa-output/.chrome-tmp-t02-' + Date.now());
  fs.mkdirSync(userDataDir, { recursive: true });
  const proc = spawn(
    CHROME_PATH,
    ['--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage', `--remote-debugging-port=${port}`, `--user-data-dir=${userDataDir}`, 'about:blank'],
    { stdio: 'ignore' },
  );

  let cdp = null;
  try {
    let wsUrl = null;
    for (let i = 0; i < 40; i += 1) {
      await wait(250);
      try {
        const r = await fetch(`http://127.0.0.1:${port}/json/list`);
        if (r.ok) {
          const list = await r.json();
          const t = list.find((x) => x.type === 'page' && x.webSocketDebuggerUrl);
          if (t) { wsUrl = t.webSocketDebuggerUrl; break; }
        }
      } catch {}
    }
    if (!wsUrl) throw new Error('Chrome CDP connect failed');
    cdp = new CdpClient(wsUrl);
    await cdp.open();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');

    const overflowIssues = [];
    const consoleErrors = [];
    const exceptions = [];
    const cspErrors = [];

    for (const route of routesToCheck) {
      for (const vp of viewports) {
        cdp.events.length = 0;
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: vp.width <= 430 });
        await cdp.send('Page.navigate', { url: baseUrl + route });
        await wait(220);

        const overflow = await evalJs(cdp, 'document.documentElement.scrollWidth - window.innerWidth');
        if (typeof overflow === 'number' && overflow > 1) {
          overflowIssues.push({ route, viewport: `${vp.width}x${vp.height}`, overflow });
        }

        for (const ev of cdp.events) {
          if (ev.method === 'Runtime.exceptionThrown') exceptions.push({ route, msg: ev.params.exceptionDetails?.text });
          if (ev.method === 'Log.entryAdded' && ev.params.entry?.level === 'error') {
            const txt = String(ev.params.entry?.text || '');
            if (txt.toLowerCase().includes('content security policy')) cspErrors.push({ route, txt });
            else consoleErrors.push({ route, txt });
          }
        }

        const st = screenshotTargets.find((x) => x.route === route);
        if (st && (vp.width === 1440 || vp.width === 390)) {
          const tag = vp.width === 1440 ? 'desktop' : 'mobile';
          const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
          fs.writeFileSync(path.join(SHOT_DIR, `${st.name}-${tag}.png`), Buffer.from(shot.data, 'base64'));
        }
      }
    }

    // Functional checks
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: baseUrl + '/articles/' });
    await wait(250);
    const artFilterCheck = await evalJs(cdp, `(() => {
      const total = document.querySelectorAll('#art-grid .jcpc-article-card').length;
      const sel = document.getElementById('art-topic');
      sel.value = 'pricing-cycles';
      sel.dispatchEvent(new Event('change'));
      const shown = Array.from(document.querySelectorAll('#art-grid .jcpc-article-card')).filter(el => el.style.display !== 'none').length;
      return { total, pricingCyclesShown: shown };
    })()`);

    await cdp.send('Page.navigate', { url: baseUrl + '/faq/' });
    await wait(250);
    const faqFilterCheck = await evalJs(cdp, `(() => {
      const total = document.querySelectorAll('#fq-container .jcpc-faq-item').length;
      const sel = document.getElementById('fq-brand');
      sel.value = 'article';
      sel.dispatchEvent(new Event('change'));
      const articleShown = Array.from(document.querySelectorAll('#fq-container .jcpc-faq-item')).filter(el => el.style.display !== 'none').length;
      return { total, articleShown };
    })()`);

    await cdp.send('Page.navigate', { url: baseUrl + '/search/' });
    await wait(450);
    const searchCheck = await evalJs(cdp, `(async () => {
      const input = document.querySelector('.pagefind-ui__search-input');
      if (!input) return { ok: false, reason: 'no-input' };
      input.value = '年付月均';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => setTimeout(r, 700));
      const results = document.querySelectorAll('.pagefind-ui__result').length;
      return { ok: results > 0, results };
    })()`);

    const pass =
      overflowIssues.length === 0 &&
      consoleErrors.length === 0 &&
      exceptions.length === 0 &&
      cspErrors.length === 0 &&
      artFilterCheck.total === 10 &&
      artFilterCheck.pricingCyclesShown === 3 &&
      faqFilterCheck.total === 312 &&
      faqFilterCheck.articleShown === 100 &&
      searchCheck.ok;

    const report = {
      generatedAt: new Date().toISOString(),
      pass,
      routesChecked: routesToCheck.length,
      viewports: viewports.map((v) => `${v.width}x${v.height}`),
      overflowIssues,
      consoleErrors,
      exceptions,
      cspErrors,
      functionalChecks: { artFilterCheck, faqFilterCheck, searchCheck },
      screenshots: fs.readdirSync(SHOT_DIR).sort(),
    };
    fs.writeFileSync(path.join(OUT, 'browser-qa-task02.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    if (!pass) process.exit(1);
  } finally {
    if (cdp) cdp.close();
    proc.kill();
    server.close();
    await wait(300);
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
};

main().catch((err) => { console.error(err); process.exit(1); });
