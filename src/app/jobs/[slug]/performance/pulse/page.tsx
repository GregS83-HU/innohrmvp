'use client'

import { useSessionContext } from '@supabase/auth-helpers-react'
import { useRouter, useParams } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { Calendar, AlertCircle, CheckCircle, ArrowLeft } from 'lucide-react'

import { useLocale } from 'i18n/LocaleProvider'
import { safeErrorInfo } from '../../../../../../lib/logSafe';
import StatusDot from '../../../../../../components/ui/StatusDot';
import { supabase } from '../../../../../../lib/supabaseClient';

interface Goal {
  id: string
  goal_title: string
  last_update_week: string | null
  status: 'active' | 'inactive'
}

interface ApiGoalsResponse {
  goals: Goal[]
}

interface PulseData {
  [goalId: string]: {
    status: 'green' | 'yellow' | 'red'
    progress_comment: string
    blockers: string
  }
}

export default function WeeklyPulsePage() {
  const { t } = useLocale()
  const router = useRouter()
  const { session, isLoading: sessionLoading } = useSessionContext()
  const params = useParams()
  const companySlug = params.slug as string

  const [goals, setGoals] = useState<Goal[]>([])
  const [pulseData, setPulseData] = useState<PulseData>({})
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [weekStart, setWeekStart] = useState('')
  const [message, setMessage] = useState<{ text: string; type: 'error' | 'success' } | null>(null)

  const fetchGoalsNeedingPulse = useCallback(async (userId: string) => {
    setLoading(true)
    try {
      const { data: week } = await supabase.rpc('get_week_start')
      setWeekStart((week as string) || '')

      if (!session?.access_token) {
        setLoading(false)
        return
      }

      const res = await fetch(`/api/performance/goals?view=employee&user_id=${userId}`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
      const data: ApiGoalsResponse = await res.json()
      
      if (res.ok) {
        const activeGoals = data.goals.filter(g => g.status === 'active')
        const needsPulse = activeGoals.filter(g => !g.last_update_week || g.last_update_week !== (week as string))
        
        setGoals(needsPulse)
        
        const initialData: PulseData = {}
        needsPulse.forEach(goal => {
          initialData[goal.id] = {
            status: 'green',
            progress_comment: '',
            blockers: ''
          }
        })
        setPulseData(initialData)
      }
    } catch (error) {
      console.error('Error fetching goals:', safeErrorInfo(error))
    }
    setLoading(false)
  }, [session])

  useEffect(() => {
    // Wait for the stored session to load: redirecting on the first
    // render (session still null) bounced signed-in users away.
    if (sessionLoading) return
    if (!session) {
      router.push('/')
      return
    }

    fetchGoalsNeedingPulse(session.user.id)
  }, [session, sessionLoading, router, fetchGoalsNeedingPulse])

  const updatePulse = (goalId: string, field: keyof PulseData[string], value: string) => {
    setPulseData(prev => ({
      ...prev,
      [goalId]: {
        ...prev[goalId],
        [field]: value
      }
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setMessage(null)

    try {
      if (!session?.user?.id || !session?.access_token) {
        setMessage({ text: t('weeklyPulsePage.messages.noSession'), type: 'error' })
        return
      }

      const promises = goals.map(goal =>
        fetch('/api/performance/pulse/submit', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            goal_id: goal.id,
            employee_id: session.user.id,
            ...pulseData[goal.id]
          })
        })
      )
      
      const results = await Promise.all(promises)
      const allSuccessful = results.every(r => r.ok)
      
      if (allSuccessful) {
        setMessage({ text: t('weeklyPulsePage.messages.submitSuccess'), type: 'success' })
        setTimeout(() => {
          router.push(`/jobs/${companySlug}/performance`)
        }, 1500)
      } else {
        setMessage({ text: t('weeklyPulsePage.messages.submitFailed'), type: 'error' })
      }
    } catch (error) {
      setMessage({ text: t('weeklyPulsePage.messages.error', { message: (error as Error).message }), type: 'error' })
    }

    setSubmitting(false)
  }

  const getStatusButtonClass = (goalId: string, status: 'green' | 'yellow' | 'red') => {
    const isSelected = pulseData[goalId]?.status === status
    const baseClass = 'flex-1 py-3 px-4 rounded-lg font-medium transition-all text-center'
    
    if (isSelected) {
      switch (status) {
        case 'green':
          return `${baseClass} bg-green-500 text-white shadow-md`
        case 'yellow':
          return `${baseClass} bg-yellow-500 text-white shadow-md`
        case 'red':
          return `${baseClass} bg-red-500 text-white shadow-md`
      }
    }
    
    switch (status) {
      case 'green':
        return `${baseClass} bg-green-50 text-green-700 hover:bg-green-100 border border-green-200`
      case 'yellow':
        return `${baseClass} bg-yellow-50 text-yellow-700 hover:bg-yellow-100 border border-yellow-200`
      case 'red':
        return `${baseClass} bg-red-50 text-red-700 hover:bg-red-100 border border-red-200`
    }
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString()
  }

  if (!session || loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-xl shadow-sm p-8 text-center">
          <div className="animate-spin w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full mx-auto mb-4"></div>
          <p className="text-slate-600">{t('weeklyPulsePage.loading.message')}</p>
        </div>
      </div>
    )
  }

  if (goals.length === 0) {
    return (
      <main className="w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="bg-white rounded-xl shadow-sm p-12 text-center">
          <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-slate-800 mb-2">{t('weeklyPulsePage.allCaughtUp.title')}</h2>
          <p className="text-slate-600 mb-6">{t('weeklyPulsePage.allCaughtUp.description')}</p>
          <button
            onClick={() => router.push(`/jobs/${companySlug}/performance`)}
            className="bg-brand-600 hover:bg-brand-700 text-white py-3 px-6 rounded-lg font-medium transition-all"
          >
            {t('weeklyPulsePage.allCaughtUp.backButton')}
          </button>
        </div>
      </main>
    )
  }

  return (
    <main className="w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="space-y-6">
        
        {/* Header */}
        <div className="bg-white rounded-xl shadow-sm p-6">
          <button
            onClick={() => router.push(`/jobs/${companySlug}/performance`)}
            className="flex items-center gap-2 text-slate-600 hover:text-slate-800 mb-4 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('weeklyPulsePage.header.backButton')}
          </button>
          <div className="flex items-center gap-4">
            <div className="bg-brand-100 rounded-lg p-3">
              <Calendar className="w-8 h-8 text-brand-600" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-slate-800">{t('weeklyPulsePage.header.title')}</h1>
              <p className="text-slate-600">
                {t('weeklyPulsePage.header.weekStarting', { date: formatDate(weekStart) })}
              </p>
            </div>
          </div>
        </div>

        {/* Info Box */}
        <div className="bg-brand-50 border border-brand-200 rounded-xl p-4">
          <div className="flex gap-3">
            <AlertCircle className="w-5 h-5 text-brand-600 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-slate-700">
              <p className="font-medium mb-1">{t('weeklyPulsePage.infoBox.title')}</p>
              <p>{t('weeklyPulsePage.infoBox.statusLegend')}</p>
            </div>
          </div>
        </div>

        {message && (
          <div className={`rounded-xl p-4 ${
            message.type === 'success' 
              ? 'bg-green-50 border border-green-200' 
              : 'bg-red-50 border border-red-200'
          }`}>
            <div className="flex items-center gap-2">
              {message.type === 'success' ? (
                <CheckCircle className="w-5 h-5 text-green-600" />
              ) : (
                <AlertCircle className="w-5 h-5 text-red-600" />
              )}
              <p className={`font-medium ${
                message.type === 'success' ? 'text-green-800' : 'text-red-800'
              }`}>
                {message.text}
              </p>
            </div>
          </div>
        )}

        {/* Pulse Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {goals.map((goal, index) => (
            <div key={goal.id} className="bg-white rounded-xl shadow-sm overflow-hidden">
              <div className="bg-slate-50 p-6 border-b border-slate-100">
                <h3 className="font-semibold text-slate-800 text-lg">
                  {t('weeklyPulsePage.form.goalLabel', { number: index + 1, title: goal.goal_title })}
                </h3>
              </div>
              
              <div className="p-6 space-y-4">
                {/* Status Selection */}
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-3">
                    {t('weeklyPulsePage.form.statusQuestion')}
                  </label>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => updatePulse(goal.id, 'status', 'green')}
                      className={getStatusButtonClass(goal.id, 'green')}
                    >
                      <span className="inline-flex items-center gap-2"><StatusDot status="green" />{t('weeklyPulsePage.form.statusButtons.onTrack')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updatePulse(goal.id, 'status', 'yellow')}
                      className={getStatusButtonClass(goal.id, 'yellow')}
                    >
                      <span className="inline-flex items-center gap-2"><StatusDot status="yellow" />{t('weeklyPulsePage.form.statusButtons.someIssues')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updatePulse(goal.id, 'status', 'red')}
                      className={getStatusButtonClass(goal.id, 'red')}
                    >
                      <span className="inline-flex items-center gap-2"><StatusDot status="red" />{t('weeklyPulsePage.form.statusButtons.blocked')}</span>
                    </button>
                  </div>
                </div>

                {/* Progress Comment */}
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">
                    {t('weeklyPulsePage.form.progressUpdate.label')}
                  </label>
                  <textarea
                    value={pulseData[goal.id]?.progress_comment || ''}
                    onChange={(e) => updatePulse(goal.id, 'progress_comment', e.target.value)}
                    className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent resize-none"
                    rows={3}
                    placeholder={t('weeklyPulsePage.form.progressUpdate.placeholder')}
                  />
                </div>

                {/* Blockers */}
                {pulseData[goal.id]?.status === 'red' && (
                  <div>
                    <label className="block text-sm font-semibold text-red-700 mb-2">
                      {t('weeklyPulsePage.form.blockers.label')} {t('weeklyPulsePage.form.blockers.required')}
                    </label>
                    <textarea
                      value={pulseData[goal.id]?.blockers || ''}
                      onChange={(e) => updatePulse(goal.id, 'blockers', e.target.value)}
                      className="w-full px-4 py-3 border border-red-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent resize-none bg-red-50"
                      rows={2}
                      placeholder={t('weeklyPulsePage.form.blockers.placeholder')}
                      required
                    />
                  </div>
                )}
              </div>
            </div>
          ))}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 text-white py-4 px-6 rounded-lg font-medium transition-all shadow-md hover:shadow-lg transform disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
          >
            {submitting ? (
              <>
                <div className="animate-spin w-5 h-5 border-2 border-white border-t-transparent rounded-full"></div>
                {t('weeklyPulsePage.form.submitButton.submitting')}
              </>
            ) : (
              <>
                <CheckCircle className="w-5 h-5" />
                {t('weeklyPulsePage.form.submitButton.submit')}
              </>
            )}
          </button>
        </form>
      </div>
    </main>
  )
}