import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const PARENT = path.dirname(ROOT);
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'qa-output', 'task05');
const SITE_ORIGIN = 'https://jichangpingce2027.click';

fs.mkdirSync(OUT, { recursive: true });

const readJson = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const manifest = readJson('project-manifest.json');
const brands = readJson('src/data/brands.json');
const hqt = readJson('src/data/huanqiuti-ssot.json');
const faqsSite = readJson('src/data/faqs-site.json');
const faqsA = readJson('src/data/faqs-brands-a.json');
const faqsB = readJson('src/data/faqs-brands-b.json');

const expectedAff = new Map(
  brands.map((b) => [b.slug, b.slug === 'huanqiuti' ? hqt.affiliateUrl : b.affiliateUrl]),
);
const countHan = (s) => (s.match(/[\u4e00-\u9fff]/g) || []).length;
const stripTags = (s) =>
  s
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
const decodeHtml = (s) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

// === 1. 150 Articles & 1500 Article FAQs (+ 212 existing = 1712 unique) ===
const artDir = path.join(ROOT, 'src/data/articles');
const artFiles = fs.readdirSync(artDir).filter((f) => /^jcpc-\d{3}\.json$/.test(f)).sort();
const artErrors = [];
if (artFiles.length !== 150) artErrors.push(`Expected exactly 150 articles, got ${artFiles.length}`);
const extraArtFiles = fs.readdirSync(artDir).filter((f) => f.endsWith('.json') && !/^jcpc-(0\d\d|1[0-4]\d|150)\.json$/.test(f));
if (extraArtFiles.length > 0) artErrors.push(`Forbidden extra article files: ${JSON.stringify(extraArtFiles)}`);

const articles = artFiles.map((f) => readJson(`src/data/articles/${f}`));
const brandSlugSet = new Set(brands.map((b) => b.slug));
const existingFaqs = [...faqsSite, ...faqsA, ...faqsB];
const seenFaqQ = new Set(existingFaqs.map((f) => f.question.trim().toLowerCase().replace(/\s+/g, '')));
const seenFaqId = new Set(existingFaqs.map((f) => f.id));
const seenTitles = new Set();
const seenSeoTitles = new Set();
const seenSlugs = new Set();
const seenKeywords = new Set();
const dupTitles = [];
const dupKeywords = [];
const dupSlugs = [];
const dupFaqQs = [];
const shortFaqs = [];

const bannedFrontendWords = [
  '试生产', '首轮10篇', '首批试生产', '第几批', '批次编号', '内部QA',
  '待验收', '验收中', '生产中', '草稿待发布', '待核实', '尚未核实',
  '资料缺失', '证据不足', '无法确认', '内部审核中', '披露提示', '结算提示',
  '佣金回报', '八折参考额', '环球梯专题', '环球梯专栏', '环球梯专区',
  '环球梯推荐中心', '@ace668811', 'haozevpn.jlyvipaff.com', 'PQhPFDhO',
  '15元套餐', '15 元套餐', '待验证', '分片/',
];

const articleFaqs = [];
const articleStats = [];
for (const a of articles) {
  if (!manifest.preRegisteredPageTypes[`/articles/${a.slug}/`]) artErrors.push(`Unregistered route: /articles/${a.slug}/`);
  if (seenTitles.has(a.title)) { dupTitles.push({ id: a.id, title: a.title }); artErrors.push(`Dup title: ${a.id}`); }
  seenTitles.add(a.title);
  if (seenSeoTitles.has(a.seoTitle)) artErrors.push(`Dup seoTitle: ${a.id}`);
  seenSeoTitles.add(a.seoTitle);
  if (seenSlugs.has(a.slug)) { dupSlugs.push(a.slug); artErrors.push(`Dup slug: ${a.slug}`); }
  seenSlugs.add(a.slug);
  const normKw = a.primaryKeyword.trim().toLowerCase();
  if (seenKeywords.has(normKw)) { dupKeywords.push({ id: a.id, kw: a.primaryKeyword }); artErrors.push(`Dup primaryKeyword: ${a.id} ${a.primaryKeyword}`); }
  seenKeywords.add(normKw);
  if (a.sections.length < 3) artErrors.push(`${a.id} sections < 3`);
  if (a.faqs.length !== 10) artErrors.push(`${a.id} faq count !== 10 (${a.faqs.length})`);
  for (const bs of a.relatedBrands || []) {
    if (!brandSlugSet.has(bs)) artErrors.push(`${a.id} invalid relatedBrand: ${bs}`);
  }
  const rawStr = JSON.stringify(a);
  if (/吉字节|太字节|千二吉/.test(rawStr)) artErrors.push(`${a.id} contains 吉字节/太字节`);
  if (/\d+\.\d+\s*元/.test(rawStr)) artErrors.push(`${a.id} contains decimal+元`);
  if (/`|\*\*/.test(rawStr)) artErrors.push(`${a.id} contains raw markdown backticks/bold`);
  for (const kw of bannedFrontendWords) {
    if (rawStr.includes(kw)) artErrors.push(`${a.id} contains banned word: ${kw}`);
  }

  const bodyText = [a.answerFirst, ...a.sections.flatMap((s) => [...s.paragraphs, ...(s.bullets || [])])].join('\n');
  let minHan = Infinity;
  let sumHan = 0;
  for (const f of a.faqs) {
    articleFaqs.push({ ...f, articleId: a.id, slug: a.slug });
    const h = countHan(f.answer);
    if (h < minHan) minHan = h;
    sumHan += h;
    if (h < 50) { shortFaqs.push({ id: f.id, han: h }); artErrors.push(`${f.id} < 50 han (${h})`); }
    if (seenFaqId.has(f.id)) artErrors.push(`Dup FAQ id: ${f.id}`);
    seenFaqId.add(f.id);
    const nq = f.question.trim().toLowerCase().replace(/\s+/g, '');
    if (seenFaqQ.has(nq)) { dupFaqQs.push({ id: f.id, q: f.question }); artErrors.push(`Dup FAQ Q: ${f.id}`); }
    seenFaqQ.add(nq);
  }
  articleStats.push({
    id: a.id, slug: a.slug, title: a.title, primaryKeyword: a.primaryKeyword,
    intentType: a.intentType, topicSlug: a.topicSlug, topicLabel: a.topicLabel,
    sections: a.sections.length, bodyHanChars: countHan(bodyText),
    faqCount: a.faqs.length, minFaqHan: minHan, avgFaqHan: Number((sumHan / a.faqs.length).toFixed(1)),
    hasTable: Boolean(a.table), internalLinks: a.internalLinks.length,
  });
}

// Intra-article 40-char contiguous copy check across ALL 100 articles
const normText = (s) => s.replace(/[\s\p{P}\p{S}]+/gu, '');
const intraSeen40 = new Map();
const intra40Hits = [];
for (const a of articles) {
  const txt = normText([a.answerFirst, ...a.sections.flatMap((s) => [...s.paragraphs, ...(s.bullets || [])])].join(''));
  const local = new Set();
  for (let k = 0; k <= txt.length - 40; k += 10) {
    const c = txt.slice(k, k + 40);
    if (intraSeen40.has(c) && intraSeen40.get(c) !== a.id) {
      intra40Hits.push({ a: intraSeen40.get(c), b: a.id, snippet: c });
      break;
    }
    local.add(c);
  }
  for (const c of local) if (!intraSeen40.has(c)) intraSeen40.set(c, a.id);
}
if (intra40Hits.length) artErrors.push(`Intra-article 40-char hits: ${intra40Hits.length}`);

// === 2. Full dist HTML, Sitemap, Links, FAQ 1:1, Banned Words ===
const htmlFiles = [];
const walkHtml = (dir) => {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkHtml(full);
    else if (ent.name.endsWith('.html')) htmlFiles.push(full);
  }
};
walkHtml(DIST);
htmlFiles.sort();

const routeOf = (file) => {
  const rel = path.relative(DIST, file).replace(/\\/g, '/');
  if (rel === 'index.html') return '/';
  if (rel === '404.html') return '/404.html';
  return '/' + rel.replace(/index\.html$/, '');
};

const qaErrors = [];
const warnings = [];
const sitemapUrls = [];
const subSitemaps = [];
const smIndexPath = path.join(DIST, 'sitemap-index.xml');
if (!fs.existsSync(smIndexPath)) qaErrors.push('Missing dist/sitemap-index.xml');
else {
  const idxXml = fs.readFileSync(smIndexPath, 'utf8');
  for (const m of idxXml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const loc = m[1].trim();
    subSitemaps.push(loc);
    const subFile = path.join(DIST, new URL(loc).pathname.replace(/^\//, ''));
    if (fs.existsSync(subFile)) {
      const subXml = fs.readFileSync(subFile, 'utf8');
      for (const sm of subXml.matchAll(/<loc>([^<]+)<\/loc>/g)) sitemapUrls.push(sm[1].trim());
    } else qaErrors.push(`Missing sub-sitemap: ${loc}`);
  }
}

const sitemapSet = new Set();
const dupSitemap = [];
const invalidDomainSitemap = [];
for (const u of sitemapUrls) {
  if (!u.startsWith(SITE_ORIGIN + '/')) invalidDomainSitemap.push(u);
  if (sitemapSet.has(u)) dupSitemap.push(u);
  sitemapSet.add(u);
}

const mappingRows = [];
const titleMap = new Map();
const indexableUrls = [];
const faqAudits = [];
const frontendBannedHits = [];
const footerRssSitemapHits = [];
const localPathHits = [];
const secretHits = [];
const badAffiliateLinks = [];
const linkTargets = new Set();
const internalLinksChecked = [];
let articleJsonLdOk = 0;

for (const file of htmlFiles) {
  const route = routeOf(file);
  const fullUrl = route === '/404.html' ? `${SITE_ORIGIN}/404.html` : `${SITE_ORIGIN}${route}`;
  const html = fs.readFileSync(file, 'utf8');

  const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeHtml(titleMatch[1].trim()) : '';
  const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
  const desc = descMatch ? decodeHtml(descMatch[1].trim()) : '';
  const canonMatch = html.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i);
  const canonical = canonMatch ? canonMatch[1].trim() : '';
  const robotsMatch = html.match(/<meta\s+name="robots"\s+content="([^"]*)"/i);
  const robots = robotsMatch ? robotsMatch[1].trim() : '';
  const isIndexable = !robots.includes('noindex') && route !== '/404.html';
  const h1Matches = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => stripTags(m[1]));

  if (!title) qaErrors.push(`Missing title: ${route}`);
  if (canonical !== fullUrl) qaErrors.push(`Canonical mismatch: ${route}`);
  if (h1Matches.length !== 1 || !h1Matches[0]) qaErrors.push(`H1 issue: ${route} count=${h1Matches.length}`);
  if (isIndexable) {
    indexableUrls.push(fullUrl);
    if (titleMap.has(title)) qaErrors.push(`Duplicate HTML title: ${route} & ${titleMap.get(title)}`);
    else titleMap.set(title, route);
  }
  mappingRows.push({ route, fullUrl, canonical, robots, indexable: isIndexable, inSitemap: sitemapSet.has(fullUrl), title, h1Count: h1Matches.length, h1Text: h1Matches[0] || '', descriptionLen: desc.length });

  const bodyHtml = (html.match(/<body[\s\S]*<\/body>/i) || [html])[0];
  const visibleBodyText = stripTags(bodyHtml);
  for (const kw of bannedFrontendWords) {
    if (visibleBodyText.includes(kw)) {
      if (route === '/disclosure/' && kw === '佣金回报') { warnings.push(`Contextual disclosure text on ${route}: ${kw}`); continue; }
      frontendBannedHits.push({ route, kw });
    }
  }
  const footerMatch = bodyHtml.match(/<footer[\s\S]*?<\/footer>/i);
  if (footerMatch) {
    const fHtml = footerMatch[0];
    const fText = stripTags(fHtml);
    if (/\brss\b|rss\s*feed|rss\s*订阅|sitemap|网站地图|站点地图/i.test(fText) || /href="[^"]*(rss\.xml|sitemap)/i.test(fHtml)) footerRssSitemapHits.push(route);
  } else qaErrors.push(`Missing footer: ${route}`);
  if (/href="[^"]*(rss\.xml|sitemap)/i.test(bodyHtml)) footerRssSitemapHits.push(`${route}:body-link`);
  if (/localhost:\d+|127\.0\.0\.1:\d+|d:\\公司赞助|C:\\Users\\/i.test(html)) localPathHits.push(route);
  if (/AKIA[0-9A-Z]{16}|sk-[a-zA-Z0-9]{20,}|ghp_[a-zA-Z0-9]{30,}/.test(html)) secretHits.push(route);

  const jsonLdBlocks = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => JSON.parse(m[1]));
  if (route.startsWith('/articles/') && route !== '/articles/') {
    const ok = jsonLdBlocks.some((b) => b['@type'] === 'Article') && jsonLdBlocks.some((b) => b['@type'] === 'FAQPage') && jsonLdBlocks.some((b) => b['@type'] === 'BreadcrumbList');
    if (ok) articleJsonLdOk += 1;
    else qaErrors.push(`Missing JSON-LD on ${route}`);
  }
  const faqLd = jsonLdBlocks.find((b) => b['@type'] === 'FAQPage');
  const domFaqs = [...bodyHtml.matchAll(/<details[^>]*class="jcpc-faq-item"[^>]*>\s*<summary[^>]*>([\s\S]*?)<\/summary>\s*<p[^>]*class="jcpc-faq-a"[^>]*>([\s\S]*?)<\/p>\s*<\/details>/gi)].map((m) => ({
    q: stripTags(m[1]), a: stripTags(m[2]),
  }));
  if (faqLd || domFaqs.length > 0) {
    const ldFaqs = faqLd ? faqLd.mainEntity.map((e) => ({ q: String(e.name).trim().replace(/\s+/g, ' '), a: String(e.acceptedAnswer?.text || '').trim().replace(/\s+/g, ' ') })) : [];
    const exactMatch = domFaqs.length === ldFaqs.length && domFaqs.every((d, i) => d.q === ldFaqs[i].q && d.a === ldFaqs[i].a);
    faqAudits.push({ route, domCount: domFaqs.length, jsonLdCount: ldFaqs.length, exactMatch });
    if (!exactMatch) qaErrors.push(`FAQ DOM/JSON-LD mismatch on ${route}: dom=${domFaqs.length}, ld=${ldFaqs.length}`);
  }

  for (const m of bodyHtml.matchAll(/<a\s+([^>]+)>/gi)) {
    const attrs = m[1];
    const hrefM = attrs.match(/href="([^"]+)"/i);
    if (!hrefM) continue;
    const href = decodeHtml(hrefM[1]);
    if (href.startsWith('http://') || href.startsWith('https://')) {
      for (const [slug, affUrl] of expectedAff.entries()) {
        if (href.includes(new URL(affUrl).hostname)) {
          const targetOk = /target="_blank"/i.test(attrs);
          const relM = attrs.match(/rel="([^"]*)"/i);
          const rel = relM ? relM[1] : '';
          const relOk = ['nofollow', 'sponsored', 'noopener', 'noreferrer'].every((t) => rel.includes(t));
          if (href !== affUrl || !targetOk || !relOk) badAffiliateLinks.push({ route, slug, href, targetOk, rel });
        }
      }
    } else if (href.startsWith('/')) {
      const cleanPath = href.split('#')[0].split('?')[0];
      internalLinksChecked.push({ from: route, to: cleanPath });
      linkTargets.add(cleanPath);
    }
  }
}

const knownPaths = new Set(htmlFiles.map(routeOf));
knownPaths.add('/favicon.svg');
knownPaths.add('/robots.txt');
const brokenLinks = internalLinksChecked.filter((l) => !knownPaths.has(l.to));
const orphans = indexableUrls.map((u) => new URL(u).pathname).filter((p) => p !== '/' && !linkTargets.has(p));
const idxSet = new Set(indexableUrls);
const missingInSitemap = [...idxSet].filter((u) => !sitemapSet.has(u));
const extraInSitemap = [...sitemapSet].filter((u) => !idxSet.has(u));

if (brokenLinks.length) qaErrors.push(`Broken links: ${JSON.stringify(brokenLinks.slice(0, 10))}`);
if (orphans.length) qaErrors.push(`Orphans: ${JSON.stringify(orphans)}`);
if (missingInSitemap.length) qaErrors.push(`Missing in sitemap: ${JSON.stringify(missingInSitemap)}`);
if (extraInSitemap.length) qaErrors.push(`Extra in sitemap: ${JSON.stringify(extraInSitemap)}`);
if (dupSitemap.length) qaErrors.push(`Dup sitemap: ${JSON.stringify(dupSitemap)}`);
if (invalidDomainSitemap.length) qaErrors.push(`Invalid domain sitemap: ${JSON.stringify(invalidDomainSitemap)}`);
if (frontendBannedHits.length) qaErrors.push(`Banned words: ${JSON.stringify(frontendBannedHits.slice(0, 15))}`);
if (footerRssSitemapHits.length) qaErrors.push(`Footer RSS/Sitemap hits: ${JSON.stringify(footerRssSitemapHits)}`);
if (localPathHits.length) qaErrors.push(`Local path leak: ${JSON.stringify(localPathHits)}`);
if (secretHits.length) qaErrors.push(`Secret leak: ${JSON.stringify(secretHits)}`);
if (badAffiliateLinks.length) qaErrors.push(`Bad affiliate links: ${JSON.stringify(badAffiliateLinks.slice(0, 10))}`);
for (const ep of ['robots.txt', 'rss.xml', 'llms.txt', 'llms-full.txt', '_headers', '_redirects', 'favicon.svg']) {
  if (!fs.existsSync(path.join(DIST, ep))) qaErrors.push(`Missing dist/${ep}`);
}
if (!fs.existsSync(path.join(DIST, 'pagefind/pagefind-ui.js'))) qaErrors.push('Missing Pagefind index');

// === 3. Cross-site 8-gram Originality (read-only against 11 reference sites) ===
const thresholds = manifest.originalityThresholds;
const pageTypes = manifest.preRegisteredPageTypes;
const refSites = manifest.reusedHistoricalReferences.contentComparisonSites;
const FACT_TOKENS = [
  ...brands.map((b) => b.name),
  ...brands.map((b) => b.couponCode).filter(Boolean),
  ...brands.map((b) => b.inviteCode).filter(Boolean),
  ...hqt.plans.map((p) => p.name),
  ...brands.flatMap((b) => b.plans.map((p) => p.name)),
  'IEPL', 'IPLC', 'VLESS', 'Trojan', 'BGP', 'Clash', 'Shadowrocket', 'sing-box', 'Mihomo', '@swbl1100',
  'nofollow sponsored noopener noreferrer',
].sort((a, b) => b.length - a.length);

const stripMain = (html) => {
  const m = html.match(/<main[\s\S]*?<\/main>/i) || html.match(/<body[\s\S]*?<\/body>/i);
  return (m ? m[0] : html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&[a-z#0-9]+;/gi, '')
    .replace(/[\s\p{P}\p{S}]+/gu, '');
};
const stripFacts = (text) => {
  let out = text;
  for (const tok of FACT_TOKENS) {
    const c = tok.replace(/[\s\p{P}\p{S}]+/gu, '');
    if (c.length >= 2) out = out.split(c).join('');
  }
  return out;
};
const getNgrams = (text, n = 8) => {
  const set = new Set();
  for (let i = 0; i <= text.length - n; i += 1) set.add(text.slice(i, i + n));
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
const getTitle = (html) => ((html.match(/<title>([\s\S]*?)<\/title>/i) || ['', ''])[1]).replace(/\s+/g, ' ').trim();
const getFaqQs = (html) => [...html.matchAll(/<summary[^>]*>([\s\S]*?)<\/summary>/gi)].map((m) => m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim());

const refRawIndex = new Map();
const refStrictIndex = new Map();
const refTitleSet = new Set();
const refFaqSet = new Set();
const ref40Index = new Map();
const refSiteStats = [];
for (const site of refSites) {
  const d = path.join(PARENT, site, 'dist');
  const files = collectHtml(d);
  let loaded = 0;
  for (const f of files) {
    const html = fs.readFileSync(f, 'utf8');
    const raw = stripMain(html);
    if (raw.length < 30) continue;
    loaded += 1;
    const strict = stripFacts(raw);
    for (const g of getNgrams(raw, 8)) if (!refRawIndex.has(g)) refRawIndex.set(g, site);
    for (const g of getNgrams(strict, 8)) if (!refStrictIndex.has(g)) refStrictIndex.set(g, site);
    for (let i = 0; i <= raw.length - 40; i += 10) {
      const c = raw.slice(i, i + 40);
      if (!ref40Index.has(c)) ref40Index.set(c, site);
    }
    const t = getTitle(html).split(/[—|\-–]/)[0].trim();
    if (t.length >= 6) refTitleSet.add(t);
    for (const q of getFaqQs(html)) if (q.length >= 8) refFaqSet.add(q);
  }
  refSiteStats.push({ site, htmlFiles: files.length, indexedPages: loaded });
}

const origResults = [];
const dupTitlesRef = [];
const dupFaqsRef = [];
const copy40Ref = [];
for (const f of htmlFiles) {
  const route = routeOf(f);
  if (route === '/search/' || route === '/404.html') continue;
  const pageType = pageTypes[route] || 'ordinary';
  const maxStrict = thresholds[pageType].strictMaxPct;
  const html = fs.readFileSync(f, 'utf8');
  const raw = stripMain(html);
  const strict = stripFacts(raw);
  const rawGrams = getNgrams(raw, 8);
  const strictGrams = getNgrams(strict, 8);
  let rawMatched = 0, strictMatched = 0;
  const siteCounts = new Map();
  for (const g of rawGrams) if (refRawIndex.has(g)) rawMatched += 1;
  for (const g of strictGrams) {
    const src = refStrictIndex.get(g);
    if (src) { strictMatched += 1; siteCounts.set(src, (siteCounts.get(src) || 0) + 1); }
  }
  let topSite = '—', topCnt = 0;
  for (const [s, c] of siteCounts.entries()) if (c > topCnt) { topCnt = c; topSite = s; }
  const rawPct = rawGrams.size ? Number(((rawMatched / rawGrams.size) * 100).toFixed(2)) : 0;
  const strictPct = strictGrams.size ? Number(((strictMatched / strictGrams.size) * 100).toFixed(2)) : 0;
  const pass = strictPct <= maxStrict;
  const tHead = getTitle(html).split(/[—|\-–]/)[0].trim();
  if (tHead.length >= 6 && refTitleSet.has(tHead)) dupTitlesRef.push({ route, title: tHead });
  for (const q of getFaqQs(html)) if (q.length >= 8 && refFaqSet.has(q)) dupFaqsRef.push({ route, question: q });
  for (let i = 0; i <= strict.length - 40; i += 20) {
    const c = strict.slice(i, i + 40);
    if (ref40Index.has(c)) { copy40Ref.push({ route, source: ref40Index.get(c), snippet: c }); break; }
  }
  origResults.push({ route, pageType, maxStrict, rawPct, strictPct, topSite, pass });
}

const byType = {};
for (const type of ['ordinary', 'index_ranking', 'brand_profile']) {
  const rows = origResults.filter((r) => r.pageType === type);
  byType[type] = {
    thresholdPct: thresholds[type].strictMaxPct,
    pages: rows.length,
    overCount: rows.filter((r) => !r.pass).length,
    maxRawPct: rows.length ? Math.max(...rows.map((r) => r.rawPct)) : 0,
    maxStrictPct: rows.length ? Math.max(...rows.map((r) => r.strictPct)) : 0,
    avgStrictPct: rows.length ? Number((rows.reduce((s, r) => s + r.strictPct, 0) / rows.length).toFixed(2)) : 0,
  };
}
const origPass = origResults.every((r) => r.pass) && dupTitlesRef.length === 0 && dupFaqsRef.length === 0 && copy40Ref.length === 0;

// === 4. Write all TASK 05 QA reports ===
const totalRenderedFaqPairs = faqAudits.reduce((s, r) => s + r.domCount, 0);
const csvEsc = (v) => `"${String(v).replace(/"/g, '""')}"`;
fs.writeFileSync(
  path.join(OUT, 'url-h1-mapping.csv'),
  ['route,fullUrl,canonical,robots,indexable,inSitemap,title,h1Count,h1Text,descriptionLen', ...mappingRows.map((r) => [r.route, r.fullUrl, r.canonical, r.robots, r.indexable, r.inSitemap, r.title, r.h1Count, r.h1Text, r.descriptionLen].map(csvEsc).join(','))].join('\n') + '\n',
);
fs.writeFileSync(
  path.join(OUT, 'articles-audit.json'),
  JSON.stringify({
    generatedAt: new Date().toISOString(),
    pass: artErrors.length === 0,
    articleCount: articles.length,
    articleFaqCount: articleFaqs.length,
    siteFaqCount: faqsSite.length,
    brandFaqCount: faqsA.length + faqsB.length,
    totalUniqueFaqs: existingFaqs.length + articleFaqs.length,
    duplicateTitles: dupTitles, duplicateKeywords: dupKeywords, duplicateSlugs: dupSlugs, duplicateFaqQuestions: dupFaqQs,
    shortFaqs, intraArticle40CharCopies: intra40Hits,
    articles: articleStats, errors: artErrors,
  }, null, 2),
);
fs.writeFileSync(
  path.join(OUT, 'qa-verify.json'),
  JSON.stringify({
    generatedAt: new Date().toISOString(),
    pass: qaErrors.length === 0,
    totalHtmlFiles: htmlFiles.length,
    indexableCount: idxSet.size, sitemapCount: sitemapSet.size,
    missingInSitemap, extraInSitemap, duplicateSitemapCount: dupSitemap.length,
    brokenLinksCount: brokenLinks.length, orphanPagesCount: orphans.length,
    articleJsonLdOk, faqPagesChecked: faqAudits.length, totalRenderedFaqPairs,
    frontendBannedHits, footerRssSitemapHits, localPathHits, secretHits, badAffiliateLinks,
    warnings, errors: qaErrors,
  }, null, 2),
);
fs.writeFileSync(
  path.join(OUT, 'faq-audit.md'),
  [
    '# TASK 05 FAQ 渲染与 JSON-LD 1:1 对齐审计报告（150 篇 / 1,712 唯一）',
    '',
    `- 检测时间：${new Date().toISOString()}`,
    `- 涉及 FAQ 页面数：${faqAudits.length}`,
    `- 全站去重唯一 FAQ 数：${existingFaqs.length + articleFaqs.length}（通用 ${faqsSite.length} + 专题文章 ${articleFaqs.length} + 20 品牌 ${faqsA.length + faqsB.length}）`,
    `- 跨页实际渲染 FAQ pair 总数：${totalRenderedFaqPairs}`,
    `- DOM 与 FAQPage JSON-LD 1:1 不一致页数：${faqAudits.filter((r) => !r.exactMatch).length}`,
    '',
    '| 路由 | DOM 条数 | JSON-LD 条数 | 1:1 一致 |',
    '| :--- | ---: | ---: | :---: |',
    ...faqAudits.map((r) => `| ${r.route} | ${r.domCount} | ${r.jsonLdCount} | ${r.exactMatch ? 'PASS' : 'FAIL'} |`),
  ].join('\n') + '\n',
);
fs.writeFileSync(
  path.join(OUT, 'sitemap-audit.md'),
  [
    '# TASK 05 Sitemap 与 URL 双向核对报告',
    '',
    `- 正式域名：${SITE_ORIGIN}/`,
    `- 检测时间：${new Date().toISOString()}`,
    `- 子 Sitemap：${subSitemaps.join(', ')}`,
    `- 可索引页面 URL 数：${idxSet.size}`,
    `- Sitemap 去重 URL 数：${sitemapSet.size}`,
    `- missing：${missingInSitemap.length} | extra：${extraInSitemap.length} | duplicates：${dupSitemap.length} | invalidDomain：${invalidDomainSitemap.length}`,
    `- 结论：${missingInSitemap.length === 0 && extraInSitemap.length === 0 && dupSitemap.length === 0 && invalidDomainSitemap.length === 0 ? 'PASS' : 'FAIL'}`,
  ].join('\n') + '\n',
);
fs.writeFileSync(
  path.join(OUT, 'originality-task05.json'),
  JSON.stringify({
    generatedAt: new Date().toISOString(),
    algorithm: '8-gram character window (Raw vs Minimal-Fact-Excluded Strict)',
    refSiteStats, totalRefPages: refSiteStats.reduce((s, x) => s + x.indexedPages, 0),
    totalTargetPages: origResults.length, byType,
    zeroTolerance: { duplicateTitles: dupTitlesRef, duplicateFaqQuestions: dupFaqsRef, contiguous40CharCopies: copy40Ref, intraArticle40CharCopies: intra40Hits },
    pass: origPass && intra40Hits.length === 0,
    pages: origResults.sort((a, b) => b.strictPct - a.strictPct),
  }, null, 2),
);
const artOrigRows = origResults.filter((r) => r.route.startsWith('/articles/')).sort((a, b) => b.strictPct - a.strictPct);
fs.writeFileSync(
  path.join(OUT, 'originality-task05.md'),
  [
    '# 跨站原创性分层门禁检测报告（TASK 05 · 150 篇全量）',
    '',
    `- 检测时间：${new Date().toISOString()}`,
    `- 对照范围：${refSiteStats.length} 个参考站（合计 **${refSiteStats.reduce((s, x) => s + x.indexedPages, 0)}** 页，只读）`,
    `- 总结论：**${origPass && intra40Hits.length === 0 ? 'PASS' : 'FAIL'}**`,
    '',
    '## 分层汇总',
    '| 页面类别 | Strict 上限 | 页面数 | 超标数 | 最高 Raw | 最高 Strict | 平均 Strict | 结论 |',
    '| :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |',
    ...['ordinary', 'index_ranking', 'brand_profile'].map((k) => {
      const b = byType[k];
      return `| ${k} | ≤${b.thresholdPct}% | ${b.pages} | ${b.overCount} | ${b.maxRawPct}% | ${b.maxStrictPct}% | ${b.avgStrictPct}% | ${b.overCount === 0 ? 'PASS' : 'FAIL'} |`;
    }),
    '',
    '## 零容忍核查',
    `- 标题直接重复（跨站）：${dupTitlesRef.length}`,
    `- FAQ 题干直接重复（跨站）：${dupFaqsRef.length}`,
    `- 连续 40 字实质正文复制（跨站）：${copy40Ref.length}`,
    `- 连续 40 字实质正文复制（站内 150 篇互查）：${intra40Hits.length}`,
    '',
    '## 相似度前 20 的文章页明细',
    '| 路由 | 上限 | Raw | Strict | 最相似来源 | 结果 |',
    '| :--- | ---: | ---: | ---: | :--- | :---: |',
    ...artOrigRows.slice(0, 20).map((p) => `| ${p.route} | ≤${p.maxStrict}% | ${p.rawPct}% | ${p.strictPct}% | ${p.topSite} | ${p.pass ? 'PASS' : 'FAIL'} |`),
  ].join('\n') + '\n',
);

const allPass = artErrors.length === 0 && qaErrors.length === 0 && origPass;
console.log(JSON.stringify({
  pass: allPass,
  articles: { count: articles.length, faqs: articleFaqs.length, totalUniqueFaqs: existingFaqs.length + articleFaqs.length, intra40: intra40Hits.length, errors: artErrors.length },
  qa: { html: htmlFiles.length, indexable: idxSet.size, sitemap: sitemapSet.size, broken: brokenLinks.length, orphans: orphans.length, articleJsonLdOk, faqPages: faqAudits.length, faqPairs: totalRenderedFaqPairs, errors: qaErrors.length, warnings: warnings.length },
  originality: { pass: origPass, ordinaryPages: byType.ordinary.pages, ordinaryMaxStrict: byType.ordinary.maxStrictPct, ordinaryAvgStrict: byType.ordinary.avgStrictPct, indexMaxStrict: byType.index_ranking.maxStrictPct, brandMaxStrict: byType.brand_profile.maxStrictPct, zt: `${dupTitlesRef.length}/${dupFaqsRef.length}/${copy40Ref.length}` },
}, null, 2));

if (!allPass) {
  console.error('ART_ERRORS:', artErrors.slice(0, 40));
  console.error('QA_ERRORS:', qaErrors.slice(0, 40));
  if (!origPass) console.error('ORIG_OVER:', origResults.filter((r) => !r.pass), { dupTitlesRef: dupTitlesRef.slice(0, 10), dupFaqsRef: dupFaqsRef.slice(0, 10), copy40Ref: copy40Ref.slice(0, 10) });
  process.exit(1);
}
