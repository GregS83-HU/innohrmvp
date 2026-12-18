// app/jobs/[slug]/performance/team/page.tsx
'use client'

import { useSessionContext } from '@supabase/auth-helpers-react'
import { useRouter, useParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Users, AlertTriangle, Target, TrendingUp } from 'lucide-react'

import { useLocale } from 'i18n/LocaleProvider'
import { useModuleAccess } from '../../../../../../hooks/useModuleAccess'
import LockedModuleNotice from '../../../../../../components/entitlements/LockedModuleNotice'
import { safeErrorInfo } from '../../../../../../lib/logSafe';
import StatusDot from '../../../../../../components/ui/StatusDot';
import { supabase } from '../../../../../../lib/supabaseClient';

interface Goal {
  id: string
  employee_id: string
  goal_title: string
  goal_description: string
  success_criteria: string
  quarter: string
  year: number
  status: string
  created_by: string
  latest_status: 'green' | 'yellow' | 'red' | null
  latest_comment: string | null
  latest_blockers: string | null
  last_update_week: string | null
  last_update_date: string | null
  employee_name: string
  manager_name: string
  created_at: string
}

interface EmployeeStats {
  employee_id: string
  employee_name: string
  total_goals: number
  active_goals: number
  red_flags: number
  yellow_flags: number
  green_flags: number
  needs_pulse: number
  pending_approval: number
}

export default function ManagerDashboard() {
  const { t } = useLocale()
  const router = useRouter()
  const { session, isLoading: sessionLoading } = useSessionContext()
  const params = useParams()
  const companySlug = params.slug as string

  const [goals, setGoals] = useState<Goal[]>([])
  // Every report, with or without goals, so members who haven't set a goal yet still appear.
  const [team, setTeam] = useState<{ user_id: string; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [weekStart, setWeekStart] = useState('')
  const [selectedView, setSelectedView] = useState<'overview' | 'red-flags' | 'pending'>('overview')
  const moduleAccess = useModuleAccess(session?.user?.id)

  const fetchWeekStart = async () => {
    try {
      const { data: week } = await supabase.rpc('get_week_start')
      setWeekStart(week as string || '')
    } catch (error) {
      console.error('Error fetching week:', safeErrorInfo(error))
    }
  }

  const fetchTeamGoals = useCallback(async () => {
    setLoading(true)
    try {
      if (!session?.user?.id || !session?.access_token) {
        console.error('No session found')
        setLoading(false)
        return
      }

      const res = await fetch(`/api/performance/goals?view=manager&user_id=${session.user.id}`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
      const data = await res.json()
      if (res.ok) {
        setGoals(data.goals || [])
        setTeam(data.team || [])
      } else {
        console.error('Error fetching team goals:', data.error)
      }
    } catch (error) {
      console.error('Error fetching team goals:', safeErrorInfo(error))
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

    fetchTeamGoals()
    fetchWeekStart()
  }, [session, sessionLoading, router, fetchTeamGoals])

  // Derived from goals + weekStart (not computed once at fetch time): the
  // week start loads in a separate request, and computing stats before it
  // arrived counted every active goal as needing a pulse update.
  const employeeStats = useMemo(() => {
    const statsMap = new Map<string, EmployeeStats>()

    team.forEach(member => {
      statsMap.set(member.user_id, {
        employee_id: member.user_id,
        employee_name: member.name,
        total_goals: 0,
        active_goals: 0,
        red_flags: 0,
        yellow_flags: 0,
        green_flags: 0,
        needs_pulse: 0,
        pending_approval: 0
      })
    })

    goals.forEach(goal => {
      if (!statsMap.has(goal.employee_id)) {
        statsMap.set(goal.employee_id, {
          employee_id: goal.employee_id,
          employee_name: goal.employee_name,
          total_goals: 0,
          active_goals: 0,
          red_flags: 0,
          yellow_flags: 0,
          green_flags: 0,
          needs_pulse: 0,
          pending_approval: 0
        })
      }

      const stats = statsMap.get(goal.employee_id)!
      stats.total_goals++

      if (goal.status === 'active') {
        stats.active_goals++
        
        if (goal.latest_status === 'red') stats.red_flags++
        else if (goal.latest_status === 'yellow') stats.yellow_flags++
        else if (goal.latest_status === 'green') stats.green_flags++

        if (!goal.last_update_week || goal.last_update_week !== weekStart) {
          stats.needs_pulse++
        }
      }

      if (goal.status === 'draft') {
        stats.pending_approval++
      }
    })

    return Array.from(statsMap.values())
  }, [goals, team, weekStart])

  const handleApproveGoal = async (goalId: string) => {
    if (!session?.user?.id || !session?.access_token) return
    try {
      const res = await fetch('/api/performance/goals/update', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          goal_id: goalId,
          status: 'active',
          user_id: session.user.id
        })
      })

      if (res.ok) {
        fetchTeamGoals()
      }
    } catch (error) {
      console.error('Error approving goal:', safeErrorInfo(error))
    }
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString()
  }

  const getActiveGoalsText = (count: number) => {
    return count === 1 
      ? t('managerDashboard.overview.employeeCard.activeGoals', { count })
      : t('managerDashboard.overview.employeeCard.activeGoals_plural', { count })
  }

  const redFlagGoals = goals.filter(g => g.status === 'active' && g.latest_status === 'red')
  const pendingGoals = goals.filter(g => g.status === 'draft')
  const totalRedFlags = redFlagGoals.length
  const totalPending = pendingGoals.length

  if (!session || loading || moduleAccess.loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-xl shadow-sm p-8 text-center">
          <div className="animate-spin w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full mx-auto mb-4"></div>
          <p className="text-slate-600">{t('managerDashboard.loading.message')}</p>
        </div>
      </div>
    )
  }

  // Locked preview for admins on a plan that doesn't include performance
  // management. Non-admin managers get nothing here at all rather than a
  // locked preview - a deliberate product decision, see MODULE_GATING_FIX.md.
  if (!moduleAccess.performanceEnabled) {
    if (!moduleAccess.isAdmin) return null
    return (
      <div className="min-h-screen bg-slate-50 p-4 sm:p-6 lg:p-8">
        <LockedModuleNotice
          feature="performance.use"
          plan={moduleAccess.plan}
          upgradeHref={moduleAccess.onboardingCompleted ? `/jobs/${companySlug}/subscription` : `/jobs/${companySlug}/onboarding`}
          reason={moduleAccess.onboardingCompleted ? 'plan' : 'onboarding'}
        />
      </div>
    )
  }

  return (
    <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="space-y-6">
        
        {/* Header */}
        <div className="bg-white rounded-xl shadow-sm p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <div className="bg-brand-100 rounded-lg p-2 sm:p-3 shrink-0">
                <Users className="w-6 h-6 sm:w-8 sm:h-8 text-brand-600" />
              </div>
              <div className="min-w-0">
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">{t('managerDashboard.header.title')}</h1>
                <p className="text-slate-600">{t('managerDashboard.header.subtitle')}</p>
              </div>
            </div>
            <button
              onClick={() => router.push(`/jobs/${companySlug}/performance`)}
              className="self-start sm:self-auto text-brand-600 hover:text-brand-700 font-medium transition-colors"
            >
              {t('managerDashboard.header.myGoalsButton')}
            </button>
          </div>
        </div>

        {/* View Selector */}
        <div className="flex flex-col sm:flex-row gap-2 bg-white rounded-xl shadow-sm p-2">
          <button
            onClick={() => setSelectedView('overview')}
            className={`flex-1 py-2 px-4 rounded-lg font-medium transition-all ${
              selectedView === 'overview'
                ? 'bg-brand-500 text-white shadow-md'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t('managerDashboard.viewSelector.overview')}
          </button>
          <button
            onClick={() => setSelectedView('red-flags')}
            className={`flex-1 py-2 px-4 rounded-lg font-medium transition-all ${
              selectedView === 'red-flags'
                ? 'bg-red-500 text-white shadow-md'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t('managerDashboard.viewSelector.redFlags', { count: totalRedFlags })}
          </button>
          <button
            onClick={() => setSelectedView('pending')}
            className={`flex-1 py-2 px-4 rounded-lg font-medium transition-all ${
              selectedView === 'pending'
                ? 'bg-brand-500 text-white shadow-md'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t('managerDashboard.viewSelector.pendingApproval', { count: totalPending })}
          </button>
        </div>

        {/* Overview View */}
        {selectedView === 'overview' && (
          <div className="space-y-6">
            {employeeStats.length === 0 ? (
              <div className="bg-white rounded-xl shadow-sm p-12 text-center">
                <Users className="w-16 h-16 text-slate-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-slate-700 mb-2">
                  {t('managerDashboard.overview.noTeamMembers.title')}
                </h3>
                <p className="text-slate-500">
                  {t('managerDashboard.overview.noTeamMembers.description')}
                </p>
              </div>
            ) : (
              employeeStats.map(employee => (
                <div key={employee.employee_id} className="bg-white rounded-xl shadow-sm overflow-hidden">
                  <div className="bg-slate-50 p-6 border-b border-slate-100">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-xl font-semibold text-slate-800">{employee.employee_name}</h3>
                        <p className="text-sm text-slate-600 mt-1">
                          {getActiveGoalsText(employee.active_goals)}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        {employee.red_flags > 0 && (
                          <div className="bg-red-100 text-red-800 px-3 py-1 rounded-full text-sm font-medium flex items-center gap-1">
                            <StatusDot status="red" size="sm" /> {employee.red_flags}
                          </div>
                        )}
                        {employee.yellow_flags > 0 && (
                          <div className="bg-yellow-100 text-yellow-800 px-3 py-1 rounded-full text-sm font-medium flex items-center gap-1">
                            <StatusDot status="yellow" size="sm" /> {employee.yellow_flags}
                          </div>
                        )}
                        {employee.green_flags > 0 && (
                          <div className="bg-green-100 text-green-800 px-3 py-1 rounded-full text-sm font-medium flex items-center gap-1">
                            <StatusDot status="green" size="sm" /> {employee.green_flags}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  
                  <div className="p-6">
                    <div className="grid grid-cols-3 gap-4 mb-4">
                      <div className="text-center">
                        <p className="text-2xl font-bold text-slate-800">{employee.active_goals}</p>
                        <p className="text-xs text-slate-600">
                          {t('managerDashboard.overview.employeeCard.stats.active')}
                        </p>
                      </div>
                      <div className="text-center">
                        <p className="text-2xl font-bold text-yellow-600">{employee.needs_pulse}</p>
                        <p className="text-xs text-slate-600">
                          {t('managerDashboard.overview.employeeCard.stats.needsPulse')}
                        </p>
                      </div>
                      <div className="text-center">
                        <p className="text-2xl font-bold text-brand-600">{employee.pending_approval}</p>
                        <p className="text-xs text-slate-600">
                          {t('managerDashboard.overview.employeeCard.stats.pending')}
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          // Filter to show only this employee's goals
                          const employeeGoals = goals.filter(g => g.employee_id === employee.employee_id)
                          if (employeeGoals.length > 0) {
                            // Navigate to first goal detail
                            router.push(`/jobs/${companySlug}/performance/goals/${employeeGoals[0].id}`)
                          }
                        }}
                        disabled={employee.total_goals === 0}
                        className="flex-1 bg-brand-500 text-white py-2 px-4 rounded-lg font-medium hover:bg-brand-600 transition-colors text-sm disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-default"
                      >
                        {employee.total_goals === 0
                          ? t('managerDashboard.overview.employeeCard.noGoals')
                          : t('managerDashboard.overview.employeeCard.viewGoalsButton')}
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Red Flags View */}
        {selectedView === 'red-flags' && (
          <div className="bg-white rounded-xl shadow-sm overflow-hidden">
            <div className="p-6 border-b border-slate-100">
              <h2 className="text-xl font-semibold text-slate-800 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-red-600" />
                {t('managerDashboard.redFlags.title')}
              </h2>
            </div>
            
            {redFlagGoals.length === 0 ? (
              <div className="p-12 text-center">
                <Target className="w-16 h-16 text-slate-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-slate-700 mb-2">
                  {t('managerDashboard.redFlags.noRedFlags.title')}
                </h3>
                <p className="text-slate-500">
                  {t('managerDashboard.redFlags.noRedFlags.description')}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {redFlagGoals.map(goal => (
                  <div 
                    key={goal.id} 
                    className="p-6 hover:bg-slate-50 transition-colors cursor-pointer"
                    onClick={() => router.push(`/jobs/${companySlug}/performance/goals/${goal.id}`)}
                  >
                    <div className="flex items-start gap-4">
                      <div className="pt-1.5 flex-shrink-0"><StatusDot status="red" size="lg" /></div>
                      <div className="flex-1">
                        <div className="flex items-start justify-between mb-2">
                          <div>
                            <h3 className="font-semibold text-slate-800">{goal.goal_title}</h3>
                            <p className="text-sm text-slate-600">{goal.employee_name}</p>
                          </div>
                        </div>
                        
                        {goal.latest_blockers && (
                          <div className="bg-red-50 border border-red-200 rounded-lg p-3 mt-3">
                            <p className="text-sm font-medium text-red-800 mb-1">
                              {t('managerDashboard.redFlags.blockers')}
                            </p>
                            <p className="text-sm text-slate-700">{goal.latest_blockers}</p>
                          </div>
                        )}
                        
                        {goal.latest_comment && (
                          <div className="bg-slate-50 rounded-lg p-3 mt-2">
                            <p className="text-sm text-slate-700">{goal.latest_comment}</p>
                          </div>
                        )}
                        
                        <div className="flex items-center gap-2 mt-3 text-xs text-slate-500">
                          <span>
                            {t('managerDashboard.redFlags.updated', { date: formatDate(goal.last_update_date!) })}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Pending Approval View */}
        {selectedView === 'pending' && (
          <div className="bg-white rounded-xl shadow-sm overflow-hidden">
            <div className="p-6 border-b border-slate-100">
              <h2 className="text-xl font-semibold text-slate-800 flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-brand-600" />
                {t('managerDashboard.pendingApproval.title')}
              </h2>
            </div>
            
            {pendingGoals.length === 0 ? (
              <div className="p-12 text-center">
                <Target className="w-16 h-16 text-slate-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-slate-700 mb-2">
                  {t('managerDashboard.pendingApproval.noPending.title')}
                </h3>
                <p className="text-slate-500">
                  {t('managerDashboard.pendingApproval.noPending.description')}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {pendingGoals.map(goal => (
                  <div key={goal.id} className="p-6 hover:bg-slate-50 transition-colors">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <h3 className="font-semibold text-slate-800 mb-2">{goal.goal_title}</h3>
                        <p className="text-sm text-slate-600 mb-2">{goal.employee_name}</p>
                        <p className="text-sm text-slate-700 mb-3">{goal.goal_description}</p>
                        {goal.success_criteria && (
                          <div className="bg-brand-50 rounded-lg p-3 mb-3">
                            <p className="text-xs font-medium text-brand-800 mb-1">
                              {t('managerDashboard.pendingApproval.successCriteria')}
                            </p>
                            <p className="text-sm text-slate-700">{goal.success_criteria}</p>
                          </div>
                        )}
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleApproveGoal(goal.id)}
                            className="bg-green-500 text-white py-2 px-4 rounded-lg font-medium hover:bg-green-600 transition-all text-sm"
                          >
                            {t('managerDashboard.pendingApproval.approveButton')}
                          </button>
                          <button
                            onClick={() => router.push(`/jobs/${companySlug}/performance/goals/${goal.id}`)}
                            className="bg-slate-200 text-slate-700 py-2 px-4 rounded-lg font-medium hover:bg-slate-300 transition-all text-sm"
                          >
                            {t('managerDashboard.pendingApproval.viewDetailsButton')}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  )
}