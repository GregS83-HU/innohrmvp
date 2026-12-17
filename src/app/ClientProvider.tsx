'use client'

import { SessionContextProvider } from "@supabase/auth-helpers-react";
import { supabase } from "../../lib/supabaseClient";

// Uses the shared browser client so useSupabaseClient() (header login) and
// every page importing lib/supabaseClient share one session.
export default function ClientProvider({ children }: { children: React.ReactNode }) {
  return (
    <SessionContextProvider supabaseClient={supabase}>
      {children}
    </SessionContextProvider>
  );
}
