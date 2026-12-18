'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

export type ModuleAccessState = {
  loading: boolean;
  isAdmin: boolean;
  plan: string | null;
  attendanceAbsencesEnabled: boolean;
  performanceEnabled: boolean;
  supportTicketsEnabled: boolean;
  advancedReportingEnabled: boolean;
  onboardingCompleted: boolean;
};

const DEFAULT_STATE: ModuleAccessState = {
  loading: true,
  isAdmin: false,
  plan: null,
  attendanceAbsencesEnabled: false,
  performanceEnabled: false,
  supportTicketsEnabled: false,
  advancedReportingEnabled: false,
  onboardingCompleted: false,
};

/**
 * Client-side read of plan-based access to attendance/absences (one flag,
 * shared), performance management, and support tickets, plus whether the
 * current user is a company admin. Used to decide locked-preview (admin) vs
 * hidden (everyone else) in nav and page-level gating. Not itself an
 * enforcement point - see lib/entitlements.ts / MODULE_GATING_FIX.md for the
 * real server-side checks.
 */
export function useModuleAccess(userId: string | null | undefined): ModuleAccessState {
  const [state, setState] = useState<ModuleAccessState>(DEFAULT_STATE);
  // Which user the current state was loaded for. Right after the user signs
  // in, the first render still holds the signed-out state (loading: false);
  // treating that as loading stops pages from showing a partial set of tiles.
  const [loadedFor, setLoadedFor] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    if (!userId) {
      setState({ ...DEFAULT_STATE, loading: false });
      setLoadedFor(userId);
      return;
    }

    let cancelled = false;
    setState((s) => ({ ...s, loading: true }));
    setLoadedFor(userId);

    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        if (!session?.access_token) {
          if (!cancelled) setState({ ...DEFAULT_STATE, loading: false });
          return null;
        }
        return fetch(`/api/entitlements/status?userId=${encodeURIComponent(userId)}`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
      })
      .then((res) => (res && res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (!data) {
          setState({ ...DEFAULT_STATE, loading: false });
          return;
        }
        setState({
          loading: false,
          isAdmin: !!data.isAdmin,
          plan: data.plan ?? null,
          attendanceAbsencesEnabled: !!data.attendanceAbsencesEnabled,
          performanceEnabled: !!data.performanceEnabled,
          supportTicketsEnabled: !!data.supportTicketsEnabled,
          advancedReportingEnabled: !!data.advancedReportingEnabled,
          onboardingCompleted: !!data.onboardingCompleted,
        });
      })
      .catch(() => {
        if (!cancelled) setState({ ...DEFAULT_STATE, loading: false });
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (userId && loadedFor !== userId) return { ...state, loading: true };
  return state;
}
