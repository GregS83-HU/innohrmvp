// app/api/performance/goals/route.ts
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { requireSelf } from '../../../../../lib/authz';
import { safeErrorInfo } from '../../../../../lib/logSafe';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const view = searchParams.get('view') // 'employee' or 'manager'
    const employee_id = searchParams.get('employee_id') // for manager viewing specific employee
    const user_id = searchParams.get('user_id') // current user's ID
    
    if (!user_id) {
      return NextResponse.json({ error: 'user_id is required' }, { status: 400 })
    }

    // Caller must genuinely be user_id - previously trusted outright,
    // letting anyone read anyone's own goals via the employee view.
    const authCheck = await requireSelf(request, user_id)
    if (!authCheck.authorized) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status })
    }

    // Service-role client with no cookie storage: building a cookie-backed
    // @supabase/ssr client here made it read the browser's auth-helpers
    // session cookie, reject its format and send it back deleted, which
    // signed the user out on every performance page load.
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } }
    )
    
    if (view === 'manager') {
      // Get manager's direct reports from user_profiles (same as timeclock route)
      const { data: reports, error: teamError } = await supabase
        .from('user_profiles')
        .select('user_id')
        .eq('manager_id', user_id)

      if (teamError) {
        console.error('Team fetch error:', safeErrorInfo(teamError))
        return NextResponse.json({ error: 'Failed to fetch team' }, { status: 500 })
      }

      const reportIds = (reports ?? []).map(m => m.user_id as string)
      if (reportIds.length === 0) {
        return NextResponse.json({ goals: [], team: [] })
      }

      // A manager link can point across companies (e.g. a user of another
      // company whose profile names this manager): only reports who share a
      // company with the manager belong to the team.
      const { data: memberships, error: membershipError } = await supabase
        .from('company_to_users')
        .select('user_id, company_id')
        .in('user_id', [user_id, ...reportIds])

      if (membershipError) {
        console.error('Team company fetch error:', safeErrorInfo(membershipError))
        return NextResponse.json({ error: 'Failed to fetch team' }, { status: 500 })
      }

      const managerCompanies = new Set(
        (memberships ?? []).filter(m => m.user_id === user_id).map(m => String(m.company_id))
      )
      const employeeIds = reportIds.filter(id =>
        (memberships ?? []).some(m => m.user_id === id && managerCompanies.has(String(m.company_id)))
      )

      if (employeeIds.length === 0) {
        return NextResponse.json({ goals: [], team: [] })
      }

      // If a specific employee is requested, it must actually be one of
      // this manager's real reports - previously this check was computed
      // (employeeIds, above) and then silently discarded, so any
      // employee_id was accepted regardless of team membership.
      let targetIds: string[]
      if (employee_id) {
        if (!employeeIds.includes(employee_id)) {
          return NextResponse.json({ error: 'Access denied' }, { status: 403 })
        }
        targetIds = [employee_id]
      } else {
        targetIds = employeeIds
      }

      // The team is returned with names so the dashboard can list members
      // who have no goals yet (it used to show "no team members" until
      // someone created a goal).
      const { data: people, error: peopleError } = await supabase
        .from('users')
        .select('id, user_firstname, user_lastname')
        .in('id', targetIds)

      if (peopleError) {
        console.error('Team names fetch error:', safeErrorInfo(peopleError))
        return NextResponse.json({ error: 'Failed to fetch team' }, { status: 500 })
      }

      const team = targetIds.map(id => {
        const person = (people ?? []).find(p => p.id === id)
        const name = [person?.user_firstname, person?.user_lastname].filter(Boolean).join(' ')
        return { user_id: id, name }
      })

      // Get goals using the view for better performance
      const { data: goals, error: goalsError } = await supabase
        .from('v_goals_with_status')
        .select('*')
        .in('employee_id', targetIds)
        .order('created_at', { ascending: false })

      if (goalsError) {
        console.error('Goals fetch error:', safeErrorInfo(goalsError))
        return NextResponse.json({ error: goalsError.message }, { status: 500 })
      }

      return NextResponse.json({ goals: goals || [], team })
    } else {
      // Get employee's own goals
      const { data: goals, error: goalsError } = await supabase
        .from('v_goals_with_status')
        .select('*')
        .eq('employee_id', user_id)
        .order('created_at', { ascending: false })
      
      if (goalsError) {
        console.error('Goals fetch error:', safeErrorInfo(goalsError))
        return NextResponse.json({ error: goalsError.message }, { status: 500 })
      }
      
      return NextResponse.json({ goals: goals || [] })
    }
  } catch (error) {
    console.error('Get goals error:', safeErrorInfo(error))
    return NextResponse.json({ error: (error as Error).message }, { status: 500 })
  }
}