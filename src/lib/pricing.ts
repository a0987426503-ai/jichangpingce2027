export type PlanCycle = 'monthly' | 'annual' | 'onetime' | 'custom';

export interface RawPlan {
  id: string;
  name: string;
  cycle: PlanCycle;
  originalPrice: number;
  currency: 'CNY';
  quotaGb: number;
  resetRule: string;
  status: 'active';
}

export interface ComputedPlanPricing {
  brandSlug: string;
  planId: string;
  planName: string;
  cycle: PlanCycle;
  cycleLabel: string;
  originalPrice: number;
  displayPrice: number;
  hasExclusiveDiscount: boolean;
  discountLabel: string | null;
  monthlyEquivalentPrice: number | null;
  originalMonthlyEquivalentPrice: number | null;
  quotaGb: number;
  quotaLabel: string;
  totalAnnualQuotaGb: number | null;
  unitPricePerGb: number | null;
  unitPriceDisplay: string;
  billingSummary: string;
  primaryPriceDisplay: string;
  secondaryPriceDisplay: string;
  originalPriceDisplay: string | null;
}

const HUANQIUTI_SLUG = 'huanqiuti';
const HUANQIUTI_DISCOUNT_FACTOR = 0.8;

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatYuan(value: number): string {
  const rounded = round2(value);
  if (Number.isInteger(rounded)) {
    return `¥${rounded}`;
  }
  const s = rounded.toFixed(2);
  return `¥${s.endsWith('0') ? s.slice(0, -1) : s}`;
}

export function formatYuanFixed2IfDecimal(value: number): string {
  const rounded = round2(value);
  return Number.isInteger(rounded) ? `¥${rounded}` : `¥${rounded.toFixed(2)}`;
}

/**
 * 严格按品牌唯一 slug 锁定环球梯专属 8 折资格；严禁名称模糊匹配。
 */
export function isHuanqiutiBrandSlug(brandSlug: string): boolean {
  return brandSlug === HUANQIUTI_SLUG;
}

/**
 * 仅对环球梯套餐应用 0.8 参考系数，不改动 SSOT 原始价格。
 * 其他 19 家品牌调用该函数时直接抛出逻辑保护或原样返回原价。
 */
export function calculateHuanqiutiReferencePrice(brandSlug: string, originalPrice: number): number {
  if (!isHuanqiutiBrandSlug(brandSlug)) {
    throw new Error(`Forbidden discount call for non-huanqiuti brand: ${brandSlug}`);
  }
  return round2(originalPrice * HUANQIUTI_DISCOUNT_FACTOR);
}

export function getCycleLabel(cycle: PlanCycle): string {
  switch (cycle) {
    case 'monthly':
      return '月付';
    case 'annual':
      return '年付（按月重置）';
    case 'custom':
      return '年付（全年总量）';
    case 'onetime':
      return '不限时流量包';
  }
}

export function computePlanPricing(brandSlug: string, plan: RawPlan): ComputedPlanPricing {
  const hasExclusiveDiscount = isHuanqiutiBrandSlug(brandSlug);
  const originalPrice = round2(plan.originalPrice);
  const displayPrice = hasExclusiveDiscount
    ? calculateHuanqiutiReferencePrice(brandSlug, originalPrice)
    : originalPrice;

  const isAnnualMonthlyReset = plan.cycle === 'annual';
  const isAnnualSharedTotal = plan.cycle === 'custom';
  const isAnnual = isAnnualMonthlyReset || isAnnualSharedTotal;

  const monthlyEquivalentPrice = isAnnual
    ? round2(displayPrice / 12)
    : plan.cycle === 'monthly'
      ? displayPrice
      : null;

  const originalMonthlyEquivalentPrice = isAnnual
    ? round2(originalPrice / 12)
    : plan.cycle === 'monthly'
      ? originalPrice
      : null;

  let totalAnnualQuotaGb: number | null = null;
  let quotaLabel = '';
  let unitPricePerGb: number | null = null;

  if (isAnnualMonthlyReset) {
    totalAnnualQuotaGb = plan.quotaGb * 12;
    quotaLabel = `${plan.quotaGb}GB/月（全年合计 ${totalAnnualQuotaGb}GB）`;
    unitPricePerGb = totalAnnualQuotaGb > 0 ? displayPrice / totalAnnualQuotaGb : null;
  } else if (isAnnualSharedTotal) {
    // 严格遵守红线：全年共用总流量绝不折算为月流量
    totalAnnualQuotaGb = plan.quotaGb;
    quotaLabel = `全年共用 ${plan.quotaGb}GB`;
    unitPricePerGb = plan.quotaGb > 0 ? displayPrice / plan.quotaGb : null;
  } else if (plan.cycle === 'monthly') {
    quotaLabel = `每月 ${plan.quotaGb}GB`;
    unitPricePerGb = plan.quotaGb > 0 ? displayPrice / plan.quotaGb : null;
  } else {
    quotaLabel = `总计 ${plan.quotaGb}GB（不清零）`;
    unitPricePerGb = plan.quotaGb > 0 ? displayPrice / plan.quotaGb : null;
  }

  // 防误报格式：避免出现 "0.115 元" 触发停售正则干扰，统一写 "¥0.115/GB"
  const unitPriceDisplay =
    unitPricePerGb === null ? '—' : `¥${unitPricePerGb.toFixed(3)}/GB`;

  let primaryPriceDisplay = '';
  let secondaryPriceDisplay = '';
  let billingSummary = '';

  if (isAnnual && monthlyEquivalentPrice !== null) {
    const mStr = formatYuanFixed2IfDecimal(monthlyEquivalentPrice);
    const totalStr = formatYuan(displayPrice);
    primaryPriceDisplay = `约 ${mStr}/月`;
    if (hasExclusiveDiscount) {
      secondaryPriceDisplay = `8折参考年付 ${totalStr}（一次支付）`;
      billingSummary = `8折参考约 ${mStr}/月 · 年付 ${totalStr}（原价 ${formatYuan(originalPrice)}/年，以结账页为准）`;
    } else {
      secondaryPriceDisplay = `年付 ${totalStr}（一次支付）`;
      billingSummary = `约 ${mStr}/月 · 年付 ${totalStr}，一次支付`;
    }
  } else if (plan.cycle === 'monthly') {
    primaryPriceDisplay = `${formatYuan(displayPrice)}/月`;
    secondaryPriceDisplay = hasExclusiveDiscount ? '8折参考价 · 按月续费' : '按月续费';
    billingSummary = hasExclusiveDiscount
      ? `8折参考 ${formatYuan(displayPrice)}/月（原价 ${formatYuan(originalPrice)}/月，以结账页为准）`
      : `${formatYuan(displayPrice)}/月`;
  } else {
    primaryPriceDisplay = `${formatYuan(displayPrice)}`;
    secondaryPriceDisplay = hasExclusiveDiscount ? '8折参考价 · 一次性买断' : '一次性买断 · 不清零';
    billingSummary = hasExclusiveDiscount
      ? `8折参考 ${formatYuan(displayPrice)} 买断（原价 ${formatYuan(originalPrice)}，以结账页为准）`
      : `${formatYuan(displayPrice)} 一次性买断`;
  }

  return {
    brandSlug,
    planId: plan.id,
    planName: plan.name,
    cycle: plan.cycle,
    cycleLabel: getCycleLabel(plan.cycle),
    originalPrice,
    displayPrice,
    hasExclusiveDiscount,
    discountLabel: hasExclusiveDiscount ? '8折参考价' : null,
    monthlyEquivalentPrice,
    originalMonthlyEquivalentPrice,
    quotaGb: plan.quotaGb,
    quotaLabel,
    totalAnnualQuotaGb,
    unitPricePerGb: unitPricePerGb === null ? null : Math.round(unitPricePerGb * 10000) / 10000,
    unitPriceDisplay,
    billingSummary,
    primaryPriceDisplay,
    secondaryPriceDisplay,
    originalPriceDisplay: hasExclusiveDiscount ? formatYuan(originalPrice) : null,
  };
}
