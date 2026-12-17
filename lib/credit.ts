// src/lib/credits.ts
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// Define the expected shape of your joined query result
interface Forfait {
  included_ai_credits: number | null;
}

interface CompanyWithForfait {
  id: string;
  forfait_id: number | null;
  used_ai_credits: number;
  forfait?: Forfait | Forfait[] | null;
}

// Same fallback as lib/entitlements.ts: a company with no plan attached
// (never subscribed, or cancelled) is on Free, so it gets the Free row's
// allowance rather than 0. Without this, a self-serve Free company could not
// score a single CV even though Free advertises AI credits.
const FALLBACK_PLAN_NAME = "Free";

function includedFrom(forfait: Forfait | Forfait[] | null | undefined): number | null {
  const row = Array.isArray(forfait) ? forfait[0] : forfait;
  if (!row) return null;
  return row.included_ai_credits ?? 0;
}

async function resolveIncludedCredits(
  forfait: Forfait | Forfait[] | null | undefined
): Promise<number> {
  const fromPlan = includedFrom(forfait);
  if (fromPlan !== null) return fromPlan;

  const { data: free, error } = await supabaseAdmin
    .from("forfait")
    .select("included_ai_credits")
    .eq("forfait_name", FALLBACK_PLAN_NAME)
    .maybeSingle<Forfait>();

  if (error || !free) {
    console.error("Free plan row not found for AI credit fallback:", error);
    return 0; // fail closed
  }
  return free.included_ai_credits ?? 0;
}

/**
 * Consumes 1 AI credit from the company if available.
 * Returns true if the company still has credits left, false if none remain.
 */
export async function consumeCredit(companyId: string): Promise<boolean> {
  // Fetch company and related forfait
  const { data: company, error: companyErr } = await supabaseAdmin
    .from("company")
    .select(
     "id, forfait, used_ai_credits, forfait:forfait!company_forfait_fkey (included_ai_credits)"
    )
    .eq("id", companyId)
    .single<CompanyWithForfait>();

  if (companyErr || !company) {
    console.error("Company not found or query error:", companyErr);
    throw new Error("Company not found");
  }

  const includedCredits = await resolveIncludedCredits(company.forfait);

  const used = company.used_ai_credits ?? 0;

  if (used >= includedCredits) {
    console.warn(`Company ${companyId} has no remaining AI credits.`);
    return false; // no remaining credits
  }

  // Increment usage
  const { error: updateError } = await supabaseAdmin
    .from("company")
    .update({ used_ai_credits: used + 1 })
    .eq("id", companyId);

  if (updateError) {
    console.error("Failed to update used_ai_credits:", updateError);
    throw updateError;
  }

  return true;
}

/**
 * (Optional helper) Get remaining AI credits for a company.
 */
export async function getRemainingCredits(companyId: string): Promise<number> {
  const { data: company, error } = await supabaseAdmin
    .from("company")
    .select(
      "used_ai_credits, forfait:forfait_id (included_ai_credits)"
    )
    .eq("id", companyId)
    .single<CompanyWithForfait>();

  if (error || !company) throw new Error("Company not found");

  const includedCredits = await resolveIncludedCredits(company.forfait);

  const used = company.used_ai_credits ?? 0;
  return Math.max(includedCredits - used, 0);
}
