-- Public site: show the site-plan thumbnail on listing cards (applied to the live project).
-- Thumbnails are exposed only where the plan itself is already public:
-- image plans, or PDF plans whose download the team has allowed.

create or replace function public.is_public_resale_plan(p_name text)
returns boolean language sql stable security definer set search_path to 'public'
as $function$
  select exists (
    select 1 from resale_plots r
    where r.is_public and not r.archived and r.status in ('available','reserved')
      and (
        r.site_plan_path = p_name
        or (r.site_plan_thumb_path = p_name
            and (coalesce(r.site_plan_path,'') !~* '\.pdf$' or r.plan_download_allowed))
      )
  );
$function$;

create or replace function public.public_resale_list()
returns jsonb language sql stable security definer set search_path to 'public'
as $function$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.featured desc, x.created_at desc), '[]'::jsonb)
  from (
    select public_code, scheme, plot_number, location, area_gaj, facing, dimensions, rate_per_gaj,
           total_demand, registration_amount, status, featured,
           (site_plan_path is not null) as has_plan,
           case
             when site_plan_thumb_path is not null
                  and (coalesce(site_plan_path,'') !~* '\.pdf$' or plan_download_allowed) then site_plan_thumb_path
             when site_plan_path ~* '\.(png|jpe?g|webp|gif|avif)$' then site_plan_path
           end as card_image,
           created_at
    from resale_plots
    where is_public and not archived and status in ('available','reserved')
    order by featured desc, created_at desc
    limit 1000
  ) x;
$function$;
grant execute on function public.public_resale_list() to anon, authenticated;
