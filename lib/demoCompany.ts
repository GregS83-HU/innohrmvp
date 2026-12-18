import { createClient } from '@supabase/supabase-js'

// The public demo company (/jobs/demo). Anyone can sign in to it with the
// one-click demo profiles, so it must never reach real billing actions.
export const DEMO_COMPANY_SLUG = 'demo'

export async function isDemoCompany(companyId: number | string): Promise<boolean> {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    process.env.SUPABASE_SERVICE_ROLE_KEY || '',
    { auth: { persistSession: false, autoRefreshToken: false } }
  )
  const { data } = await supabase.from('company').select('slug').eq('id', companyId).maybeSingle()
  return data?.slug === DEMO_COMPANY_SLUG
}
