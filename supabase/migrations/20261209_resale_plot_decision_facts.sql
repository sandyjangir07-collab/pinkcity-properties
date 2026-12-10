-- Public decision facts on resale plots (approval, road width, corner, nearby landmark)
-- Applied live via MCP as `resale_plot_decision_facts`.
alter table public.resale_plots
  add column if not exists approval_type text,
  add column if not exists road_width_ft numeric,
  add column if not exists corner_plot boolean not null default false,
  add column if not exists nearby_landmark text;
-- public_resale_list() and public_resale_get() were updated to expose these four columns
-- (explicit column lists; owner and private_location stay hidden).
