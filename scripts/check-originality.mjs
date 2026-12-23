import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const PARENT = path.dirname(ROOT);
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'project-manifest.json'), 'utf8'));
const thresholds = manifest.originalityThresholds;
const pageTypes = manifest.preRegisteredPageTypes;
const refSites = manifest.reusedHistoricalReferences.contentComparisonSites;

// Minimal objective facts excluded strictly for Strict calculation (Raw ALWAYS reported alongside!)
const brands = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/brands.json'), 'utf8'));
const hqt = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/huanqiuti-ssot.json'), 'utf8'));
const FACT_TOKENS = [
  ...brands.map((b) => b.name),
  ...brands.map((b) => b.couponCode).filter(Boolean),
  ...brands.map((b) => b.inviteCode).filter(Boolean),
  ...hqt.plans.map((p) => p.name),
  ...brands.flatMap((b) => b.plans.map((p) => p.name)),
  'IEPL',
  'IPLC',
  'VLESS',
  'Trojan',
  'BGP',
  'Clash',
  'Shadowrocket',
  'sing-box',
  'Mihomo',
  '@swbl1100',
  'nofollow sponsored noopener noreferrer',
].sort((a, b) => b.length - a.length);

const stripMainText = (html) => {
  const m = html.match(/<main[\s\S]*?<\/main>/i) || html.match(/<body[\s\S]*?<\/body>/i);
  const src = m ? m[0] : html;
  return src
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&[a-z#0-9]+;/gi, '')
    .replace(/[\s\p{P}\p{S}]+/gu, '');
};

const stripFacts = (text) => {
  let out = text;
  for (const tok of FACT_TOKENS) {
    const clean = tok.replace(/[\s\p{P}\p{S}]+/gu, '');
    if (clean.length >= 2) {
      out = out.split(clean).join('');
    }
  }
  return out;
};

const getNgrams = (text, n = 8) => {
  const set = new Set();
  if (text.length < n) return set;
  for (let i = 0; i <= text.length - n; i += 1) {
    set.add(text.slice(i, i + n));
  }
  return set;
};

const collectHtml = (dir, out = []) => {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) collectHtml(full, out);
    else if (ent.name.endsWith('.html')) out.push(full);
  }
  return out;
};

const routeFromDist = (distDir, file) => {
  const rel = path.relative(distDir, file).replace(/\\/g, '/');
  if (rel === 'index.html') return '/';
  if (rel === '404.html') return '/404.html';
  return '/' + rel.replace(/index\.html$/, '');
};

const getTitle = (html) => {
  const m = html.match(/<title>([\s\S]*?)<\/title>/i);
  return m ? m[1].replace(/\s+/g, ' ').trim() : '';
};

const getFaqQs = (html) =>
  [...html.matchAll(/<summary[^>]*>([\s\S]*?)<\/summary>/gi)].map((m) =>
    m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(),
  );

// Build historical corpus index (read-only!)
const refRawIndex = new Map(); // 8-gram -> site
const refStrictIndex = new Map();
const refTitleSet = new Set();
const refFaqSet = new Set();
const ref40Index = new Map(); // 40-char chunk -> site (stride 10)
const refSiteStats = [];

for (const site of refSites) {
  const distDir = path.join(PARENT, site, 'dist');
  const files = collectHtml(distDir);
  let loaded = 0;
  for (const f of files) {
    const html = fs.readFileSync(f, 'utf8');
    const raw = stripMainText(html);
    if (raw.length < 30) continue;
    loaded += 1;
    const strict = stripFacts(raw);
    for (const g of getNgrams(raw, 8)) {
      if (!refRawIndex.has(g)) refRawIndex.set(g, site);
    }
    for (const g of getNgrams(strict, 8)) {
      if (!refStrictIndex.has(g)) refStrictIndex.set(g, site);
    }
    for (let i = 0; i <= raw.length - 40; i += 10) {
      const c = raw.slice(i, i + 40);
      if (!ref40Index.has(c)) ref40Index.set(c, site);
    }
    const t = getTitle(html).split(/[—|\-–]/)[0].trim();
    if (t.length >= 6) refTitleSet.add(t);
    for (const q of getFaqQs(html)) {
      if (q.length >= 8) refFaqSet.add(q);
    }
  }
  refSiteStats.push({ site, htmlFiles: files.length, indexedPages: loaded });
}

// Check our own dist pages
const ourDist = path.join(ROOT, 'dist');
const ourFiles = collectHtml(ourDist);
const results = [];
const dupTitles = [];
const dupFaqs = [];
const copy40Hits = [];

for (const f of ourFiles) {
  const route = routeFromDist(ourDist, f);
  if (route === '/search/' || route === '/404.html') continue;
  const pageType = pageTypes[route] || 'ordinary';
  const maxStrict = thresholds[pageType].strictMaxPct;
  const html = fs.readFileSync(f, 'utf8');
  const raw = stripMainText(html);
  const strict = stripFacts(raw);

  const rawGrams = getNgrams(raw, 8);
  const strictGrams = getNgrams(strict, 8);
  let rawMatched = 0;
  let strictMatched = 0;
  const siteCounts = new Map();

  for (const g of rawGrams) {
    if (refRawIndex.has(g)) rawMatched += 1;
  }
  for (const g of strictGrams) {
    const src = refStrictIndex.get(g);
    if (src) {
      strictMatched += 1;
      siteCounts.set(src, (siteCounts.get(src) || 0) + 1);
    }
  }

  let topSite = '—';
  let topCnt = 0;
  for (const [s, c] of siteCounts.entries()) {
    if (c > topCnt) {
      topCnt = c;
      topSite = s;
    }
  }

  const rawPct = rawGrams.size ? Number(((rawMatched / rawGrams.size) * 100).toFixed(2)) : 0;
  const strictPct = strictGrams.size ? Number(((strictMatched / strictGrams.size) * 100).toFixed(2)) : 0;
  const pass = strictPct <= maxStrict;

  // Zero-tolerance checks
  const tHead = getTitle(html).split(/[—|\-–]/)[0].trim();
  if (tHead.length >= 6 && refTitleSet.has(tHead)) {
    dupTitles.push({ route, title: tHead });
  }
  for (const q of getFaqQs(html)) {
    if (q.length >= 8 && refFaqSet.has(q)) {
      dupFaqs.push({ route, question: q });
    }
  }
  for (let i = 0; i <= strict.length - 40; i += 20) {
    const c = strict.slice(i, i + 40);
    if (ref40Index.has(c)) {
      copy40Hits.push({ route, source: ref40Index.get(c), snippet: c });
      break;
    }
  }

  results.push({ route, pageType, maxStrict, rawPct, strictPct, topSite, pass, rawDenom: rawGrams.size, strictDenom: strictGrams.size });
}

const byType = {};
for (const type of ['ordinary', 'index_ranking', 'brand_profile']) {
  const rows = results.filter((r) => r.pageType === type);
  byType[type] = {
    thresholdPct: thresholds[type].strictMaxPct,
    pages: rows.length,
    overCount: rows.filter((r) => !r.pass).length,
    maxRawPct: rows.length ? Math.max(...rows.map((r) => r.rawPct)) : 0,
    maxStrictPct: rows.length ? Math.max(...rows.map((r) => r.strictPct)) : 0,
    avgStrictPct: rows.length ? Number((rows.reduce((s, r) => s + r.strictPct, 0) / rows.length).toFixed(2)) : 0,
  };
}

const overallPass =
  results.every((r) => r.pass) &&
  dupTitles.length === 0 &&
  dupFaqs.length === 0 &&
  copy40Hits.length === 0;

const report = {
  generatedAt: new Date().toISOString(),
  algorithm: '8-gram character window (Raw vs Minimal-Fact-Excluded Strict)',
  refSiteStats,
  totalRefPages: refSiteStats.reduce((s, x) => s + x.indexedPages, 0),
  totalTargetPages: results.length,
  byType,
  zeroTolerance: {
    duplicateTitles: dupTitles,
    duplicateFaqQuestions: dupFaqs,
    contiguous40CharCopies: copy40Hits,
  },
  pass: overallPass,
  pages: results.sort((a, b) => b.strictPct - a.strictPct),
};

fs.mkdirSync(path.join(ROOT, 'qa-output'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'qa-output/originality-baseline.json'), JSON.stringify(report, null, 2));

const md = [
  '# 跨站原创性分层门禁检测报告（TASK 01）',
  '',
  `- 检测时间：${report.generatedAt}`,
  `- 算法口径：${report.algorithm}`,
  `- 对照范围：${refSiteStats.length} 个已登记授权参考站（合计 **${report.totalRefPages}** 页，只读读取）`,
  `- 总结论：**${overallPass ? 'PASS' : 'FAIL'}**`,
  '',
  '## 分层汇总（检测前预登记类别）',
  '| 页面类别 | Strict 上限 | 页面数 | 超标数 | 最高 Raw | 最高 Strict | 平均 Strict | 结论 |',
  '| :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |',
  ...['ordinary', 'index_ranking', 'brand_profile'].map((k) => {
    const b = byType[k];
    return `| ${k} | ≤${b.thresholdPct}% | ${b.pages} | ${b.overCount} | ${b.maxRawPct}% | ${b.maxStrictPct}% | ${b.avgStrictPct}% | ${b.overCount === 0 ? 'PASS' : 'FAIL'} |`;
  }),
  '',
  '## 零容忍核查',
  `- 标题直接重复：${dupTitles.length}`,
  `- FAQ 题干直接重复：${dupFaqs.length}`,
  `- 连续 40 字实质正文复制：${copy40Hits.length}`,
  '',
  '## 最高相似前 12 页明细',
  '| 路由 | 类别 | 上限 | Raw | Strict | 最相似来源 | 结果 |',
  '| :--- | :--- | ---: | ---: | ---: | :--- | :---: |',
  ...report.pages.slice(0, 12).map(
    (p) => `| ${p.route} | ${p.pageType} | ≤${p.maxStrict}% | ${p.rawPct}% | ${p.strictPct}% | ${p.topSite} | ${p.pass ? 'PASS' : 'FAIL'} |`,
  ),
];
fs.writeFileSync(path.join(ROOT, 'qa-output/originality-baseline.md'), md.join('\n') + '\n');

console.log(
  `check-originality: ${overallPass ? 'PASS' : 'FAIL'} | refPages=${report.totalRefPages} | ordinary=${byType.ordinary.maxStrictPct}%/10% index=${byType.index_ranking.maxStrictPct}%/15% brand=${byType.brand_profile.maxStrictPct}%/20% | zt=${dupTitles.length}/${dupFaqs.length}/${copy40Hits.length}`,
);
if (!overallPass) {
  console.error(JSON.stringify({ over: results.filter((r) => !r.pass), dupTitles, dupFaqs, copy40Hits }, null, 2));
  process.exit(1);
}
