-- Candidates and interviews are for a company's recruiters only.
--
-- Found in the 2026-12-18 production demo test: the plain employee demo
-- profile could open a position's pipeline (/jobs/<slug>/stats) and read every
-- candidate's name, email, phone, CV text and AI analysis, because the RLS
-- policies on candidats / position_to_candidat allowed ANY member of the
-- company. The same policy also let an employee move candidates between
-- stages. Separately, interviews had a SELECT policy of `true` for `public`:
-- anyone, even without logging in, could read recruiter notes and AI
-- summaries through the anon key, and any logged-in user could insert rows.
--
-- Recruiter = member of the company with is_admin, is_manager or
-- is_super_admin, the same rule lib/authz requireRecruiter uses. Every API
-- route touching these tables already runs with the service role after
-- requireRecruiter, so only direct session reads are affected (the stats page
-- and the recruitment dashboard), and recruiters keep full access.

create or replace function public.is_recruiter_of_company(p_company bigint)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1 from public.company_to_users ctu
    join public.users u on u.id = ctu.user_id
    where ctu.user_id = auth.uid() and ctu.company_id = p_company
      and (coalesce(u.is_admin, false) or coalesce(u.is_manager, false)
           or coalesce(u.is_super_admin, false))
  )
$$;

revoke all on function public.is_recruiter_of_company(bigint) from public, anon;
grant execute on function public.is_recruiter_of_company(bigint) to authenticated;

-- candidats ---------------------------------------------------------------
drop policy if exists "Company members can view own candidates" on public.candidats;
create policy "Recruiters can view own candidates" on public.candidats
  for select to authenticated
  using (exists (
    select 1 from public.position_to_candidat ptc
    join public.openedpositions op on op.id = ptc.position_id
    where ptc.candidat_id = candidats.id
      and public.is_recruiter_of_company(op.company_id)
  ));

-- position_to_candidat ------------------------------------------------------
drop policy if exists "Company members can view own position candidates" on public.position_to_candidat;
create policy "Recruiters can view own position candidates" on public.position_to_candidat
  for select to authenticated
  using (exists (
    select 1 from public.openedpositions op
    where op.id = position_to_candidat.position_id
      and public.is_recruiter_of_company(op.company_id)
  ));

drop policy if exists "Company members can update own position candidates" on public.position_to_candidat;
create policy "Recruiters can update own position candidates" on public.position_to_candidat
  for update to authenticated
  using (exists (
    select 1 from public.openedpositions op
    where op.id = position_to_candidat.position_id
      and public.is_recruiter_of_company(op.company_id)
  ))
  with check (exists (
    select 1 from public.openedpositions op
    where op.id = position_to_candidat.position_id
      and public.is_recruiter_of_company(op.company_id)
  ));

-- interviews --------------------------------------------------------------
drop policy if exists "Enable read access for all users" on public.interviews;
drop policy if exists "Enable insert for authenticated users only" on public.interviews;

create policy "Recruiters can view own interviews" on public.interviews
  for select to authenticated
  using (exists (
    select 1 from public.openedpositions op
    where op.id = interviews.position_id
      and public.is_recruiter_of_company(op.company_id)
  ));

create policy "Recruiters can create own interviews" on public.interviews
  for insert to authenticated
  with check (exists (
    select 1 from public.openedpositions op
    where op.id = interviews.position_id
      and public.is_recruiter_of_company(op.company_id)
  ));

revoke all on public.interviews from anon;
