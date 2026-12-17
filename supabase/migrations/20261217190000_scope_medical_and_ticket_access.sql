-- Applied to production on 2026-12-17 (SQL Editor).
-- Follow-up to 20261217180000: scope HR access to medical certificates,
-- leave requests and ticket attachments to the caller's own company, and add
-- the missing permission checks to get_pending_certificates and
-- validate_medical_certificate. Found in QA on 2026-12-17.
-- Depends on helpers created in 20261217180000 (current_user_company_ids,
-- is_admin_of_company).

begin;

-- ---------------------------------------------------------------------------
-- Medical certificates / leave requests: HR sees only its own company
-- (was: any admin of any company saw every company's records)
-- ---------------------------------------------------------------------------
create or replace function public.is_admin_of_user(p_user uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.company_to_users c
    where c.user_id = p_user and public.is_admin_of_company(c.company_id)
  )
$$;
revoke all on function public.is_admin_of_user(uuid) from public, anon;
grant execute on function public.is_admin_of_user(uuid) to authenticated;

drop policy if exists "HR can view company certificates" on public.medical_certificates;
create policy "HR can view company certificates" on public.medical_certificates
  for select to authenticated using (public.is_admin_of_company(company_id));

drop policy if exists "HR can update company certificates" on public.medical_certificates;
create policy "HR can update company certificates" on public.medical_certificates
  for update to authenticated
  using (public.is_admin_of_company(company_id))
  with check (public.is_admin_of_company(company_id));

-- Was an ILIKE on the employee's name across ALL companies (a name containing
-- "%" matched every certificate). Now: linked to own leave request, or exact
-- name match inside the employee's own company.
drop policy if exists "Users can view own certificates" on public.medical_certificates;
create policy "Users can view own certificates" on public.medical_certificates
  for select to authenticated using (
    leave_request_id in (select lr.id from public.leave_requests lr where lr.user_id = auth.uid())
    or (
      company_id in (select public.current_user_company_ids())
      and lower(trim(employee_name)) = (
        select lower(trim(u.user_firstname || ' ' || u.user_lastname))
        from public.users u where u.id = auth.uid()
      )
    )
  );

drop policy if exists "HR can view leave requests with medical certificates" on public.leave_requests;
create policy "HR can view leave requests with medical certificates" on public.leave_requests
  for select to authenticated
  using (medical_certificate_id is not null and public.is_admin_of_user(user_id));

drop policy if exists "HR can update leave requests with medical certificates" on public.leave_requests;
create policy "HR can update leave requests with medical certificates" on public.leave_requests
  for update to authenticated
  using (medical_certificate_id is not null and public.is_admin_of_user(user_id))
  with check (medical_certificate_id is not null and public.is_admin_of_user(user_id));

create or replace function public.get_pending_certificates(company_id_param bigint default null::bigint)
returns json
language plpgsql security definer set search_path to 'public'
as $function$
declare
  result json;
begin
  -- Was a check on auth.users.is_admin (a column that does not exist) and
  -- allowed any company id. Now: caller must be HR of that company.
  if company_id_param is null or not public.is_admin_of_company(company_id_param) then
    raise exception 'Access denied: HR role required' using errcode = '42501';
  end if;
  select coalesce(json_agg(json_build_object(
      'id', mc.id, 'employee_name', mc.employee_name,
      'absence_start_date', mc.absence_start_date, 'absence_end_date', mc.absence_end_date,
      'employee_comment', mc.employee_comment, 'certificate_file', mc.certificate_file,
      'created_at', mc.created_at, 'leave_request_id', mc.leave_request_id,
      'leave_request_status', lr.status, 'leave_type', lt.name_hu,
      'dates_match', (mc.absence_start_date::date = lr.start_date and mc.absence_end_date::date = lr.end_date)
    ) order by mc.created_at asc), '[]'::json) into result
  from medical_certificates mc
  left join leave_requests lr on mc.leave_request_id = lr.id
  left join leave_types lt on lr.leave_type_id = lt.id
  where mc.treated = false and mc.company_id = company_id_param;
  return result;
end;
$function$;

create or replace function public.validate_medical_certificate(certificate_id_param bigint, hr_comment_param text default null::text)
returns json
language plpgsql security definer set search_path to 'public'
as $function$
declare
  cert_record record;
  leave_record record;
  result json;
begin
  select * into cert_record from medical_certificates where id = certificate_id_param;
  if not found then
    raise exception 'Certificate not found';
  end if;
  -- Was missing: any logged-in user could validate any company's certificate.
  if not public.is_admin_of_company(cert_record.company_id) then
    raise exception 'Access denied: HR role required' using errcode = '42501';
  end if;

  update medical_certificates
  set treated = true, treatment_date = now(), hr_comment = coalesce(hr_comment_param, hr_comment)
  where id = certificate_id_param;

  if cert_record.leave_request_id is not null then
    update leave_requests
    set status = 'approved', is_medical_confirmed = true, hr_validated = true,
        hr_validated_by = auth.uid(), hr_validated_at = now(),
        reviewed_by = auth.uid(), reviewed_at = now(),
        review_notes = coalesce(hr_comment_param, 'Medical certificate validated by HR')
    where id = cert_record.leave_request_id
    returning * into leave_record;
    result := json_build_object('success', true,
      'message', 'Certificate validated and leave request approved',
      'certificate_id', certificate_id_param,
      'leave_request_id', cert_record.leave_request_id, 'leave_status', 'approved');
  else
    result := json_build_object('success', true,
      'message', 'Certificate validated (no linked leave request)',
      'certificate_id', certificate_id_param);
  end if;
  return result;
end;
$function$;

revoke execute on function public.get_pending_certificates(bigint) from public, anon;
revoke execute on function public.validate_medical_certificate(bigint, text) from public, anon;
grant execute on function public.get_pending_certificates(bigint) to authenticated;
grant execute on function public.validate_medical_certificate(bigint, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Ticket attachments: the old check compared tickets.company_id with itself,
-- so every user saw every company's attachments.
-- ---------------------------------------------------------------------------
drop policy if exists "Users can view attachments for their company tickets" on public.ticket_attachments;
create policy "Users can view attachments for their company tickets" on public.ticket_attachments
  for select to authenticated using (
    ticket_id in (select t.id from public.tickets t
                  where t.company_id in (select public.current_user_company_ids()))
    or exists (select 1 from public.company c
               where c.is_super_admin_company and c.id in (select public.current_user_company_ids()))
  );

drop policy if exists "Users can insert attachments for their company tickets" on public.ticket_attachments;
create policy "Users can insert attachments for their company tickets" on public.ticket_attachments
  for insert to authenticated with check (
    ticket_id in (select t.id from public.tickets t
                  where t.company_id in (select public.current_user_company_ids()))
    or exists (select 1 from public.company c
               where c.is_super_admin_company and c.id in (select public.current_user_company_ids()))
  );

commit;
