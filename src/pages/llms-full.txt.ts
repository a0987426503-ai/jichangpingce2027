import type { APIRoute } from 'astro';
import { ARTICLES } from '../lib/articles';
import { BRANDS_ORDERED, SITE_FAQS, SITE_INFO } from '../lib/ssot';

export const GET: APIRoute = () => {
  const lines: string[] = [
    `# ${SITE_INFO.name} — 完整参考摘要`,
    '',
    `正式域名：${SITE_INFO.url}`,
    `归档口径：${SITE_INFO.archiveLabel}`,
    `联系渠道：Telegram ${SITE_INFO.telegramHandle} (${SITE_INFO.telegramUrl})`,
    '',
    '## 专题指南长文摘要',
  ];

  for (const a of ARTICLES) {
    lines.push(
      `### ${a.title} (${SITE_INFO.url}articles/${a.slug}/)`,
      `- 分类：${a.topicLabel} | 发布：${a.datePublished} | 关键词：${a.primaryKeyword}`,
      `- 核心结论：${a.answerFirst}`,
      '',
    );
  }

  lines.push('## 通用问答');
  for (const f of SITE_FAQS) {
    lines.push(`### ${f.question}`, f.answer, '');
  }

  lines.push('## 20 家品牌档案与套餐摘要');
  for (const b of BRANDS_ORDERED) {
    lines.push(
      `### #${b.rank} ${b.name} (${SITE_INFO.url}brands/${b.slug}/)`,
      `- 线路：${b.lineAttribute} | 协议：${b.protocols.join(' / ')} | 优惠码：${b.couponCode ?? '暂无公开记录'}`,
      `- 简述：${b.positioning}`,
    );
    for (const p of b.computedPlans) {
      lines.push(`  - ${p.planName} [${p.cycleLabel}]：${p.billingSummary} | ${p.quotaLabel} | ${p.unitPriceDisplay}`);
    }
    lines.push('');
  }

  return new Response(lines.join('\n') + '\n', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
