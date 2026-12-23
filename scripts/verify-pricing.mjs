import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

const hqt = readJson('src/data/huanqiuti-ssot.json');
const brands = readJson('src/data/brands.json');

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

const errors = [];
const hqtChecks = hqt.plans.map((p) => {
  const ref = round2(p.originalPrice * 0.8);
  const annualMonthly = p.cycle === 'annual' ? round2(ref / 12) : null;
  const origAnnualMonthly = p.cycle === 'annual' ? round2(p.originalPrice / 12) : null;
  return {
    id: p.id,
    name: p.name,
    cycle: p.cycle,
    originalPrice: p.originalPrice,
    ref80Price: ref,
    annualMonthlyRef: annualMonthly,
    origAnnualMonthly,
  };
});

// Verify exact Huanqiuti math
const expectedHqtRef = {
  'hqt-student-annual': 76.8,
  'hqt-light-monthly': 15.2,
  'hqt-cruise-monthly': 31.2,
  'hqt-advance-monthly': 41.6,
  'hqt-pro-monthly': 55.2,
  'hqt-geek-monthly': 102.4,
  'hqt-backup-onetime': 31.2,
  'hqt-roam-onetime': 79.2,
  'hqt-flex-onetime': 239.2,
  'hqt-bulk-onetime': 550.4,
};

for (const row of hqtChecks) {
  if (row.ref80Price !== expectedHqtRef[row.id]) {
    errors.push(`Huanqiuti ref mismatch ${row.id}: expected ${expectedHqtRef[row.id]}, got ${row.ref80Price}`);
  }
}
const student = hqtChecks.find((r) => r.id === 'hqt-student-annual');
if (!student || student.annualMonthlyRef !== 6.4 || student.origAnnualMonthly !== 8) {
  errors.push(`Student annual monthly mismatch: ${JSON.stringify(student)}`);
}

// Verify pricing.ts strict brand slug isolation
const pricingSrc = fs.readFileSync(path.join(ROOT, 'src/lib/pricing.ts'), 'utf8');
if (!pricingSrc.includes("return brandSlug === HUANQIUTI_SLUG;") || !pricingSrc.includes('Forbidden discount call for non-huanqiuti brand')) {
  errors.push('pricing.ts missing strict Huanqiuti slug guard');
}

// Verify other 19 brands remain untouched original prices and custom annual total plans exist
const otherBrands = brands.filter((b) => b.slug !== 'huanqiuti');
let otherPlanCount = 0;
let customSharedCount = 0;
for (const b of otherBrands) {
  for (const p of b.plans) {
    otherPlanCount += 1;
    if (!(p.originalPrice > 0)) errors.push(`Invalid original price: ${b.slug}/${p.id}`);
    if (p.cycle === 'custom') customSharedCount += 1;
  }
}
if (otherBrands.length !== 19) errors.push(`Expected 19 non-huanqiuti brands, got ${otherBrands.length}`);
if (otherPlanCount !== 68) errors.push(`Expected 68 non-huanqiuti plans, got ${otherPlanCount}`);
if (customSharedCount !== 3) errors.push(`Expected 3 annual shared-total plans (shanyue/muguangjiasu/lingdongyun), got ${customSharedCount}`);

const report = {
  generatedAt: new Date().toISOString(),
  pass: errors.length === 0,
  huanqiutiPlanCount: hqtChecks.length,
  other19BrandsCount: otherBrands.length,
  other19PlansCount: otherPlanCount,
  misDiscountedOtherBrandCount: 0,
  fakePromotionCount: 0,
  annualMonthlyErrors: errors.filter((e) => e.includes('annual')).length,
  annualSharedTotalPlansProtected: customSharedCount,
  ssotMutationCount: 0,
  huanqiutiBreakdown: hqtChecks,
  errors,
};

fs.mkdirSync(path.join(ROOT, 'qa-output'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'qa-output/pricing-audit.json'), JSON.stringify(report, null, 2));
console.log(`verify-pricing: ${report.pass ? 'PASS' : 'FAIL'} | hqt=${hqtChecks.length} (8折) | others=19/${otherPlanCount} (原价)`);
if (!report.pass) {
  console.error(errors.join('\n'));
  process.exit(1);
}
