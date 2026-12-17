// lib/supabaseClient.ts
'use client';

import { createPagesBrowserClient } from '@supabase/auth-helpers-nextjs';
import type { SupabaseClient } from '@supabase/supabase-js';

// The ONE browser Supabase client. It keeps the session in the same cookie
// that the header login (SessionContextProvider in ClientProvider) and the
// server routes read, so every page and component sees the same logged-in
// user.
//
// History: this file used to create a second client that stored its session
// in localStorage under 'supabase.auth.token', and ~25 components created a
// third one (localStorage 'sb-<ref>-auth-token'). After a normal login those
// clients saw no session ("Add user" failed, time clock and tickets bounced
// to a 404 login page, the absence calendar never loaded), and after logout
// the old localStorage session stayed behind for the next person on the
// same browser. Import `supabase` from here; never call createClient() in
// browser code.
export const supabase: SupabaseClient = createPagesBrowserClient();

// Remove sessions the old clients left in localStorage. They are never read
// any more, but they hold a valid refresh token for whoever logged in last.
export function clearLegacyBrowserSessions() {
  if (typeof window === 'undefined') return;
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (key === 'supabase.auth.token' || (key.startsWith('sb-') && key.endsWith('-auth-token'))) {
        window.localStorage.removeItem(key);
      }
    }
  } catch {
    // localStorage unavailable (private mode, blocked storage): nothing to clear.
  }
}
clearLegacyBrowserSessions();

export const isSessionValid = async () => {
  try {
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error) {
      console.error('Session validation error:', error);
      return false;
    }
    return !!session;
  } catch (err) {
    console.error('Failed to validate session:', err);
    return false;
  }
};

export const refreshSession = async () => {
  try {
    const { data, error } = await supabase.auth.refreshSession();
    if (error) {
      console.error('Failed to refresh session:', error);
      return null;
    }
    return data.session;
  } catch (err) {
    console.error('Session refresh error:', err);
    return null;
  }
};
