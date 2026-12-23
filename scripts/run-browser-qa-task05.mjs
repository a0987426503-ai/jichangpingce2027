import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'qa-output/task05');
const SHOT_DIR = path.join(OUT, 'screenshots');
fs.mkdirSync(SHOT_DIR, { recursive: true });

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
if (!fs.existsSync(CHROME_PATH)) { console.error('Chrome not found'); process.exit(1); }

const secHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
};
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };

const startServer = () => new Promise((res) => {
  const s = http.createServer((req, rsp) => {
    let p = decodeURIComponent(new URL(req.url || '/', 'http://127.0.0.1').pathname);
    if (p.endsWith('/')) p += 'index.html';
    let fp = path.join(DIST, p.replace(/^\//, ''));
    if (!fp.startsWith(DIST)) { rsp.writeHead(403); rsp.end(); return; }
    if (fs.existsSync(fp) && fs.statSync(fp).isDirectory()) fp = path.join(fp, 'index.html');
    if (!fs.existsSync(fp)) { rsp.writeHead(404, { ...secHeaders, 'Content-Type': 'text/html; charset=utf-8' }); rsp.end(fs.readFileSync(path.join(DIST, '404.html'))); return; }
    rsp.writeHead(200, { ...secHeaders, 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
    rsp.end(fs.readFileSync(fp));
  });
  s.listen(0, '127.0.0.1', () => res({ server: s, baseUrl: `http://127.0.0.1:${s.address().port}` }));
});

class Cdp {
  constructor(url) { this.ws = new WebSocket(url); this.id = 0; this.pending = new Map(); this.events = []; }
  async open() {
    await new Promise((res, rej) => { this.ws.addEventListener('open', res, { once: true }); this.ws.addEventListener('error', rej, { once: true }); });
    this.ws.addEventListener('message', (ev) => {
      const m = JSON.parse(String(ev.data));
      if (m.id && this.pending.has(m.id)) { const p = this.pending.get(m.id); this.pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
      else if (m.method) this.events.push(m);
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })); });
  }
  close() { try { this.ws.close(); } catch {} }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const evalJs = async (cdp, expr) => (await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.value;

const routes = [
  '/',
  '/articles/',
  '/faq/',
  '/search/',
  '/articles/international-flight-wifi-and-proxy-limits/',
  '/articles/nas-docker-download-bypass-rules/',
  '/articles/dns-resolution-basics-for-proxy-users/',
  '/articles/mtu-fragmentation-and-packet-loss/',
  '/articles/voice-chat-discord-teams-jitter-tips/',
  '/articles/local-network-compliance-and-boundaries/',
  '/articles/academic-research-paper-download-habits/',
  '/articles/git-ssh-vs-https-over-proxy-guide/',
  '/articles/how-to-build-personal-speed-log/',
  '/articles/long-term-exit-and-migration-playbook/',
];
const viewports = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
  { width: 320, height: 640 },
];
const shots = [
  { route: '/', name: 'home' },
  { route: '/articles/', name: 'articles-150' },
  { route: '/faq/', name: 'faq-1712' },
  { route: '/articles/international-flight-wifi-and-proxy-limits/', name: 'article-101' },
  { route: '/articles/voice-chat-discord-teams-jitter-tips/', name: 'article-121' },
  { route: '/articles/long-term-exit-and-migration-playbook/', name: 'article-150' },
];

const main = async () => {
  const { server, baseUrl } = await startServer();
  const port = 9822 + Math.floor(Math.random() * 200);
  const tmp = path.join(ROOT, 'qa-output/.chrome-tmp-t05-' + Date.now());
  fs.mkdirSync(tmp, { recursive: true });
  const proc = spawn(CHROME_PATH, ['--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage', `--remote-debugging-port=${port}`, `--user-data-dir=${tmp}`, 'about:blank'], { stdio: 'ignore' });
  let cdp = null;
  try {
    let wsUrl = null;
    for (let i = 0; i < 40; i++) {
      await wait(250);
      try { const r = await fetch(`http://127.0.0.1:${port}/json/list`); if (r.ok) { const t = (await r.json()).find((x) => x.type === 'page' && x.webSocketDebuggerUrl); if (t) { wsUrl = t.webSocketDebuggerUrl; break; } } } catch {}
    }
    if (!wsUrl) throw new Error('Chrome CDP connect failed');
    cdp = new Cdp(wsUrl);
    await cdp.open();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');

    const overflowIssues = [], consoleErrors = [], exceptions = [], cspErrors = [];
    for (const route of routes) {
      for (const vp of viewports) {
        cdp.events.length = 0;
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: vp.width <= 430 });
        await cdp.send('Page.navigate', { url: baseUrl + route });
        await wait(220);
        const ov = await evalJs(cdp, 'document.documentElement.scrollWidth - window.innerWidth');
        if (typeof ov === 'number' && ov > 1) overflowIssues.push({ route, vp: `${vp.width}x${vp.height}`, ov });
        for (const ev of cdp.events) {
          if (ev.method === 'Runtime.exceptionThrown') exceptions.push({ route, msg: ev.params.exceptionDetails?.text });
          if (ev.method === 'Log.entryAdded' && ev.params.entry?.level === 'error') {
            const txt = String(ev.params.entry?.text || '');
            if (txt.toLowerCase().includes('content security policy')) cspErrors.push({ route, txt });
            else consoleErrors.push({ route, txt });
          }
        }
        const st = shots.find((x) => x.route === route);
        if (st && (vp.width === 1440 || vp.width === 390)) {
          const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
          fs.writeFileSync(path.join(SHOT_DIR, `${st.name}-${vp.width === 1440 ? 'desktop' : 'mobile'}.png`), Buffer.from(shot.data, 'base64'));
        }
      }
    }

    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: baseUrl + '/articles/' });
    await wait(300);
    const artCheck = await evalJs(cdp, `(() => ({ total: document.querySelectorAll('#art-grid .jcpc-article-card').length, clientGuides: document.querySelectorAll('#art-grid .jcpc-article-card[data-art-topic="client-guides"]').length }))()`);

    await cdp.send('Page.navigate', { url: baseUrl + '/faq/' });
    await wait(500);
    const faqCheck = await evalJs(cdp, `(() => {
      const total = document.querySelectorAll('#fq-container .jcpc-faq-item').length;
      const sel = document.getElementById('fq-brand');
      sel.value = 'article'; sel.dispatchEvent(new Event('change'));
      const articleShown = Array.from(document.querySelectorAll('#fq-container .jcpc-faq-item')).filter(el => el.style.display !== 'none').length;
      return { total, articleShown };
    })()`);

    await cdp.send('Page.navigate', { url: baseUrl + '/search/' });
    await wait(450);
    const searchCheck = await evalJs(cdp, `(async () => {
      const inp = document.querySelector('.pagefind-ui__search-input');
      if (!inp) return { ok: false };
      inp.value = 'Docker'; inp.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => setTimeout(r, 800));
      return { ok: document.querySelectorAll('.pagefind-ui__result').length > 0, results: document.querySelectorAll('.pagefind-ui__result').length };
    })()`);

    const pass = overflowIssues.length === 0 && consoleErrors.length === 0 && exceptions.length === 0 && cspErrors.length === 0 && artCheck.total === 150 && faqCheck.total === 1712 && faqCheck.articleShown === 1500 && searchCheck.ok;
    const report = { generatedAt: new Date().toISOString(), pass, routesChecked: routes.length, viewports: viewports.map((v) => `${v.width}x${v.height}`), overflowIssues, consoleErrors, exceptions, cspErrors, functionalChecks: { artCheck, faqCheck, searchCheck }, screenshots: fs.readdirSync(SHOT_DIR).sort() };
    fs.writeFileSync(path.join(OUT, 'browser-qa-task05.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    if (!pass) process.exit(1);
  } finally {
    if (cdp) cdp.close();
    proc.kill();
    server.close();
    await wait(300);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
};
main().catch((e) => { console.error(e); process.exit(1); });
