import rankingsRaw from '../data/rankings.lock.json';
import huanqiutiRaw from '../data/huanqiuti-ssot.json';
import brandsRaw from '../data/brands.json';
import faqsBrandsARaw from '../data/faqs-brands-a.json';
import faqsBrandsBRaw from '../data/faqs-brands-b.json';
import faqsSiteRaw from '../data/faqs-site.json';
import articleTopicsRaw from '../data/articles-topics.json';
import {
  BrandSchema,
  FaqItemSchema,
  RankingsLockSchema,
  type BrandRecord,
  type FaqItemRecord,
} from './schema-types';
import { computePlanPricing, type ComputedPlanPricing } from './pricing';

export interface ResolvedBrand extends BrandRecord {
  rank: number;
  rankingRule: string;
  computedPlans: ComputedPlanPricing[];
  entryMonthlyPlan: ComputedPlanPricing | null;
  entryAnnualPlan: ComputedPlanPricing | null;
  entryOnetimePlan: ComputedPlanPricing | null;
  primarySummaryPlan: ComputedPlanPricing;
  faqs: FaqItemRecord[];
}

export interface FlattenedPlanRow extends ComputedPlanPricing {
  brandRank: number;
  brandName: string;
  affiliateUrl: string;
  couponCode: string | null;
  lineAttribute: string;
  protocols: string[];
  resetRule: string;
}

const validatedRankings = RankingsLockSchema.parse(rankingsRaw);
const validatedSiteFaqs = faqsSiteRaw.map((item) => FaqItemSchema.parse(item));
const validatedBrandFaqs = [...faqsBrandsARaw, ...faqsBrandsBRaw].map((item) =>
  FaqItemSchema.parse(item),
);

const brandMap = new Map<string, BrandRecord>();
for (const entry of brandsRaw) {
  // 唯一权威来源：环球梯套餐与推广字段必须且仅从 huanqiuti-ssot.json 注入后再执行 Schema 校验
  const merged =
    entry.slug === 'huanqiuti'
      ? {
          ...entry,
          affiliateUrl: huanqiutiRaw.affiliateUrl,
          inviteCode: huanqiutiRaw.inviteCode,
          couponCode: huanqiutiRaw.couponCode,
          officialUrl: null,
          plans: huanqiutiRaw.plans,
        }
      : entry;
  const parsed = BrandSchema.parse(merged);
  brandMap.set(parsed.slug, parsed);
}

const faqsByBrand = new Map<string, FaqItemRecord[]>();
for (const faq of validatedBrandFaqs) {
  if (faq.brandSlug) {
    const list = faqsByBrand.get(faq.brandSlug) ?? [];
    list.push(faq);
    faqsByBrand.set(faq.brandSlug, list);
  }
}

export const SITE_INFO = {
  name: '机场测评2027',
  domain: 'jichangpingce2027.click',
  url: 'https://jichangpingce2027.click/',
  telegramHandle: '@swbl1100',
  telegramUrl: 'https://t.me/swbl1100',
  referenceDate: '2026-12-22',
  archiveLabel: '2026-12',
} as const;

export const RANKINGS_LOCK = validatedRankings;

export const BRANDS_ORDERED: ResolvedBrand[] = validatedRankings.order.map((slot) => {
  const base = brandMap.get(slot.slug);
  if (!base) {
    throw new Error(`Missing brand data for ranked slug: ${slot.slug}`);
  }
  const computedPlans = base.plans.map((plan) => computePlanPricing(base.slug, plan));
  const monthlyPlans = computedPlans
    .filter((p) => p.cycle === 'monthly')
    .sort((a, b) => a.displayPrice - b.displayPrice);
  const annualPlans = computedPlans
    .filter((p) => p.cycle === 'annual' || p.cycle === 'custom')
    .sort((a, b) => (a.monthlyEquivalentPrice ?? a.displayPrice) - (b.monthlyEquivalentPrice ?? b.displayPrice));
  const onetimePlans = computedPlans
    .filter((p) => p.cycle === 'onetime')
    .sort((a, b) => a.displayPrice - b.displayPrice);

  const primarySummaryPlan = monthlyPlans[0] ?? annualPlans[0] ?? onetimePlans[0] ?? computedPlans[0];

  return {
    ...base,
    rank: slot.rank,
    rankingRule: slot.rule,
    computedPlans,
    entryMonthlyPlan: monthlyPlans[0] ?? null,
    entryAnnualPlan: annualPlans[0] ?? null,
    entryOnetimePlan: onetimePlans[0] ?? null,
    primarySummaryPlan,
    faqs: faqsByBrand.get(base.slug) ?? [],
  };
});

export const ALL_PLANS_FLATTENED: FlattenedPlanRow[] = BRANDS_ORDERED.flatMap((brand) =>
  brand.plans.map((rawPlan, idx) => ({
    ...brand.computedPlans[idx],
    brandRank: brand.rank,
    brandName: brand.name,
    affiliateUrl: brand.affiliateUrl,
    couponCode: brand.couponCode,
    lineAttribute: brand.lineAttribute,
    protocols: brand.protocols,
    resetRule: rawPlan.resetRule,
  })),
);

export const SITE_FAQS: FaqItemRecord[] = validatedSiteFaqs;
export const HOME_FAQS: FaqItemRecord[] = validatedSiteFaqs.filter((f) => f.showOnHome).slice(0, 10);
export const BRAND_FAQS: FaqItemRecord[] = validatedBrandFaqs;
export const ALL_UNIQUE_FAQS: FaqItemRecord[] = [...validatedSiteFaqs, ...validatedBrandFaqs];

export const ARTICLE_TOPICS = articleTopicsRaw.topics;

export const SSOT_COUNTS = {
  brands: BRANDS_ORDERED.length,
  plans: ALL_PLANS_FLATTENED.length,
  siteFaqs: SITE_FAQS.length,
  brandFaqs: BRAND_FAQS.length,
  uniqueFaqs: ALL_UNIQUE_FAQS.length,
  publishedArticles: 200,
} as const;

export function getBrandBySlug(slug: string): ResolvedBrand | undefined {
  return BRANDS_ORDERED.find((b) => b.slug === slug);
}

export function getRankingRuleLabel(rule: string): string {
  switch (rule) {
    case 'fixed_rank_1':
    case 'fixed_rank_2':
    case 'fixed_rank_3':
    case 'fixed_rank_7':
    case 'fixed_rank_8':
    case 'fixed_rank_9':
      return '固定席位';
    case 'persisted_random_4_to_6':
      return '第4–6位区间锁定';
    default:
      return '第10–20位区间锁定';
  }
}
