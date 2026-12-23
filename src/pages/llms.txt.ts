import type { APIRoute } from 'astro';
import { ARTICLES, ARTICLE_COUNTS } from '../lib/articles';
import { BRANDS_ORDERED, SITE_INFO, SSOT_COUNTS } from '../lib/ssot';

export const GET: APIRoute = () => {
  const totalUniqueFaqs = SSOT_COUNTS.uniqueFaqs + ARTICLE_COUNTS.faqs;
  const lines = [
    `# ${SITE_INFO.name}`,
    '',
    `> 独立消费者视角的跨境网络服务评测与资费索引参考（${SITE_INFO.url}）。`,
    '',
    `- 收录品牌数：${SSOT_COUNTS.brands}`,
    `- 归档参考套餐：${SSOT_COUNTS.plans} 档`,
    `- 专题长文数：${ARTICLE_COUNTS.published} 篇`,
    `- 唯一问答总数：${totalUniqueFaqs} 条（通用 ${SSOT_COUNTS.siteFaqs} + 专题文章 ${ARTICLE_COUNTS.faqs} + 品牌 ${SSOT_COUNTS.brandFaqs}）`,
    `- 资料口径日期：${SITE_INFO.referenceDate}`,
    '',
    '## 核心入口',
    `- [首页](${SITE_INFO.url})`,
    `- [综合榜单](${SITE_INFO.url}rankings/)`,
    `- [套餐资费索引](${SITE_INFO.url}plans/)`,
    `- [品牌档案库](${SITE_INFO.url}brands/)`,
    `- [测评文库](${SITE_INFO.url}articles/)`,
    `- [常见问答中心](${SITE_INFO.url}faq/)`,
    `- [横向对比](${SITE_INFO.url}compare/)`,
    `- [单 GB 与预算工具](${SITE_INFO.url}tools/)`,
    `- [评测与排序方法](${SITE_INFO.url}methodology/)`,
    `- [商业合作披露](${SITE_INFO.url}disclosure/)`,
    '',
    `## 专题长文（${ARTICLE_COUNTS.published} 篇）`,
    ...ARTICLES.map(
      (a) => `- [${a.title}](${SITE_INFO.url}articles/${a.slug}/) — ${a.topicLabel}`,
    ),
    '',
    '## 20 家核心品牌档案',
    ...BRANDS_ORDERED.map(
      (b) => `- [#${b.rank} ${b.name}](${SITE_INFO.url}brands/${b.slug}/) — ${b.lineAttribute} · ${b.protocols.join('/')}`,
    ),
  ];

  return new Response(lines.join('\n') + '\n', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
