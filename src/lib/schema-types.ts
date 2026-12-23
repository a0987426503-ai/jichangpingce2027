import { z } from 'zod';

export const RankingRuleSchema = z.enum([
  'fixed_rank_1',
  'fixed_rank_2',
  'fixed_rank_3',
  'persisted_random_4_to_6',
  'fixed_rank_7',
  'fixed_rank_8',
  'fixed_rank_9',
  'persisted_random_10_to_20',
]);

export const PlanSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  cycle: z.enum(['monthly', 'annual', 'onetime', 'custom']),
  originalPrice: z.number().positive(),
  currency: z.literal('CNY'),
  quotaGb: z.number().positive(),
  resetRule: z.string().min(1),
  status: z.literal('active'),
});

export const BrandSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  officialUrl: z.string().url().nullable(),
  affiliateUrl: z.string().url(),
  inviteCode: z.string().min(1),
  couponCode: z.string().min(1).nullable(),
  lineAttribute: z.string().min(1),
  protocols: z.array(z.string().min(1)).min(1),
  positioning: z.string().min(10),
  pricingCharacter: z.string().min(20),
  fitFor: z.array(z.string().min(2)).min(2),
  watchOuts: z.array(z.string().min(4)).min(1),
  sourceNote: z.string().min(4),
  verifiedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dataStatus: z.enum(['verified_archive', 'unknown']),
  plans: z.array(PlanSchema).min(1),
});

export const FaqItemSchema = z.object({
  id: z.string().min(1),
  scope: z.enum(['brand', 'site']),
  brandSlug: z.string().nullable(),
  category: z.string().min(1),
  question: z.string().min(6),
  answer: z.string().min(50),
  showOnHome: z.boolean().default(false),
});

export const RankingsLockSchema = z.object({
  schemaVersion: z.string(),
  projectDomain: z.literal('jichangpingce2027.click'),
  lockedAt: z.string(),
  note: z.string(),
  order: z
    .array(
      z.object({
        rank: z.number().int().min(1).max(20),
        slug: z.string().min(1),
        name: z.string().min(1),
        rule: RankingRuleSchema,
      }),
    )
    .length(20),
});

export const ArticleSectionSchema = z.object({
  heading: z.string().min(4),
  paragraphs: z.array(z.string().min(20)).min(1),
  bullets: z.array(z.string().min(6)).optional(),
});

export const ArticleTableSchema = z.object({
  caption: z.string().min(4),
  headers: z.array(z.string().min(1)).min(2),
  rows: z.array(z.array(z.string().min(1)).min(2)).min(2),
});

export const ArticleInternalLinkSchema = z.object({
  label: z.string().min(2),
  url: z.string().startsWith('/'),
  note: z.string().min(4),
});

export const ArticleFaqSchema = z.object({
  id: z.string().min(1),
  question: z.string().min(6),
  answer: z.string().min(50),
});

export const ArticleSchema = z.object({
  id: z.string().regex(/^JCPC-\d{3}$/),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(10),
  seoTitle: z.string().min(10),
  description: z.string().min(30),
  primaryKeyword: z.string().min(2),
  intentType: z.string().min(2),
  topicSlug: z.string().min(2),
  topicLabel: z.string().min(2),
  datePublished: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dateModified: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  readingMinutes: z.number().int().min(3).max(20),
  answerFirst: z.string().min(40),
  sections: z.array(ArticleSectionSchema).min(3),
  table: ArticleTableSchema.optional(),
  relatedBrands: z.array(z.string().min(1)).default([]),
  internalLinks: z.array(ArticleInternalLinkSchema).min(2),
  faqs: z.array(ArticleFaqSchema).length(10),
});

export type BrandRecord = z.infer<typeof BrandSchema>;
export type FaqItemRecord = z.infer<typeof FaqItemSchema>;
export type RankingsLockRecord = z.infer<typeof RankingsLockSchema>;
export type ArticleRecord = z.infer<typeof ArticleSchema>;
