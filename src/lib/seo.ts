import { SITE_INFO } from './ssot';

export interface SeoMetaProps {
  title: string;
  description: string;
  canonicalPath: string;
  noindex?: boolean;
  ogType?: 'website' | 'article';
}

export function buildCanonicalUrl(pathname: string): string {
  const normalized = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const withSlash =
    normalized.endsWith('/') || normalized.endsWith('.html') ? normalized : `${normalized}/`;
  return new URL(withSlash, SITE_INFO.url).toString();
}
