import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const SHOT_DIR = path.join(ROOT, 'qa-output/screenshots');
fs.mkdirSync(SHOT_DIR, { recursive: true });

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
if (!fs.existsSync(CHROME_PATH)) {
  console.error('Chrome executable not found at', CHROME_PATH);
  process.exit(1);
}

// Parse _headers for CSP & security headers simulation
const headersFile = path.join(ROOT, 'public/_headers');
const defaultSecHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
};
if (fs.existsSync(headersFile)) {
  const txt = fs.readFileSync(headersFile, 'utf8');
  let inGlobal = false;
  for (const rawLine of txt.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line === '/*') {
      inGlobal = true;
      continue;
    }
    if (line.startsWith('/')) {
      inGlobal = false;
      continue;
    }
    if (inGlobal && line.includes(':')) {
      const idx = line.indexOf(':');
      const k = line.slice(0, idx).trim();
      const v = line.slice(idx + 1).trim();
      if (k !== 'Cache-Control') defaultSecHeaders[k] = v;
    }
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.wasm': 'application/wasm',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.pf_meta': 'application/octet-stream',
  '.pf_index': 'application/octet-stream',
  '.pf_fragment': 'application/octet-stream',
  '.pf_filter': 'application/octet-stream',
  '.pagefind': 'application/octet-stream',
};

const startStaticServer = () =>
  new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let pathname = decodeURIComponent(reqUrl.pathname);
      if (pathname.endsWith('/')) pathname += 'index.html';
      let filePath = path.join(DIST, pathname.replace(/^\//, ''));
      if (!filePath.startsWith(DIST)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      }
      if (!fs.existsSync(filePath)) {
        const f404 = path.join(DIST, '404.html');
        res.writeHead(404, { ...defaultSecHeaders, 'Content-Type': 'text/html; charset=utf-8' });
        res.end(fs.existsSync(f404) ? fs.readFileSync(f404) : 'Not Found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        ...defaultSecHeaders,
        'Content-Type': MIME[ext] || 'application/octet-stream',
      });
      res.end(fs.readFileSync(filePath));
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });

const collectRoutes = () => {
  const routes = [];
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.name === 'index.html') {
        const rel = path.relative(DIST, full).replace(/\\/g, '/');
        routes.push(rel === 'index.html' ? '/' : '/' + rel.replace(/index\.html$/, ''));
      }
    }
  };
  walk(DIST);
  return routes.sort();
};

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.events = [];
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
      } else if (msg.method) {
        this.events.push(msg);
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

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const launchChrome = async () => {
  const port = 9222 + Math.floor(Math.random() * 500);
  const userDataDir = path.join(ROOT, 'qa-output/.chrome-tmp-' + Date.now());
  fs.mkdirSync(userDataDir, { recursive: true });
  const proc = spawn(
    CHROME_PATH,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  let wsUrl = null;
  for (let i = 0; i < 40; i += 1) {
    await wait(250);
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (r.ok) {
        const list = await r.json();
        const pageTarget = list.find((x) => x.type === 'page' && x.webSocketDebuggerUrl);
        if (pageTarget) {
          wsUrl = pageTarget.webSocketDebuggerUrl;
          break;
        }
      }
    } catch {}
  }
  if (!wsUrl) {
    proc.kill();
    throw new Error('Failed to connect to headless Chrome CDP');
  }
  return { proc, wsUrl, userDataDir };
};

const VIEWPORTS = [
  { width: 320, height: 640 },
  { width: 375, height: 812 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];

const KEY_ROUTES_ALL_VP = [
  '/',
  '/rankings/',
  '/plans/',
  '/brands/',
  '/brands/huanqiuti/',
  '/brands/dalaoyun/',
  '/articles/',
  '/faq/',
  '/compare/',
  '/tools/',
  '/search/',
  '/methodology/',
  '/disclosure/',
];

const SHOT_TARGETS = [
  { route: '/', name: 'home' },
  { route: '/rankings/', name: 'rankings' },
  { route: '/plans/', name: 'plans' },
  { route: '/brands/huanqiuti/', name: 'brand-huanqiuti' },
  { route: '/brands/dalaoyun/', name: 'brand-dalaoyun' },
  { route: '/articles/', name: 'articles' },
  { route: '/faq/', name: 'faq' },
  { route: '/compare/', name: 'compare' },
  { route: '/tools/', name: 'tools' },
  { route: '/search/', name: 'search' },
];

const evalJs = async (cdp, expression) => {
  const res = await cdp.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (res.exceptionDetails) {
    throw new Error(`JS Exception: ${res.exceptionDetails.text}`);
  }
  return res.result?.value;
};

const waitLoaded = async (cdp, url) => {
  cdp.events.length = 0;
  await cdp.send('Page.navigate', { url });
  for (let i = 0; i < 40; i += 1) {
    await wait(120);
    const rs = await evalJs(cdp, 'document.readyState');
    if (rs === 'complete') break;
  }
  await wait(200);
};

async function main() {
  const { server, baseUrl } = await startStaticServer();
  const { proc, wsUrl, userDataDir } = await launchChrome();
  const cdp = new CdpClient(wsUrl);
  await cdp.open();

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const cspViolations = [];
  const overflowIssues = [];
  const h1Issues = [];
  const navIssues = [];
  const screenshots = [];
  const interactions = [];

  try {
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Network.enable');

    const allRoutes = collectRoutes();

    // 1. All routes smoke + H1 visibility + 1440x900 + 320x640 check
    for (const route of allRoutes) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
      await waitLoaded(cdp, `${baseUrl}${route}`);

      for (const ev of cdp.events) {
        if (ev.method === 'Runtime.exceptionThrown') {
          pageErrors.push({ route, detail: ev.params?.exceptionDetails?.text });
        } else if (ev.method === 'Log.entryAdded' && ev.params?.entry?.level === 'error') {
          const t = ev.params.entry.text || '';
          if (/content security policy|csp/i.test(t)) cspViolations.push({ route, text: t });
          else consoleErrors.push({ route, text: t });
        } else if (ev.method === 'Network.loadingFailed') {
          failedRequests.push({ route, errorText: ev.params?.errorText });
        }
      }

      const info = await evalJs(
        cdp,
        `(() => {
          const h1s = Array.from(document.querySelectorAll('h1'));
          const h1 = h1s[0];
          const rect = h1 ? h1.getBoundingClientRect() : null;
          const style = h1 ? getComputedStyle(h1) : null;
          const h1Visible = !!(h1 && rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity) > 0);
          const overflow1440 = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
          const navLinks = Array.from(document.querySelectorAll('header .jcpc-nav-desktop a')).map(a => a.textContent.trim());
          return { h1Count: h1s.length, h1Text: h1 ? h1.textContent.trim() : '', h1Visible, overflow1440, navLinks };
        })()`,
      );
      if (info.h1Count !== 1 || !info.h1Visible || !info.h1Text) {
        h1Issues.push({ route, ...info });
      }
      if (info.overflow1440 > 0) {
        overflowIssues.push({ route, width: 1440, overflowPx: info.overflow1440 });
      }
      if (route === '/') {
        const hasArticles = info.navLinks.includes('测评文库');
        const hasFaq = info.navLinks.includes('常见问答');
        if (!hasArticles || !hasFaq) navIssues.push({ type: 'desktop-missing-core-nav', navLinks: info.navLinks });
      }

      // 320px narrow check on every route
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 1, mobile: true });
      await wait(120);
      const ov320 = await evalJs(cdp, 'Math.max(0, document.documentElement.scrollWidth - window.innerWidth)');
      if (ov320 > 0) {
        overflowIssues.push({ route, width: 320, overflowPx: ov320 });
      }
    }

    // 2. Full 8-viewport matrix on key routes
    let matrixChecks = 0;
    for (const route of KEY_ROUTES_ALL_VP) {
      for (const vp of VIEWPORTS) {
        await cdp.send('Emulation.setDeviceMetricsOverride', {
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: 1,
          mobile: vp.width < 768,
        });
        await waitLoaded(cdp, `${baseUrl}${route}`);
        const ov = await evalJs(cdp, 'Math.max(0, document.documentElement.scrollWidth - window.innerWidth)');
        matrixChecks += 1;
        if (ov > 0) overflowIssues.push({ route, width: vp.width, overflowPx: ov });
      }
    }

    // 3. Key desktop & mobile screenshots
    for (const target of SHOT_TARGETS) {
      for (const mode of [
        { label: 'desktop', width: 1440, height: 900, mobile: false },
        { label: 'mobile', width: 390, height: 844, mobile: true },
      ]) {
        await cdp.send('Emulation.setDeviceMetricsOverride', {
          width: mode.width,
          height: mode.height,
          deviceScaleFactor: 1,
          mobile: mode.mobile,
        });
        await waitLoaded(cdp, `${baseUrl}${target.route}`);
        const fname = `${target.name}-${mode.label}.png`;
        const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(SHOT_DIR, fname), Buffer.from(shot.data, 'base64'));
        screenshots.push({ file: fname, route: target.route, viewport: `${mode.width}x${mode.height}` });
      }
    }

    // Capture 320px home screenshot + footer desktop screenshot + mobile menu open
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 1, mobile: true });
    await waitLoaded(cdp, `${baseUrl}/`);
    const s320 = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SHOT_DIR, 'home-320px.png'), Buffer.from(s320.data, 'base64'));
    screenshots.push({ file: 'home-320px.png', route: '/', viewport: '320x640' });

    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await waitLoaded(cdp, `${baseUrl}/`);
    const mobileMenuOk = await evalJs(
      cdp,
      `(() => {
        const btn = document.getElementById('jcpc-menu-toggle');
        if (!btn) return { ok: false };
        btn.click();
        const drawer = document.getElementById('jcpc-mobile-nav');
        const links = Array.from(drawer.querySelectorAll('a')).map(a => a.textContent.trim().replace('→','').trim());
        const visible = !drawer.hasAttribute('hidden') && drawer.classList.contains('is-open');
        return { ok: visible && links.includes('测评文库') && links.includes('常见问答'), links, overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth) };
      })()`,
    );
    const sNav = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SHOT_DIR, 'mobile-nav-open.png'), Buffer.from(sNav.data, 'base64'));
    screenshots.push({ file: 'mobile-nav-open.png', route: '/', viewport: '390x844 (drawer open)' });
    interactions.push({ name: 'mobile-drawer-and-core-links', ...mobileMenuOk });
    if (!mobileMenuOk.ok) navIssues.push({ type: 'mobile-drawer-fail', detail: mobileMenuOk });

    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await waitLoaded(cdp, `${baseUrl}/`);
    await evalJs(cdp, 'window.scrollTo(0, document.body.scrollHeight)');
    await wait(250);
    const sFoot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SHOT_DIR, 'footer-desktop.png'), Buffer.from(sFoot.data, 'base64'));
    screenshots.push({ file: 'footer-desktop.png', route: '/ (footer)', viewport: '1440x900' });

    // 4. Functional interaction tests
    // 4a. Home tabs
    const homeTabOk = await evalJs(
      cdp,
      `(() => {
        const t = document.querySelector('[data-home-tab="annual"]');
        t.click();
        return document.querySelector('[data-home-panel="annual"]').classList.contains('is-active');
      })()`,
    );
    interactions.push({ name: 'home-billing-tab-switch', ok: Boolean(homeTabOk) });

    // 4b. Plans filter
    await waitLoaded(cdp, `${baseUrl}/plans/`);
    const planFilterOk = await evalJs(
      cdp,
      `(() => {
        const btn = document.querySelector('[data-plan-filter="onetime"]');
        btn.click();
        const visible = Array.from(document.querySelectorAll('#pl-body tr')).filter(r => r.style.display !== 'none').length;
        return visible > 0 && visible < 78;
      })()`,
    );
    interactions.push({ name: 'plans-cycle-filter', ok: Boolean(planFilterOk) });

    // 4c. FAQ filter
    await waitLoaded(cdp, `${baseUrl}/faq/`);
    const faqFilterOk = await evalJs(
      cdp,
      `(() => {
        const total = document.querySelectorAll('#fq-container .jcpc-faq-item').length;
        const input = document.getElementById('fq-search');
        input.value = 'HQ66';
        input.dispatchEvent(new Event('input'));
        const shown = Array.from(document.querySelectorAll('#fq-container .jcpc-faq-item')).filter(el => el.style.display !== 'none').length;
        return total === 212 && shown > 0 && shown < 212;
      })()`,
    );
    interactions.push({ name: 'faq-search-212', ok: Boolean(faqFilterOk) });

    // 4d. Tools calculator
    await waitLoaded(cdp, `${baseUrl}/tools/`);
    const calcOk = await evalJs(
      cdp,
      `(() => {
        const sel = document.getElementById('calc-cycle');
        sel.value = 'custom';
        sel.dispatchEvent(new Event('change'));
        document.getElementById('calc-price').value = '134';
        document.getElementById('calc-gb').value = '1024';
        document.getElementById('calc-gb').dispatchEvent(new Event('input'));
        const txt = document.getElementById('calc-result').textContent || '';
        return txt.includes('全年共用 1024GB') && txt.includes('¥11.17/月');
      })()`,
    );
    interactions.push({ name: 'tools-annual-shared-calc', ok: Boolean(calcOk) });

    // 4e. Pagefind WASM search under real CSP headers!
    await waitLoaded(cdp, `${baseUrl}/search/?q=环球梯`);
    await wait(1200);
    const pfEvents = cdp.events.filter((e) => e.method === 'Log.entryAdded' && e.params?.entry?.level === 'error');
    const pfResult = await evalJs(
      cdp,
      `(() => {
        const txt = document.getElementById('jcpc-pf-search')?.textContent || '';
        const count = document.querySelectorAll('.pagefind-ui__result').length;
        return { count, hasResultsText: txt.includes('环球梯') || count > 0 };
      })()`,
    );
    const pfCsp = pfEvents.filter((e) => /content security policy|wasm|compileerror/i.test(e.params?.entry?.text || ''));
    if (pfCsp.length > 0) cspViolations.push({ route: '/search/', detail: pfCsp });
    interactions.push({
      name: 'pagefind-wasm-under-csp',
      ok: pfResult.hasResultsText && pfCsp.length === 0,
      resultCount: pfResult.count,
      cspErrors: pfCsp.length,
    });

    const pass =
      consoleErrors.length === 0 &&
      pageErrors.length === 0 &&
      failedRequests.length === 0 &&
      cspViolations.length === 0 &&
      overflowIssues.length === 0 &&
      h1Issues.length === 0 &&
      navIssues.length === 0 &&
      interactions.every((i) => i.ok);

    const report = {
      generatedAt: new Date().toISOString(),
      mode: 'local-simulated-cloudflare-headers',
      baseUrlNote: '127.0.0.1 ephemeral preview simulating public/_headers CSP',
      routesTested: allRoutes.length,
      viewportMatrixChecks: matrixChecks,
      screenshotsCaptured: screenshots.length,
      screenshots,
      interactions,
      consoleErrors,
      pageErrors,
      failedRequests,
      cspViolations,
      overflowIssues,
      h1Issues,
      navIssues,
      pass,
    };

    fs.writeFileSync(path.join(ROOT, 'qa-output/browser-qa.json'), JSON.stringify(report, null, 2));
    console.log(
      `run-browser-qa: ${pass ? 'PASS' : 'FAIL'} | routes=${allRoutes.length} matrix=${matrixChecks} shots=${screenshots.length} overflow=${overflowIssues.length} csp=${cspViolations.length} console=${consoleErrors.length}`,
    );
    if (!pass) {
      console.error(JSON.stringify({ consoleErrors, pageErrors, failedRequests, cspViolations, overflowIssues, h1Issues, navIssues, interactions }, null, 2));
      process.exitCode = 1;
    }
  } finally {
    cdp.close();
    proc.kill();
    server.close();
    await wait(300);
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {}
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
