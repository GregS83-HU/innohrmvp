// /app/api/timeclock/manager/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { hasFeatureAccess, entitlementErrorBody, resolveCompanyIdForUser } from '../../../../../lib/entitlements';
import { requireSelfOrCompanyAdminOf } from '../../../../../lib/authz';
import { safeErrorInfo } from '../../../../../lib/logSafe';

const supabase: SupabaseClient = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// Verifies the caller is either the manager they claim to be, or an admin
// of that manager's own company (for HR oversight of a team's timeclock
// data). Promoted to lib/authz's requireSelfOrCompanyAdminOf so the same
// relationship check can be reused by the Medium/Low-severity fixes
// elsewhere instead of being rewritten per route.
const verifyManagerAccess = requireSelfOrCompanyAdminOf;

// -------------------
// TypeScript types
// -------------------
interface TeamMember {
  user_id: string;
  first_name: string;
  last_name: string;
  manager_id: string;
  todayStatus?: 'clocked_in' | 'clocked_out' | 'not_started';
  todayEntry?: {
    id: number;
    clock_in: string;
    clock_out: string | null;
    total_hours: number | null;
    is_late: boolean;
  } | null;
  weeklyHours?: number;
}

interface PendingEntry {
  id: number;
  user_id: string;
  clock_in: string;
  clock_out: string;
  total_hours: number;
  is_late: boolean;
  is_overtime: boolean;
  employee_notes: string | null;
  user_profiles: {
    first_name: string;
    last_name: string;
  };
}

// -------------------
// Helper: get team members via Supabase function
// -------------------
async function getTeamMembers(managerId: string): Promise<TeamMember[]> {
  const { data, error } = await supabase
    .rpc('get_team_members_by_manager', { manager_uuid: managerId });

  if (error) {
    console.error('Error fetching team members:', safeErrorInfo(error));
    return [];
  }

  // Ensure data is an array
  if (!data || !Array.isArray(data)) return [];
  const members = data as TeamMember[];
  if (members.length === 0) return [];

  // A profile's manager_id can point at a manager in another company (seen
  // in production: an internal test user listed in the demo manager's team).
  // Only show people who share a company with the manager.
  const { data: memberships, error: membershipError } = await supabase
    .from('company_to_users')
    .select('user_id, company_id')
    .in('user_id', [managerId, ...members.map((m) => m.user_id)]);
  if (membershipError || !memberships) {
    console.error('Error checking team companies:', safeErrorInfo(membershipError));
    return [];
  }
  const managerCompanies = new Set(
    memberships.filter((m) => m.user_id === managerId).map((m) => String(m.company_id))
  );
  const sameCompany = new Set(
    memberships
      .filter((m) => m.user_id !== managerId && managerCompanies.has(String(m.company_id)))
      .map((m) => m.user_id)
  );
  return members.filter((m) => sameCompany.has(m.user_id));
}

// -------------------
// GET Handler
// -------------------
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const managerId = searchParams.get('managerId');
    const action = searchParams.get('action');

    if (!managerId) return NextResponse.json({ error: 'Manager ID required' }, { status: 400 });

    const authCheck = await verifyManagerAccess(request, managerId);
    if (!authCheck.authorized) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    // -------------------
    // Team Today
    // -------------------
    if (action === 'team-today') {
      const teamMembers = await getTeamMembers(managerId);

      if (teamMembers.length === 0) {
        return NextResponse.json({ success: true, teamMembers: [] });
      }

      const today = new Date();
      const startOfDay = new Date(today);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(today);
      endOfDay.setHours(23, 59, 59, 999);

      const userIds = teamMembers.map((m) => m.user_id);

      const { data: todayEntries } = await supabase
        .from('time_entries')
        .select('*')
        .in('user_id', userIds)
        .gte('clock_in', startOfDay.toISOString())
        .lte('clock_in', endOfDay.toISOString());

      const startOfWeek = new Date();
      startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
      startOfWeek.setHours(0, 0, 0, 0);

      const { data: weeklyEntries } = await supabase
        .from('time_entries')
        .select('user_id, total_hours')
        .in('user_id', userIds)
        .gte('clock_in', startOfWeek.toISOString())
        .not('clock_out', 'is', null);

      const teamData: TeamMember[] = teamMembers.map((m: TeamMember) => {
        const todayEntry = todayEntries?.find((e) => e.user_id === m.user_id) ?? null;
        const weeklyHours =
          weeklyEntries
            ?.filter((e) => e.user_id === m.user_id)
            .reduce((sum, e) => sum + (Number(e.total_hours) || 0), 0) ?? 0;

        const todayStatus: 'clocked_in' | 'clocked_out' | 'not_started' = todayEntry
          ? todayEntry.clock_out
            ? 'clocked_out'
            : 'clocked_in'
          : 'not_started';

        return {
          ...m,
          todayEntry,
          weeklyHours,
          todayStatus,
        };
      });

      return NextResponse.json({ success: true, teamMembers: teamData });
    }

    // -------------------
    // Pending Approvals
    // -------------------
   if (action === 'pending-approvals') {
  const teamMembers = await getTeamMembers(managerId);
  if (teamMembers.length === 0) return NextResponse.json({ success: true, entries: [] });

  const userIds = teamMembers.map((m) => m.user_id);

  // Récupère SEULEMENT les time_entries, sans join
  const { data, error } = await supabase
    .from('time_entries')
    .select('*')
    .in('user_id', userIds)
    .eq('status', 'pending')
    .not('clock_out', 'is', null)
    .order('clock_in', { ascending: false })
    .limit(50);

  if (error) throw error;

  // Map manuellement avec les données de teamMembers
  const entries: PendingEntry[] = data.map((e) => {
    const member = teamMembers.find(m => m.user_id === e.user_id);
    return {
      ...e,
      user_profiles: {
        first_name: member?.first_name || 'Unknown',
        last_name: member?.last_name || 'User',
      },
    };
  });

  return NextResponse.json({ success: true, entries });
}

    // -------------------
    // Team Summary
    // -------------------
    if (action === 'team-summary') {
      const teamMembers = await getTeamMembers(managerId);
      if (teamMembers.length === 0) {
        return NextResponse.json({
          success: true,
          summary: { totalEmployees: 0, totalHours: 0, avgHoursPerEmployee: 0, lateCount: 0, overtimeCount: 0 },
        });
      }

      const userIds = teamMembers.map((m) => m.user_id);
      const startOfWeek = new Date();
      startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
      startOfWeek.setHours(0, 0, 0, 0);

      const { data: weeklyData } = await supabase
        .from('time_entries')
        .select('total_hours, is_late, is_overtime')
        .in('user_id', userIds)
        .gte('clock_in', startOfWeek.toISOString())
        .not('clock_out', 'is', null);

      const summary = {
        totalEmployees: teamMembers.length,
        totalHours: weeklyData?.reduce((sum, e) => sum + (Number(e.total_hours) || 0), 0) ?? 0,
        avgHoursPerEmployee: 0,
        lateCount: weeklyData?.filter((e) => e.is_late).length ?? 0,
        overtimeCount: weeklyData?.filter((e) => e.is_overtime).length ?? 0,
      };
      summary.avgHoursPerEmployee = summary.totalHours / (teamMembers.length || 1);

      return NextResponse.json({ success: true, summary });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error) {
    console.error('GET /api/timeclock/manager error:', safeErrorInfo(error));
    return NextResponse.json({ error: 'Failed to fetch manager data' }, { status: 500 });
  }
}

// -------------------
// POST Handler
// -------------------
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { managerId, action, entryId, status, managerNotes } = body as {
      managerId: string;
      action: string;
      entryId: number;
      status: 'approved' | 'rejected';
      managerNotes?: string;
    };

    if (!managerId) return NextResponse.json({ error: 'Manager ID required' }, { status: 400 });

    const authCheck = await verifyManagerAccess(request, managerId);
    if (!authCheck.authorized) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    if (action === 'approve-entry') {
      if (!entryId || !status) return NextResponse.json({ error: 'Entry ID and status required' }, { status: 400 });

      const { data: entry } = await supabase
        .from('time_entries')
        .select('user_id')
        .eq('id', entryId)
        .single();

      if (!entry) return NextResponse.json({ error: 'Entry not found' }, { status: 404 });

      const teamMembers = await getTeamMembers(managerId);
      if (!teamMembers.some((m) => m.user_id === entry.user_id)) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
      }

      const companyId = await resolveCompanyIdForUser(entry.user_id);
      if (!companyId) {
        return NextResponse.json({ error: 'Company not found' }, { status: 400 });
      }
      const entitlement = await hasFeatureAccess(companyId, 'attendance.use');
      if (!entitlement.allowed) {
        return NextResponse.json(entitlementErrorBody('attendance.use', entitlement), { status: 403 });
      }

      const { data, error } = await supabase
        .from('time_entries')
        .update({
          status,
          manager_notes: managerNotes || null,
          approved_by: managerId,
          approved_at: new Date().toISOString(),
        })
        .eq('id', entryId)
        .select()
        .single();

      if (error) throw error;

      return NextResponse.json({ success: true, message: `Time entry ${status}`, entry: data });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error) {
    console.error('POST /api/timeclock/manager error:', safeErrorInfo(error));
    return NextResponse.json({ error: 'Failed to process manager action' }, { status: 500 });
  }
}