-- 0230_fest_page_layout.sql
-- What: one nullable jsonb column on fest_config holding how THIS year's Family
--       Fest pages are laid out: section order, hidden sections, renamed titles,
--       per-section colours, the organizers' own cards, tab names, and the extra
--       look options (corners, card style, heading colour, second background
--       colour, cover crop, more heading fonts). Shape: lib/festLayout.ts.
-- Why jsonb: it is presentation only, read and written as a whole, and the
--       client normalizes every field (unknown keys dropped, hex/URL validated).
-- Why not theme_font: iOS only knows cinzel/playfair/sans and writes null back
--       for anything else, so the new fonts live here instead.
-- Writes: direct update under the existing can_edit_fest() policy (0053). No new
--       function or policy. Reads are public like the rest of the row, so
--       nothing private belongs in a custom card (the editor says so).
-- Compat: null = the standard page. iOS and old builds ignore the column.
begin;

alter table public.fest_config add column if not exists layout jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint
                 where conname = 'fest_config_layout_shape'
                   and conrelid = 'public.fest_config'::regclass) then
    alter table public.fest_config
      add constraint fest_config_layout_shape
      check (layout is null or (jsonb_typeof(layout) = 'object' and length(layout::text) <= 40000));
  end if;
end $$;

comment on column public.fest_config.layout is
  'Family Fest page layout + extra look options for this year (lib/festLayout.ts). Null = standard page.';

commit;
