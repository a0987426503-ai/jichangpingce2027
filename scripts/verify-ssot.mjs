import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

const rankings = readJson('src/data/rankings.lock.json');
const hqt = readJson('src/data/huanqiuti-ssot.json');
const brands = readJson('src/data/brands.json');
const faqsA = readJson('src/data/faqs-brands-a.json');
const faqsB = readJson('src/data/faqs-brands-b.json');
const faqsSite = readJson('src/data/faqs-site.json');

const EXPECTED_AFFILIATE = {
  huanqiuti: 'https://123pps01.huanqiutiaff.com/#/?code=j5VBUvw0',
  dalaoyun: 'https://ppsvip01.dalaoyunaff.com/#/?code=Iz1GlCVa',
  yunjixiexian: 'https://pps12.yunjiexianaff.com/#/?code=6Y9vSMcc',
  liulianyun: 'https://pps123.liulianyunaff.com/#/?code=MsZP3u7G',
  shandianshu: 'https://ppsvip01.shandianshuaff.com/#/?code=iDcKeUkn',
  shenxingjiasu: 'https://pps123.shenxingaff.com/#/?code=6tQ7zHUc',
  shanyue: 'https://pps123.flashleapaff.com/#/?code=bXTk7wDp',
  jilianyun: 'https://vipmjj01.jlyvipaff.com/#/?code=jwCMOvQO',
  guangsuyun: 'https://qscvd.guangzssytt.buzz/#/?code=E0h6nk90',
  guangnianti: 'https://gnt001.gntvipaff.cc/#/?code=bB9oEFva',
  tiziyun: 'https://hbgfko.ladderttt.sbs/#/?code=Sp0UiVhB',
  kexinyun: 'https://everett7623.kosingaff.com/#/?code=sFKkfEYs',
  langwang: 'https://nasitj.wavenetttt.sbs/#/?code=eX0eW9FH',
  muguangjiasu: 'https://wfsdaz.twilightttt.sbs/#/?code=JSEqkYiV',
  kuaili: 'https://fanxiaobin.kuailiaff.com/#/?code=e0cAmK7F',
  bianyuanjiedian: 'https://wep.edgenovaaff.com/#/?code=mLLL6h6F',
  feiv: 'https://5qf0zkp6ut.flyvttt.sbs/#/?code=gpjPGyNB',
  sujie: 'https://pygllc.speedworldaff.cc/#/?code=kcoensXG',
  yinxingren: 'https://rfadteb.invisibleattt.sbs/#/?code=eoNgb3g7',
  lingdongyun: 'https://eascaa.lingdongyunttt.homes/#/?code=RpGCuoDH',
};

const FIXED_RANK = {
  1: 'huanqiuti',
  2: 'dalaoyun',
  3: 'yunjixiexian',
  7: 'shanyue',
  8: 'jilianyun',
  9: 'guangsuyun',
};
const GROUP_4_6 = new Set(['shenxingjiasu', 'liulianyun', 'shandianshu']);

const errors = [];
const checks = [];
const assert = (name, cond, detail = '') => {
  checks.push({ name, pass: Boolean(cond), detail });
  if (!cond) errors.push(`${name}: ${detail}`);
};

assert('20 ranked slots', rankings.order.length === 20, `got ${rankings.order.length}`);
for (const [rankStr, slug] of Object.entries(FIXED_RANK)) {
  const row = rankings.order.find((r) => r.rank === Number(rankStr));
  assert(`fixed rank #${rankStr}`, row && row.slug === slug, `got ${row?.slug}`);
}
const group46 = rankings.order.filter((r) => r.rank >= 4 && r.rank <= 6).map((r) => r.slug);
assert('ranks 4-6 only allowed trio', group46.length === 3 && group46.every((s) => GROUP_4_6.has(s)), JSON.stringify(group46));

const uniqueSlugs = new Set(rankings.order.map((r) => r.slug));
assert('unique ranked slugs', uniqueSlugs.size === 20, `got ${uniqueSlugs.size}`);
assert('20 brands in brands.json', brands.length === 20, `got ${brands.length}`);
assert('huanqiuti SSOT 10 plans', hqt.plans.length === 10, `got ${hqt.plans.length}`);

const nonHqtPlanCount = brands.filter((b) => b.slug !== 'huanqiuti').reduce((s, b) => s + b.plans.length, 0);
const totalPlans = hqt.plans.length + nonHqtPlanCount;
assert('total plans === 78', totalPlans === 78, `10 + ${nonHqtPlanCount} = ${totalPlans}`);

for (const b of brands) {
  const exp = EXPECTED_AFFILIATE[b.slug];
  assert(`affiliate URL exact (${b.slug})`, b.affiliateUrl === exp, `got ${b.affiliateUrl}`);
  if (b.slug === 'guangsuyun') {
    assert('guangsuyun officialUrl exact', b.officialUrl === 'https://gscloud.icu/', `got ${b.officialUrl}`);
  } else {
    assert(`officialUrl null (${b.slug})`, b.officialUrl === null, `got ${b.officialUrl}`);
  }
}

assert('huanqiuti affiliate exact in SSOT', hqt.affiliateUrl === EXPECTED_AFFILIATE.huanqiuti, hqt.affiliateUrl);
assert('no 15-yuan cancelled Huanqiuti plan', !hqt.plans.some((p) => p.originalPrice === 15), JSON.stringify(hqt.plans.filter((p) => p.originalPrice === 15)));

// Legacy residues scan across src/
const bannedSubstrings = [
  'haozevpn.jlyvipaff.com',
  'PQhPFDhO',
  '@ace668811',
  '待核实',
  '尚未核实',
  '资料缺失',
  '证据不足',
  '无法确认',
  '待验证',
  '内部审核中',
  '试生产',
  '首轮10篇',
  '分片/',
  '环球梯专题',
  '环球梯专栏',
  '环球梯专区',
  '环球梯推荐中心',
  '15元套餐',
  '15 元套餐',
];
const srcHits = [];
const walk = (dir) => {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full);
    else if (/\.(json|astro|ts|tsx|css|mjs)$/.test(ent.name)) {
      const txt = fs.readFileSync(full, 'utf8');
      for (const kw of bannedSubstrings) {
        if (txt.includes(kw)) srcHits.push({ file: path.relative(ROOT, full), kw });
      }
    }
  }
};
walk(path.join(ROOT, 'src'));
assert('zero legacy/banned substrings in src/', srcHits.length === 0, JSON.stringify(srcHits));

// FAQs check
const brandFaqs = [...faqsA, ...faqsB];
const allFaqs = [...faqsSite, ...brandFaqs];
const countHan = (s) => (s.match(/[\u4e00-\u9fff]/g) || []).length;
assert('brand FAQs === 200', brandFaqs.length === 200, `got ${brandFaqs.length}`);
assert('site FAQs === 12', faqsSite.length === 12, `got ${faqsSite.length}`);
assert('unique total FAQs === 212', allFaqs.length === 212, `got ${allFaqs.length}`);

const perBrand = {};
for (const f of brandFaqs) {
  perBrand[f.brandSlug] = (perBrand[f.brandSlug] || 0) + 1;
}
const badBrandFaqCount = rankings.order.filter((r) => perBrand[r.slug] !== 10);
assert('each of 20 brands has exactly 10 FAQs', badBrandFaqCount.length === 0, JSON.stringify(badBrandFaqCount));

const qSet = new Set();
const dupQs = [];
const shortAnswers = [];
let minHan = Infinity;
let sumHan = 0;
for (const f of allFaqs) {
  const normQ = f.question.trim().toLowerCase().replace(/\s+/g, '');
  if (qSet.has(normQ)) dupQs.push(f.id);
  qSet.add(normQ);
  const h = countHan(f.answer);
  if (h < minHan) minHan = h;
  sumHan += h;
  if (h < 50) shortAnswers.push({ id: f.id, han: h });
}
assert('zero duplicate FAQ questions', dupQs.length === 0, JSON.stringify(dupQs));
assert('all FAQ answers >= 50 Chinese chars', shortAnswers.length === 0, JSON.stringify(shortAnswers));

fs.mkdirSync(path.join(ROOT, 'qa-output'), { recursive: true });
const report = {
  generatedAt: new Date().toISOString(),
  pass: errors.length === 0,
  summary: {
    brands: brands.length,
    plans: totalPlans,
    huanqiutiPlans: hqt.plans.length,
    nonHuanqiutiPlans: nonHqtPlanCount,
    siteFaqs: faqsSite.length,
    brandFaqs: brandFaqs.length,
    totalUniqueFaqs: allFaqs.length,
    minFaqHanChars: minHan,
    avgFaqHanChars: Number((sumHan / allFaqs.length).toFixed(1)),
    duplicateQuestions: dupQs.length,
    bannedSourceHits: srcHits.length,
  },
  checks,
  errors,
};
fs.writeFileSync(path.join(ROOT, 'qa-output/ssot-audit.json'), JSON.stringify(report, null, 2));
console.log(`verify-ssot: ${report.pass ? 'PASS' : 'FAIL'} | brands=${brands.length} plans=${totalPlans} faqs=${allFaqs.length} minHan=${minHan}`);
if (!report.pass) {
  console.error(errors.join('\n'));
  process.exit(1);
}
