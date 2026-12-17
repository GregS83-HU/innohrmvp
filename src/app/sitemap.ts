import type { MetadataRoute } from 'next';

// Canonical public host (NEXT_PUBLIC_SITE_URL points at the vercel.app alias).
const SITE_URL = 'https://app.hrinno.hu';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: 'monthly', priority: 1 },
    { url: `${SITE_URL}/pricing`, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${SITE_URL}/signup`, changeFrequency: 'yearly', priority: 0.8 },
    { url: `${SITE_URL}/privacy`, changeFrequency: 'yearly', priority: 0.2 },
  ];
}
