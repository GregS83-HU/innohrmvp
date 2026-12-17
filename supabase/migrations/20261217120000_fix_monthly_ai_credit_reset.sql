-- Fix the monthly AI credit reset.
--
-- The cron job `reset_ai_credits_monthly` (00:00 UTC on the 1st) calls
-- reset_ai_usage(), which updated a table named `companies`. The table is
-- `company`, so every run failed ("relation companies does not exist") and
-- no company's used_ai_credits was ever reset: once a company used its
-- monthly allowance, AI CV scoring and AI job descriptions stayed blocked.
--
-- Top-up packs are recorded by lowering used_ai_credits (the Stripe webhook
-- subtracts the purchased amount, so it can go below 0). Resetting to 0 would
-- erase credits a customer paid for, so a negative balance is kept: only
-- usage of the monthly allowance is cleared.
--
-- The function was also executable by anon and authenticated users, so
-- anyone could reset every company's usage. Only the cron job (which runs as
-- postgres) needs it.

create or replace function public.reset_ai_usage()
returns void
language plpgsql
set search_path = public
as $$
begin
  update public.company
  set used_ai_credits = least(coalesce(used_ai_credits, 0), 0)
  where used_ai_credits is distinct from least(coalesce(used_ai_credits, 0), 0);
end;
$$;

revoke execute on function public.reset_ai_usage() from public, anon, authenticated;
