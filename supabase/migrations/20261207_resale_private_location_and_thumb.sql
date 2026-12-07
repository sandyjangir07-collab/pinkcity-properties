-- Team-only location: readable only through the existing resale_plots policies (admin + approved team).
-- The public website reads plots only through public_resale_list / public_resale_get, which list their
-- columns explicitly, so this column is never returned to clients.
alter table public.resale_plots add column if not exists private_location text;
comment on column public.resale_plots.private_location is 'TEAM ONLY. Exact location / map link. Never expose in public RPCs, share text, cards or brochures.';
-- Small preview picture of the site plan, stored in the resale-site-plans bucket (team read only).
alter table public.resale_plots add column if not exists site_plan_thumb_path text;
