-- Record of a change already applied to the live database.
-- A shared 3D-map link carries the sharing associate's code (?a=CODE). This returns only the
-- associate's name and mobile, so the public page can show who to call. Nothing else is exposed.
create or replace function public.public_agent_get(p_ref text)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare v jsonb;
begin
  if p_ref is null or length(trim(p_ref)) = 0 or length(p_ref) > 64 then return null; end if;
  select jsonb_build_object('name', full_name, 'phone', mobile) into v
  from employees
  where share_code = trim(p_ref) and profile_status = 'approved' and mobile is not null;
  return v;
end $$;
grant execute on function public.public_agent_get(text) to anon, authenticated;
