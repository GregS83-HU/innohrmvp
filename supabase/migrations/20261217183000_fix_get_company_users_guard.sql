-- Applied to production on 2026-12-17 (SQL Editor).
-- HOTFIX for 20261217180000: the membership guard added to get_company_users
-- referenced an unqualified "user_id", which collides with the function's own
-- RETURNS TABLE(user_id ...) column -> every call failed with
-- 'column reference "user_id" is ambiguous' (users page, Add user and the
-- manager dropdown all broke). Same body, guard columns qualified, and the
-- list (with e-mail addresses) limited to the company's admins and managers:
-- its only callers are the users page, Add user and the position manager
-- dropdown, none of which employees use.

create or replace function public.get_company_users(company_id_input integer)
returns table(user_id uuid, first_name text, last_name text, email text, is_admin boolean, is_super_admin boolean, is_manager boolean, manager_id uuid, manager_first_name text, manager_last_name text, employment_start_date date, is_active boolean)
language plpgsql security definer set search_path to 'public'
as $function$
begin
  if not exists (
    select 1 from public.company_to_users g
    join public.users me on me.id = g.user_id
    where g.user_id = auth.uid() and g.company_id = company_id_input
      and (me.is_admin or coalesce(me.is_super_admin, false) or coalesce(me.is_manager, false))
  ) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  return query
  select au.id, u.user_firstname::text, u.user_lastname::text, au.email::text, u.is_admin,
         coalesce(u.is_super_admin, false), u.is_manager, up.manager_id,
         mu.user_firstname::text, mu.user_lastname::text, up.employment_start_date,
         coalesce(ctu.is_active, true)
  from public.company_to_users ctu
  join public.users u on u.id = ctu.user_id
  join auth.users au on au.id = u.id
  left join public.user_profiles up on up.user_id = u.id
  left join public.users mu on mu.id = up.manager_id
  where ctu.company_id = company_id_input;
end;
$function$;
