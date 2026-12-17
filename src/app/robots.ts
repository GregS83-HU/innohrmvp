import type { MetadataRoute } from 'next';

// Canonical public host (NEXT_PUBLIC_SITE_URL points at the vercel.app alias).
const SITE_URL = 'https://app.hrinno.hu';

// Public marketing-style pages may be indexed; the API and the logged-in
// company workspaces (/jobs/<company>/...) are not useful in search results.
// Public job boards are linked from each company's own site.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/pricing', '/signup', '/privacy', '/cookies'],
        disallow: ['/api/', '/reset-password', '/jobs/*/admin', '/jobs/*/subscription', '/jobs/*/users-creation'],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
