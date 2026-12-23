import { SITE_INFO, type ResolvedBrand } from './ssot';
import type { FaqItemRecord } from './schema-types';

export function buildWebSiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_INFO.name,
    url: SITE_INFO.url,
    inLanguage: 'zh-CN',
    description:
      '独立消费者视角的跨境网络服务评测与资费索引参考，提供透明计费周期对比、20 家品牌档案与实用选型工具。',
    potentialAction: {
      '@type': 'SearchAction',
      target: `${SITE_INFO.url}search/?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildOrganizationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_INFO.name,
    url: SITE_INFO.url,
    logo: `${SITE_INFO.url}favicon.svg`,
    sameAs: [SITE_INFO.telegramUrl],
  };
}

export function buildBreadcrumbJsonLd(items: Array<{ name: string; url: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

/**
 * 严格与页面可见 FAQ DOM 1:1 对应的 FAQPage JSON-LD 构造器。
 */
export function buildFaqPageJsonLd(faqs: FaqItemRecord[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  };
}

export function buildRankingItemListJsonLd(brands: ResolvedBrand[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `${SITE_INFO.name} 20 家服务商综合榜单`,
    numberOfItems: brands.length,
    itemListElement: brands.map((brand) => ({
      '@type': 'ListItem',
      position: brand.rank,
      name: brand.name,
      url: `${SITE_INFO.url}brands/${brand.slug}/`,
    })),
  };
}

export function buildArticleJsonLd(article: {
  title: string;
  description: string;
  slug: string;
  datePublished: string;
  dateModified: string;
  primaryKeyword: string;
}) {
  const url = `${SITE_INFO.url}articles/${article.slug}/`;
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.description,
    keywords: article.primaryKeyword,
    inLanguage: 'zh-CN',
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': url,
    },
    datePublished: `${article.datePublished}T00:00:00+08:00`,
    dateModified: `${article.dateModified}T00:00:00+08:00`,
    image: `${SITE_INFO.url}favicon.svg`,
    author: {
      '@type': 'Organization',
      name: SITE_INFO.name,
      url: SITE_INFO.url,
    },
    publisher: {
      '@type': 'Organization',
      name: SITE_INFO.name,
      url: SITE_INFO.url,
      logo: {
        '@type': 'ImageObject',
        url: `${SITE_INFO.url}favicon.svg`,
      },
    },
  };
}
