import type { SupabaseClient } from '@supabase/supabase-js';

// Open positions shown on a company's public job board. Shared by
// /api/positions-public and the server-rendered job board page, which used
// to call that API over HTTP from inside Vercel and got no JSON back (every
// request logged "Error fetching positions: SyntaxError", so the HTML sent
// to visitors and search engines had no positions).
export async function fetchPublicPositions(supabase: SupabaseClient, slug?: string | null) {
  const now = new Date().toISOString();
  let query = supabase
    .from('openedpositions')
    .select(
      `
      id,
      position_name,
      position_description,
      position_description_detailed,
      position_end_date,
      manager_id,
      company:company!inner(
        company_logo,
        company_name,
        slug
      )
    `
    )
    // Exclude closed positions: a null position_end_date means "still open".
    .or(`position_end_date.is.null,position_end_date.gt.${now}`);

  // `company!inner` above is required for this filter to restrict rows
  // (a left join would silently ignore it and return every company's jobs).
  if (slug) {
    query = query.eq('company.slug', slug);
  }

  return query;
}
