-- Close two production security holes found in QA on 2026-12-17
-- (docs/testing/qa-report-2026-12-17.md, findings C1 and C2).
--
-- C1: any logged-in user could UPDATE company_to_users (USING true / WITH CHECK
--     true), move themselves into another company and pass every
--     company-membership check.
-- C2: users, company and company_to_users were readable with the public anon
--     key, and SECURITY DEFINER functions returning e-mails, leave data and
--     medical-certificate paths were callable by anyone.
--
-- What still works (checked against the code on 2026-12-17):
--   * every browser read of users / company_to_users is the caller's own row;
--     reading colleagues (team views, goal triggers) stays allowed by the
--     same-company rule below;
--   * public job board / apply page / header read only the company columns
--     granted to anon below;
--   * server code uses the service-role key and is not affected by RLS/grants.
-- Applied to production on 2026-12-17 (SQL Editor).

begin;

-- ---------------------------------------------------------------------------
-- Helpers (SECURITY DEFINER so they can read memberships under the new RLS)
-- ---------------------------------------------------------------------------
create or replace function public.current_user_company_ids()
returns setof bigint
language sql stable security definer set search_path = public
as $$ select company_id from public.company_to_users where user_id = auth.uid() $$;

create or replace function public.shares_company_with(p_user uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.company_to_users me
    join public.company_to_users them on them.company_id = me.company_id
    where me.user_id = auth.uid() and them.user_id = p_user
  )
$$;

create or replace function public.is_admin_of_company(p_company bigint)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.company_to_users ctu
    join public.users u on u.id = ctu.user_id
    where ctu.user_id = auth.uid() and ctu.company_id = p_company
      and (u.is_admin or coalesce(u.is_super_admin, false))
  )
$$;

revoke all on function public.current_user_company_ids() from public, anon;
revoke all on function public.shares_company_with(uuid) from public, anon;
revoke all on function public.is_admin_of_company(bigint) from public, anon;
grant execute on function public.current_user_company_ids() to authenticated;
grant execute on function public.shares_company_with(uuid) to authenticated;
grant execute on function public.is_admin_of_company(bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- company_to_users: own row only, no client writes (C1)
-- ---------------------------------------------------------------------------
drop policy if exists "Allow authenticated users to update company_to_users" on public.company_to_users;
drop policy if exists "Enable read access for all users" on public.company_to_users;
drop policy if exists "Allow logged-in users to select their company" on public.company_to_users;
drop policy if exists "Users can read company_to_users for their own record" on public.company_to_users;
create policy "Members read own membership" on public.company_to_users
  for select to authenticated using (user_id = auth.uid());

revoke all on public.company_to_users from anon;
revoke insert, update, delete, truncate on public.company_to_users from authenticated;

-- ---------------------------------------------------------------------------
-- users: own row + colleagues, never anonymous (C2)
-- ---------------------------------------------------------------------------
drop policy if exists "Enable read access for all users" on public.users;
create policy "Members read own and colleagues" on public.users
  for select to authenticated
  using (id = auth.uid() or public.shares_company_with(id));

revoke all on public.users from anon;
revoke insert, update, delete, truncate on public.users from authenticated;

-- ---------------------------------------------------------------------------
-- company: rows stay public (job boards), sensitive columns hidden (C2)
-- ---------------------------------------------------------------------------
revoke all on public.company from anon, authenticated;
grant select (id, slug, company_name, company_logo, gdpr_file_url, forfait, is_super_admin_company)
  on public.company to anon, authenticated;
grant select (used_ai_credits, forfait_id) on public.company to authenticated;

-- ---------------------------------------------------------------------------
-- SECURITY DEFINER functions: no anonymous calls (C2)
-- ---------------------------------------------------------------------------
revoke execute on function public.get_company_users(integer) from public, anon;
revoke execute on function public.get_manager_pending_approvals(uuid) from public, anon;
revoke execute on function public.get_team_calendar_data(uuid, integer) from public, anon;
revoke execute on function public.get_leave_request_by_medical_cert(integer) from public, anon;
revoke execute on function public.update_leave_request_by_medical_cert(integer, boolean, boolean, uuid, timestamptz) from public, anon;
revoke execute on function public.get_calendar_data(uuid, integer) from public, anon;
revoke execute on function public.get_user_leave_overview(uuid, integer) from public, anon;
revoke execute on function public.get_pending_certificates(bigint) from public, anon;
revoke execute on function public.validate_medical_certificate(bigint, text) from public, anon;
revoke execute on function public.company_id_for_user(uuid) from public, anon;
-- Not called from the browser at all:
revoke execute on function public.get_attendance_summary(uuid, date, date) from public, anon, authenticated;
revoke execute on function public.get_ticket_stats(uuid) from public, anon, authenticated;
revoke execute on function public.initialize_user_leave_balances(uuid, integer) from public, anon, authenticated;
grant execute on function public.get_company_users(integer) to authenticated;
grant execute on function public.get_manager_pending_approvals(uuid) to authenticated;
grant execute on function public.get_team_calendar_data(uuid, integer) to authenticated;
grant execute on function public.get_leave_request_by_medical_cert(integer) to authenticated;
grant execute on function public.update_leave_request_by_medical_cert(integer, boolean, boolean, uuid, timestamptz) to authenticated;
grant execute on function public.get_calendar_data(uuid, integer) to authenticated;
grant execute on function public.get_user_leave_overview(uuid, integer) to authenticated;
grant execute on function public.get_pending_certificates(bigint) to authenticated;
grant execute on function public.validate_medical_certificate(bigint, text) to authenticated;
grant execute on function public.company_id_for_user(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Same-company guards on the worst logged-in leaks (bodies otherwise unchanged)
-- ---------------------------------------------------------------------------
create or replace function public.get_company_users(company_id_input integer)
returns table(user_id uuid, first_name text, last_name text, email text, is_admin boolean, is_super_admin boolean, is_manager boolean, manager_id uuid, manager_first_name text, manager_last_name text, employment_start_date date, is_active boolean)
language plpgsql security definer set search_path to 'public'
as $function$
begin
  if not exists (select 1 from company_to_users where user_id = auth.uid() and company_id = company_id_input) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  return query
  select au.id, u.user_firstname::text, u.user_lastname::text, au.email::text, u.is_admin,
         coalesce(u.is_super_admin, false), u.is_manager, up.manager_id,
         mu.user_firstname::text, mu.user_lastname::text, up.employment_start_date,
         coalesce(ctu.is_active, true)
  from company_to_users ctu
  join users u on u.id = ctu.user_id
  join auth.users au on au.id = u.id
  left join user_profiles up on up.user_id = u.id
  left join users mu on mu.id = up.manager_id
  where ctu.company_id = company_id_input;
end;
$function$;

create or replace function public.get_manager_pending_approvals(manager_id_param uuid)
returns json
language plpgsql security definer set search_path to 'public'
as $function$
begin
  if manager_id_param is distinct from auth.uid() and not exists (
    select 1 from company_to_users m where m.user_id = manager_id_param
      and public.is_admin_of_company(m.company_id)) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  return (
    select json_agg(row_to_json(t)) from (
      select lr.id, lr.user_id, au.raw_user_meta_data->>'full_name' as employee_name,
             au.email as employee_email, lt.name as leave_type_name, lt.name_hu as leave_type_name_hu,
             lt.color as leave_type_color, lr.start_date, lr.end_date, lr.total_days, lr.reason,
             lr.created_at, lr.medical_certificate_id, mc.certificate_file
      from leave_requests lr
      join auth.users au on lr.user_id = au.id
      join leave_types lt on lr.leave_type_id = lt.id
      left join medical_certificates mc on lr.medical_certificate_id = mc.id
      where lr.manager_id = manager_id_param and lr.status = 'pending'
      order by lr.created_at asc
    ) t
  );
end;
$function$;

create or replace function public.get_team_calendar_data(manager_id_param uuid, year_param integer)
returns json
language plpgsql security definer set search_path to 'public'
as $function$
declare
  result json;
  team_size integer;
begin
  if manager_id_param is distinct from auth.uid() and not exists (
    select 1 from company_to_users m where m.user_id = manager_id_param
      and public.is_admin_of_company(m.company_id)) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  select count(*) into team_size from user_profiles up where up.manager_id = manager_id_param;
  if team_size = 0 then
    return json_build_object('team_size', 0, 'team_leaves', '[]'::json);
  end if;
  select json_build_object(
    'team_size', team_size,
    'team_leaves', (
      select coalesce(json_agg(json_build_object(
        'id', lr.id, 'user_id', lr.user_id,
        'employee_name', coalesce(u.user_firstname || ' ' || u.user_lastname, au.email),
        'leave_type_name', lt.name, 'leave_type_name_hu', lt.name_hu, 'leave_type_color', lt.color,
        'start_date', lr.start_date, 'end_date', lr.end_date, 'status', lr.status)), '[]'::json)
      from leave_requests lr
      join user_profiles up on lr.user_id = up.user_id
      join public.users u on lr.user_id = u.id
      join auth.users au on lr.user_id = au.id
      join leave_types lt on lr.leave_type_id = lt.id
      where up.manager_id = manager_id_param
        and extract(year from lr.start_date) = year_param
        and lr.status in ('approved', 'pending')
        and (up.employment_start_date is null or up.employment_start_date <= lr.end_date)
    )
  ) into result;
  return result;
end;
$function$;

create or replace function public.get_leave_request_by_medical_cert(cert_id integer)
returns table(id uuid, medical_certificate_id integer, user_id uuid, status text)
language plpgsql security definer set search_path to 'public'
as $function$
begin
  return query
  select lr.id, lr.medical_certificate_id, lr.user_id, lr.status::text
  from leave_requests lr
  where lr.medical_certificate_id = cert_id
    and exists (select 1 from company_to_users c where c.user_id = lr.user_id
                and public.is_admin_of_company(c.company_id));
end;
$function$;

create or replace function public.update_leave_request_by_medical_cert(cert_id integer, is_confirmed boolean, validated boolean, validated_by_user uuid, validated_at_time timestamp with time zone)
returns void
language plpgsql security definer set search_path to 'public'
as $function$
begin
  update leave_requests lr
  set is_medical_confirmed = is_confirmed,
      hr_validated = validated,
      hr_validated_by = validated_by_user,
      hr_validated_at = validated_at_time,
      updated_at = now()
  where lr.medical_certificate_id = cert_id
    and exists (select 1 from company_to_users c where c.user_id = lr.user_id
                and public.is_admin_of_company(c.company_id));
end;
$function$;

commit;
