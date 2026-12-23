import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const PARENT = path.dirname(ROOT);
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'project-manifest.json'), 'utf8'));
const refSites = manifest.reusedHistoricalReferences.contentComparisonSites;

const extractProfile = (distDir) => {
  const indexHtml = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexHtml)) return null;
  const html = fs.readFileSync(indexHtml, 'utf8');
  const cssClasses = new Set();
  const cssVars = new Set();
  const hexColors = new Set();
  const domTriples = new Set();

  for (const m of html.matchAll(/class="([^"]+)"/g)) {
    for (const c of m[1].split(/\s+/)) {
      if (c && c.length >= 2) cssClasses.add(c);
    }
  }

  let cssBlob = '';
  for (const m of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) cssBlob += '\n' + m[1];
  const astroDir = path.join(distDir, '_astro');
  if (fs.existsSync(astroDir)) {
    for (const f of fs.readdirSync(astroDir)) {
      if (f.endsWith('.css')) cssBlob += '\n' + fs.readFileSync(path.join(astroDir, f), 'utf8');
    }
  }
  for (const m of cssBlob.matchAll(/(--[a-zA-Z0-9_-]+)/g)) cssVars.add(m[1]);
  for (const m of cssBlob.matchAll(/#([0-9a-fA-F]{6})\b/g)) hexColors.add('#' + m[1].toLowerCase());

  const tags = [...html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').matchAll(/<([a-z][a-z0-9]*)[\s>]/gi)]
    .map((m) => m[1].toLowerCase())
    .filter((t) => ['header', 'nav', 'main', 'section', 'article', 'aside', 'footer', 'table', 'details', 'ul', 'ol', 'form'].includes(t));
  for (let i = 0; i <= tags.length - 3; i += 1) {
    domTriples.add(`${tags[i]}>${tags[i + 1]}>${tags[i + 2]}`);
  }

  return { cssClasses, cssVars, hexColors, domTriples };
};

const jaccard = (a, b) => {
  if (a.size === 0 && b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter += 1;
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
};

const ours = extractProfile(path.join(ROOT, 'dist'));
if (!ours) {
  console.error('Missing dist/index.html');
  process.exit(1);
}

const comparisons = [];
for (const site of refSites) {
  const prof = extractProfile(path.join(PARENT, site, 'dist'));
  if (!prof) continue;
  const clsSim = jaccard(ours.cssClasses, prof.cssClasses);
  const varSim = jaccard(ours.cssVars, prof.cssVars);
  const hexSim = jaccard(ours.hexColors, prof.hexColors);
  const domSim = jaccard(ours.domTriples, prof.domTriples);
  const weighted = (0.35 * clsSim + 0.25 * varSim + 0.20 * hexSim + 0.20 * domSim) * 100;
  comparisons.push({
    site,
    cssClassPct: Number((clsSim * 100).toFixed(2)),
    cssVarPct: Number((varSim * 100).toFixed(2)),
    hexColorPct: Number((hexSim * 100).toFixed(2)),
    domTriplePct: Number((domSim * 100).toFixed(2)),
    weightedPct: Number(weighted.toFixed(2)),
  });
}
comparisons.sort((a, b) => b.weightedPct - a.weightedPct);

const maxScore = comparisons.length ? comparisons[0].weightedPct : 0;
const pass = maxScore <= 10;

// Include reused metadata reference from haoyongjiedian.sbs visual-diff-39
let reusedVisual39Summary = null;
const v39Path = path.join(PARENT, 'haoyongjiedian.sbs/qa/reports/visual-diff-39.json');
if (fs.existsSync(v39Path)) {
  const v39 = JSON.parse(fs.readFileSync(v39Path, 'utf8'));
  reusedVisual39Summary = {
    source: 'haoyongjiedian.sbs/qa/reports/visual-diff-39.json',
    generatedAt: v39.generatedAt,
    corpusCoverage: v39.corpusCoverage,
    note: '复用既有 39 站历史视觉对照基线元数据，未重复全面重验 49 个项目。',
  };
}

const report = {
  generatedAt: new Date().toISOString(),
  thresholdPct: 10,
  formula: 'Weighted Jaccard: 0.35*CSS类 + 0.25*CSS变量 + 0.20*Hex色彩 + 0.20*语义DOM三元组',
  reusedVisual39Summary,
  maxWeightedPct: maxScore,
  mostSimilarSite: comparisons[0]?.site || '—',
  pass,
  comparisons,
};

fs.mkdirSync(path.join(ROOT, 'qa-output'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'qa-output/visual-diff.json'), JSON.stringify(report, null, 2));
fs.writeFileSync(
  path.join(ROOT, 'qa-output/visual-diff.md'),
  [
    '# 跨站模板与视觉指纹差异检测报告（TASK 01）',
    '',
    `- 检测时间：${report.generatedAt}`,
    `- 对照范围：${comparisons.length} 个已登记参考站（另复用 haoyongjiedian.sbs visual-diff-39 基线元数据）`,
    `- 门禁上限：≤10%`,
    `- 计算公式：${report.formula}`,
    `- 最高综合相似度：**${maxScore}%**（最接近：${report.mostSimilarSite}） → **${pass ? 'PASS' : 'FAIL'}**`,
    '',
    '| 参考站 | CSS 类重合 | CSS 变量重合 | Hex 色彩重合 | 语义 DOM 三元组 | 加权总分 |',
    '| :--- | ---: | ---: | ---: | ---: | ---: |',
    ...comparisons.map(
      (c) => `| ${c.site} | ${c.cssClassPct}% | ${c.cssVarPct}% | ${c.hexColorPct}% | ${c.domTriplePct}% | **${c.weightedPct}%** |`,
    ),
    '',
    '> 算法数值仅用于模板/视觉指纹筛查，须结合真实桌面/移动端截图人工并排复核。',
  ].join('\n') + '\n',
);

console.log(`check-template-diff: ${pass ? 'PASS' : 'FAIL'} | max=${maxScore}% (${report.mostSimilarSite})`);
if (!pass) process.exit(1);
