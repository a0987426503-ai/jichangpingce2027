import type { APIRoute } from 'astro';
import { ARTICLES } from '../lib/articles';
import { BRANDS_ORDERED, SITE_INFO } from '../lib/ssot';

export const GET: APIRoute = () => {
  const articleItems = ARTICLES.map(
    (a) => `    <item>
      <title><![CDATA[${a.title}]]></title>
      <link>${SITE_INFO.url}articles/${a.slug}/</link>
      <guid>${SITE_INFO.url}articles/${a.slug}/</guid>
      <description><![CDATA[${a.description}]]></description>
      <pubDate>${new Date(`${a.datePublished}T00:00:00Z`).toUTCString()}</pubDate>
    </item>`,
  );

  const brandItems = BRANDS_ORDERED.map(
    (b) => `    <item>
      <title><![CDATA[#${b.rank} ${b.name} 品牌档案与资费解析]]></title>
      <link>${SITE_INFO.url}brands/${b.slug}/</link>
      <guid>${SITE_INFO.url}brands/${b.slug}/</guid>
      <description><![CDATA[${b.positioning}]]></description>
      <pubDate>${new Date(`${b.verifiedAt}T00:00:00Z`).toUTCString()}</pubDate>
    </item>`,
  );

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${SITE_INFO.name}</title>
    <link>${SITE_INFO.url}</link>
    <description>独立消费者视角的跨境网络服务评测与资费索引参考</description>
    <language>zh-CN</language>
${[...articleItems, ...brandItems].join('\n')}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
