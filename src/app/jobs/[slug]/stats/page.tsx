import { createServerClient } from '../../../../../lib/supabaseServerClient'
import StatsTable from './StatsTable'
import { Analytics } from "@vercel/analytics/next"
import { getServerTranslation } from '../../../../i18n/server-translations'
import { cookies } from 'next/headers'
import { LOCALE_COOKIE, defaultLocale } from '../../../../i18n/config'
import { safeErrorInfo } from '../../../../../lib/logSafe';
import { requireRecruiterSession } from '../../../../../lib/authz';

type Candidat = {
  candidat_firstname: string
  candidat_lastname: string
  cv_text: string
  cv_file: string
  created_at: string
  candidat_email: string
  candidat_phone: string
}

type PositionToCandidatRow = {
  candidat_score: number | null
  candidat_ai_analyse: string | null
  candidat_id: number
  candidat_comment: string | null
  candidat_next_step: string | null
  source: string | null
  candidats: Candidat | null
  interview_score: number | null
  interview_summary: string | null
}

export default async function StatsPage({
  searchParams,
}: {
  searchParams: Promise<{ positionId?: string }>
}) {
  // Get locale from cookies
  const cookieStore = await cookies()
  const locale = cookieStore.get(LOCALE_COOKIE)?.value || defaultLocale
  const t = getServerTranslation(locale)

  const params = await searchParams
  const positionId = params.positionId

  if (!positionId) {
    return (
      <div className="w-full max-w-7xl mx-auto px-4 py-8">
        <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
          <p className="text-red-700">{t('statsPage.error.missingPositionId')}</p>
        </div>
      </div>
    )
  }

  const supabase = createServerClient()

  // Candidates (names, contact details, CVs) are for the company's recruiters
  // only. Plain employees could open this page and see the whole pipeline.
  const { data: positionCompany } = await supabase
    .from('openedpositions')
    .select('company_id')
    .eq('id', Number(positionId))
    .maybeSingle()
  const access = await requireRecruiterSession(
    supabase,
    positionCompany?.company_id != null ? Number(positionCompany.company_id) : undefined
  )
  if (!access.authorized) {
    const key = access.status === 401 ? 'statsPage.error.loginRequired' : 'statsPage.error.recruitersOnly'
    return (
      <div className="w-full max-w-7xl mx-auto px-4 py-8">
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-6 text-center">
          <p className="text-slate-700">{t(key)}</p>
        </div>
      </div>
    )
  }

  const { data, error } = await supabase
    .from('position_to_candidat')
    .select(`
      candidat_score,
      candidat_ai_analyse,
      candidat_id,
      candidat_comment,
      candidat_next_step,
      source,
      candidats (
        candidat_firstname,
        candidat_lastname,
        cv_text,
        cv_file,
        created_at,
        candidat_email,
        candidat_phone
      ),
      interview_score,
      interview_summary
    `)
    .eq('position_id', Number(positionId)) as {
      data: PositionToCandidatRow[] | null
      error: unknown
    }

 
  // Not logged in (or not allowed): the database refuses (42501). Ask the
  // visitor to log in instead of showing, and logging, a loading error.
  if (error && (error as { code?: string }).code === '42501') {
    return (
      <div className="w-full max-w-7xl mx-auto px-4 py-8">
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-6 text-center">
          <p className="text-slate-700">{t('statsPage.error.loginRequired')}</p>
        </div>
      </div>
    )
  }

  if (error) {
    console.error('Erreur chargement stats:', safeErrorInfo(error))
    return (
      <div className="w-full max-w-7xl mx-auto px-4 py-8">
        <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
          <p className="text-red-700">{t('statsPage.error.loadingError')}</p>
        </div>
      </div>
    )
  }
  const { data: positionData, error: positionError } = await supabase
  .from('openedpositions')
  .select('position_name')
  .eq('id', Number(positionId))
  .single()

if (positionError) console.error('Position name fetch failed:', safeErrorInfo(positionError))

  if (!data || data.length === 0) {
    return (
      <div className="w-full max-w-7xl mx-auto px-4 py-8">
        <div className="bg-brand-50 border border-brand-200 rounded-lg p-6 text-center">
          <p className="text-brand-700">{t('statsPage.noCandidates')}</p>
        </div>
      </div>
    )
  }
  return (
    <main className="w-full max-w-7xl mx-auto px-0 sm:px-4 lg:px-6">
      <StatsTable rows={data} positionName={positionData?.position_name ?? null} />
      <Analytics />
    </main>
  )
}